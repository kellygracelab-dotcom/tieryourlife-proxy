/**
 * A person's own text on a card of their board (02.01.2027, `_coordination/card-text-2027-01-02/CONTRACT.md`).
 * Only the account sees it. So it is never part of the board's own document, which publishing, the
 * picture upkeep and the sweeps read: it is kept beside it,
 *
 *   accounts/{uid}/notes/{boardUid}~{part}
 *
 * written in the board's transaction. That also keeps it out of the board's size limit: much writing must
 * not stop a board from syncing. Nothing here may put a text into a log or an error.
 */
import { uid as cardUid } from "./sync";

export interface CardNote {
  text: string;
  createdAt: number;
  updatedAt: number;
}

/** Texts by card uid. */
export type CardNotes = ReadonlyMap<string, CardNote>;

export const NO_NOTES: CardNotes = new Map();

/** Clients type 4000 at most; two edits of one text merged hold both, so a longer one is not refused (UTF-16 units). */
export const MAX_NOTE_LENGTH = 20_000;
/** All the texts of one board, as stored. With the board and its game it stays under Firestore's 10 MiB for a commit. */
export const MAX_NOTES_BYTES = 6_000_000;
/** One document's share; Firestore's ceiling is a megabyte. */
export const MAX_NOTES_PART_BYTES = 700_000;

export const NOTES = "notes";

/** On a board's document: how many documents hold its texts, how many cards have one, and the revision that wrote them. */
export interface NotesMark {
  parts: number;
  cards: number;
  version: number;
}

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 1;

/** A text as sent: kept to the letter, as clients take the board's fingerprint from it. Null, or a blank one, is none. */
export function readNote(value: unknown, nowMs: number): CardNote | null | "invalid" {
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return "invalid";
  const { text, createdAt, updatedAt } = value as Record<string, unknown>;
  if (typeof text !== "string" || text.length > MAX_NOTE_LENGTH || !isTime(createdAt) || !isTime(updatedAt)) return "invalid";
  if (text.trim().length === 0) return null;
  const updated = Math.min(Math.floor(updatedAt), nowMs);
  return { text, createdAt: Math.min(Math.floor(createdAt), updated), updatedAt: updated };
}

export type NotesDecision =
  /** `retained`: a card was sent without the field and keeps its text, so the sender's fingerprint does not cover it. */
  | { ok: true; notes: CardNotes; retained: boolean }
  | { ok: false; reason: "invalid" | "too_large"; detail: string };

/**
 * The texts a write leaves: the one sent, none for null, and the stored one for a card sent without the
 * field (every client from before it). A card no longer on the board takes its text with it.
 */
export function settleNotes(items: unknown, stored: CardNotes, nowMs: number): NotesDecision {
  const notes = new Map<string, CardNote>();
  let retained = false;
  for (const raw of Array.isArray(items) ? (items as Record<string, unknown>[]) : []) {
    const id = cardUid(raw.uid);
    if (id === null) continue;
    if (raw.note === undefined) {
      const kept = stored.get(id);
      if (kept === undefined) continue;
      notes.set(id, kept);
      retained = true;
      continue;
    }
    const note = readNote(raw.note, nowMs);
    if (note === "invalid") {
      return { ok: false, reason: "invalid", detail: `items[].note: null or {text, createdAt, updatedAt}, the text at most ${MAX_NOTE_LENGTH} characters, the times in ms` };
    }
    if (note !== null) notes.set(id, note);
  }
  const bytes = notesToParts(notes).reduce((sum, part) => sum + Buffer.byteLength(part, "utf8"), 0);
  if (bytes > MAX_NOTES_BYTES) return { ok: false, reason: "too_large", detail: "Too much text on the cards" };
  return { ok: true, notes, retained };
}

/** Whether two boards' cards say the same; when it was written does not count, as in the fingerprint. */
export function sameTexts(one: CardNotes, other: CardNotes): boolean {
  return one.size === other.size && [...one].every(([id, note]) => other.get(id)?.text === note.text);
}

/**
 * The texts as the documents keep them, one string each, by card uid: a string costs one index entry where
 * a map would cost one for every text, and JSON keeps what UTF-8 alone cannot (half an emoji cut in two).
 */
export function notesToParts(notes: CardNotes): string[] {
  return packed([...notes].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, note]) => JSON.stringify([id, note.text, note.createdAt, note.updatedAt])));
}

/** JSON entries as JSON arrays of at most [MAX_NOTES_PART_BYTES] each, in their order. */
export function packed(all: readonly string[]): string[] {
  const parts: string[] = [];
  let entries: string[] = [];
  let bytes = 2;
  const close = () => {
    if (entries.length > 0) parts.push(`[${entries.join(",")}]`);
    entries = [];
    bytes = 2;
  };
  for (const entry of all) {
    const size = Buffer.byteLength(entry, "utf8") + 1;
    if (bytes + size > MAX_NOTES_PART_BYTES) close();
    entries.push(entry);
    bytes += size;
  }
  close();
  return parts;
}

/** Said without the cause: what JSON.parse complains of quotes the text. */
const unavailable = () => new Error("The board's card texts are unavailable");

export function notesFromParts(parts: readonly string[]): CardNotes {
  const notes = new Map<string, CardNote>();
  for (const part of parts) {
    let entries: unknown;
    try {
      entries = JSON.parse(part);
    } catch {
      throw unavailable();
    }
    if (!Array.isArray(entries)) throw unavailable();
    for (const entry of entries) {
      if (!Array.isArray(entry)) throw unavailable();
      const [id, text, createdAt, updatedAt] = entry as unknown[];
      if (typeof id !== "string" || typeof text !== "string" || typeof createdAt !== "number" || typeof updatedAt !== "number") throw unavailable();
      notes.set(id, { text, createdAt, updatedAt });
    }
  }
  return notes;
}

/** Where a part of a board's texts is. The board is named inside too: an id a device made may hold anything. */
function partRef(board: FirebaseFirestore.DocumentReference, part: number): FirebaseFirestore.DocumentReference {
  return board.parent.parent!.collection(NOTES).doc(`${board.id}~${part}`);
}

/** What the documents hold, or an error: texts that cannot be read are never taken for none, which the next write would make true. */
export async function readStoredNotes(
  transaction: FirebaseFirestore.Transaction,
  board: FirebaseFirestore.DocumentReference,
  mark: NotesMark | undefined,
): Promise<{ parts: string[]; notes: CardNotes }> {
  if (mark === undefined) return { parts: [], notes: NO_NOTES };
  const docs = await Promise.all(Array.from({ length: mark.parts }, (_, part) => transaction.get(partRef(board, part))));
  const parts = docs.map((doc) => {
    const held: unknown = doc.get("notes");
    if (!doc.exists || doc.get("board") !== board.id || doc.get("version") !== mark.version || typeof held !== "string") throw unavailable();
    return held;
  });
  return { parts, notes: notesFromParts(parts) };
}

/** Writes a board's texts where they changed, and answers the mark its document carries; undefined for a board without any. */
export function writeNotes(
  transaction: FirebaseFirestore.Transaction,
  board: FirebaseFirestore.DocumentReference,
  stored: { parts: readonly string[]; mark: NotesMark | undefined },
  notes: CardNotes,
  revision: number,
): NotesMark | undefined {
  const parts = notesToParts(notes);
  if (stored.mark !== undefined && parts.length === stored.parts.length && parts.every((part, at) => part === stored.parts[at])) return stored.mark;
  parts.forEach((part, at) => transaction.set(partRef(board, at), { board: board.id, version: revision, notes: part }));
  for (let at = parts.length; at < (stored.mark?.parts ?? 0); at += 1) transaction.delete(partRef(board, at));
  return parts.length === 0 ? undefined : { parts: parts.length, cards: notes.size, version: revision };
}

/** The texts go with their board. */
export function deleteNotes(transaction: FirebaseFirestore.Transaction, board: FirebaseFirestore.DocumentReference, mark: NotesMark | undefined): void {
  for (let at = 0; at < (mark?.parts ?? 0); at += 1) transaction.delete(partRef(board, at));
}
