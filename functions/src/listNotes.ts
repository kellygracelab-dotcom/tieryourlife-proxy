/**
 * The texts of their own that an author shows on the cards of a published list (02.01.2027,
 * `_coordination/card-text-public-2027-01-02/CONTRACT.md`). The private ones are `cardNotes.ts`; nothing
 * here ever reads those: a text is public only when its author's client named it in a publication or an
 * Update, while the list's texts are shown and that card is not hidden.
 *
 * They are kept beside the list, never in it, so whatever reads lists (the feed, search, tiles, rankings,
 * shared links, people's copies, translations, the site's pages) has nothing of them to pass on:
 *
 *   listNotes/{listId}            the author's choice: shown or not, the hidden cards, and a version
 *   listNotes/{listId}~s{part}    the texts people see
 *   listNotes/{listId}~w{part}    those of an Update waiting for staff (src/updateReview.ts)
 *
 * all written in the list's own transactions. The list carries only `cardNotes` `{version, show, cards}`, the
 * places of the cards that have one. Nothing here may put a text into a log or an error.
 */
import { getFirestore, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { MAX_NOTE_LENGTH, packed } from "./cardNotes";
import { countToday } from "./dailyCount";
import { dayKey } from "./quota";
import { pictureIdentity } from "./sameList";
import { PROJECT_SPEND } from "./spendReserve";
import { uid as cardUid } from "./sync";
import type { TextsWhy } from "./updateReview";
import { decideWordingConcern, ENOUGH_TO_JUDGE, realModeration, type ReadWords } from "./wording";

export const LIST_NOTES = "listNotes";
/** All the texts one list shows, as stored: everybody who opens the list loads them. */
export const MAX_LIST_NOTES_BYTES = 2_000_000;
/** Hidden cards remembered for one list; past it a card is refused rather than forgotten. */
export const MAX_HIDDEN = 5000;

/** One text: the card's place in the list's items, its uid on the author's board, and the words. */
export interface ShownText {
  at: number;
  card: string;
  text: string;
}

export interface ListNotes {
  /** Moves with every change below; 0 for a list nobody chose anything for. */
  version: number;
  /** Null until the author says: shown to nobody, as false, but the clients still ask once. */
  show: boolean | null;
  hidden: readonly string[];
  shown: readonly ShownText[];
  /** Null while no Update with texts waits. */
  waiting: readonly ShownText[] | null;
  /**
   * What the words' check says of the shown texts is not filed yet: it may come after the list is written. An
   * Update meanwhile asks about all of them again, for the first answer finds the list changed and is dropped.
   */
  unjudged?: true;
}

export const NO_LIST_NOTES: ListNotes = { version: 0, show: null, hidden: [], shown: [], waiting: null };

/** On `publishedLists/{id}.cardNotes`. */
export interface NotesOnList {
  version: number;
  show: boolean | null;
  cards: number[];
}

/** `notes` in the body of a publication or an Update. */
export interface SentNotes {
  /** Read with a new publication only; undefined leaves the choice unmade. */
  show?: boolean;
  cards: ShownText[];
  hide: string[];
}

export type Read<T> = { ok: true; value: T } | { ok: false; reason: "invalid" | "too_large"; detail: string };
const invalid = (detail: string) => ({ ok: false, reason: "invalid", detail }) as const;

/** By the cards' places, so the same texts are the same whatever order they came in. */
const inOrder = (texts: ShownText[]): ShownText[] => texts.sort((a, b) => a.at - b.at);

/** Card uids in a body; null when it is not a list of them. */
function uidsOf(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_HIDDEN) return null;
  const uids = value.map(cardUid);
  return uids.includes(null) ? null : [...new Set(uids as string[])];
}

/** `notes` as sent with [itemCount] cards; null when a client from before it sent none. */
export function readSentNotes(raw: unknown, itemCount: number): Read<SentNotes | null> {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "object" || Array.isArray(raw)) return invalid("notes: {show?, cards, hide?}");
  const { show, cards, hide } = raw as Record<string, unknown>;
  const hidden = uidsOf(hide);
  if (hidden === null) return invalid("notes.hide: the cards' uids");
  if (show !== undefined && typeof show !== "boolean") return invalid("notes.show: a boolean");
  if (!Array.isArray(cards)) return invalid("notes.cards: [{at, card, text}]");
  const texts: ShownText[] = [];
  const places = new Set<number>();
  const uids = new Set<string>();
  for (const one of cards as (Record<string, unknown> | null)[]) {
    const at = one?.at;
    const card = cardUid(one?.card);
    const text = one?.text;
    if (typeof at !== "number" || !Number.isInteger(at) || at < 0 || at >= itemCount || places.has(at)) return invalid("notes.cards[].at: each a different card of items");
    if (card === null || uids.has(card)) return invalid("notes.cards[].card: each a different uid");
    if (typeof text !== "string" || text.length > MAX_NOTE_LENGTH) return invalid(`notes.cards[].text: at most ${MAX_NOTE_LENGTH} characters`);
    places.add(at);
    uids.add(card);
    if (text.trim().length > 0) texts.push({ at, card, text });
  }
  if (toParts(texts).reduce((sum, part) => sum + Buffer.byteLength(part, "utf8"), 0) > MAX_LIST_NOTES_BYTES) {
    return { ok: false, reason: "too_large", detail: "Too much text on the cards" };
  }
  return { ok: true, value: { ...(show === undefined ? {} : { show }), cards: inOrder(texts), hide: hidden } };
}

/** What a choice sent by itself asks: to show less, taken whatever the sender knew, or more, only over the version it saw. */
export type Choice = { kind: "less"; off: boolean; hide: string[] } | { kind: "more"; on: boolean; unhide: string[]; version: number };

export function readChoice(body: unknown): Read<Choice> {
  const { show, hide, unhide, version } = (body !== null && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (show !== undefined && typeof show !== "boolean") return invalid("show: a boolean");
  const [hiding, back] = [uidsOf(hide), uidsOf(unhide)];
  if (hiding === null || back === null) return invalid("hide, unhide: the cards' uids");
  const less = show === false || hiding.length > 0;
  const more = show === true || back.length > 0;
  if (less === more) return invalid("either {show: false, hide} or {show: true, unhide, version}");
  if (less) return { ok: true, value: { kind: "less", off: show === false, hide: hiding } };
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0) return invalid("version: the one last read");
  return { ok: true, value: { kind: "more", on: show === true, unhide: back, version } };
}

type Choosing = Pick<ListNotes, "show" | "hidden">;

/** The choice after [choice], or "changed" when it would show more than its sender knew another device had closed. */
export function chosen(before: ListNotes, choice: Choice): Choosing | "changed" | "full" {
  if (choice.kind === "less") {
    const hidden = [...new Set([...before.hidden, ...choice.hide])];
    return hidden.length > MAX_HIDDEN ? "full" : { show: choice.off ? false : before.show, hidden };
  }
  const back = new Set(choice.unhide);
  const next = { show: choice.on ? true : before.show, hidden: before.hidden.filter((card) => !back.has(card)) };
  const same = next.show === before.show && next.hidden.length === before.hidden.length;
  return same || choice.version === before.version ? next : "changed";
}

const open = (choice: Choosing) => {
  const hidden = new Set(choice.hidden);
  return (one: ShownText) => choice.show === true && !hidden.has(one.card);
};

/**
 * What a publication or an Update leaves chosen and would show. [sent] names every text to show; what the
 * choice closes is left out. Sent without `notes` (a client from before them), the texts people see now stay
 * with the cards that stay ([previousItems], the list they see, to [nextItems]), and nothing is added.
 */
export function settleListNotes(input: {
  before: ListNotes;
  sent: SentNotes | null;
  isNew: boolean;
  previousItems: readonly unknown[];
  nextItems: readonly unknown[];
}): Choosing & { texts: ShownText[] } {
  const { before, sent } = input;
  const choice = {
    show: input.isNew ? sent?.show ?? null : before.show,
    hidden: [...new Set([...before.hidden, ...(sent?.hide ?? [])])],
  };
  if (sent !== null) return { ...choice, texts: sent.cards.filter(open(choice)) };
  if (before.shown.length === 0) return { ...choice, texts: [] };
  const places = sameCards(input.previousItems, input.nextItems);
  return {
    ...choice,
    texts: inOrder(before.shown.filter(open(choice)).flatMap((one) => {
      const at = places.get(one.at);
      return at === undefined ? [] : [{ ...one, at }];
    })),
  };
}

/** Whether an Update's texts are the ones its author's list has already, and it hides nothing more. */
export function sameListNotes(before: ListNotes, sent: SentNotes | null, texts: readonly ShownText[]): boolean {
  if (sent === null) return true;
  if (sent.hide.some((card) => !before.hidden.includes(card))) return false;
  const seen = new Map((before.waiting ?? before.shown).map((one) => [one.at, one]));
  return seen.size === texts.length && texts.every((one) => seen.get(one.at)?.card === one.card && seen.get(one.at)?.text === one.text);
}

/**
 * Where each card of a list is in its next version: first by title and picture, twins in their order while there
 * are as many of them, then by either when only one card left on both sides has it. A card that cannot be told is
 * not in the answer: of two twins one is gone, and nobody knows which.
 */
export function sameCards(previous: readonly unknown[], next: readonly unknown[]): Map<number, number> {
  const titleOf = (raw: unknown) => {
    const title = (raw as { title?: unknown } | null)?.title;
    return typeof title === "string" && title !== "" ? title : null;
  };
  const pictureOf = (raw: unknown) => {
    const { imageUrl, attribution } = (raw ?? {}) as { imageUrl?: unknown; attribution?: { originalUrl?: unknown } };
    if (typeof imageUrl !== "string") return null;
    const [key, catalogue] = pictureIdentity(imageUrl, typeof attribution?.originalUrl === "string" ? attribution.originalUrl : null);
    return catalogue ?? key;
  };
  const keysOf = (items: readonly unknown[]) => items.map((item) => ({ title: titleOf(item), picture: pictureOf(item) }));
  const [before, after] = [keysOf(previous), keysOf(next)];
  const found = new Map<number, number>();
  const taken = new Set<number>();
  const pair = (keyOf: (one: { title: string | null; picture: string | null }) => string | null, twins: boolean) => {
    const group = (items: typeof before, used: { has(at: number): boolean }) => {
      const places = new Map<string, number[]>();
      items.forEach((item, at) => {
        const key = used.has(at) ? null : keyOf(item);
        if (key !== null) places.set(key, [...(places.get(key) ?? []), at]);
      });
      return places;
    };
    const there = group(after, taken);
    for (const [key, from] of group(before, found)) {
      const to = there.get(key) ?? [];
      if (from.length !== to.length || (!twins && from.length > 1)) continue;
      from.forEach((at, nth) => {
        found.set(at, to[nth]!);
        taken.add(to[nth]!);
      });
    }
  };
  pair((one) => (one.title === null && one.picture === null ? null : JSON.stringify([one.title, one.picture])), true);
  pair((one) => one.title, false);
  pair((one) => one.picture, false);
  return found;
}

const toParts = (texts: readonly ShownText[]): string[] => packed(texts.map((one) => JSON.stringify([one.at, one.card, one.text])));

/** Said without the cause: what JSON.parse complains of quotes the text. */
const unavailable = () => new Error("The list's card texts are unavailable");

function fromParts(parts: readonly unknown[]): ShownText[] {
  return parts.flatMap((part) => {
    let entries: unknown;
    try {
      entries = JSON.parse(part as string);
    } catch {
      throw unavailable();
    }
    if (!Array.isArray(entries)) throw unavailable();
    return entries.map((entry: unknown) => {
      const [at, card, text] = Array.isArray(entry) ? (entry as unknown[]) : [];
      if (typeof at !== "number" || typeof card !== "string" || typeof text !== "string") throw unavailable();
      return { at, card, text };
    });
  });
}

const choiceRef = (listId: string): DocumentReference => getFirestore().collection(LIST_NOTES).doc(listId);
const partRef = (listId: string, kind: "s" | "w", part: number): DocumentReference => getFirestore().collection(LIST_NOTES).doc(`${listId}~${kind}${part}`);
const countOf = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0);

/** A list's texts and its author's choice, read whole or not at all: texts that cannot be read are never taken for none. */
export async function readListNotes(transaction: Transaction, listId: string): Promise<ListNotes> {
  const doc = await transaction.get(choiceRef(listId));
  if (!doc.exists) return NO_LIST_NOTES;
  const textsOf = async (kind: "s" | "w", count: number): Promise<ShownText[]> => {
    const parts = await Promise.all(Array.from({ length: count }, (_, part) => transaction.get(partRef(listId, kind, part))));
    return fromParts(parts.map((part) => part.get("texts")));
  };
  let hidden: unknown;
  try {
    hidden = JSON.parse(doc.get("hidden") as string);
  } catch {
    throw unavailable();
  }
  const version = doc.get("version");
  if (!Array.isArray(hidden) || typeof version !== "number") throw unavailable();
  const waits = doc.get("waits") === true;
  const show: unknown = doc.get("show");
  const [shown, waiting] = await Promise.all([textsOf("s", countOf(doc.get("shownParts"))), textsOf("w", countOf(doc.get("waitingParts")))]);
  return { version, show: typeof show === "boolean" ? show : null, hidden: hidden as string[], shown, waiting: waits ? waiting : null, ...(doc.get("unjudged") === true ? { unjudged: true as const } : {}) };
}

/** The same outside a transaction that writes: one consistent reading. */
export function listNotesNow(listId: string): Promise<ListNotes> {
  return getFirestore().runTransaction((transaction) => readListNotes(transaction, listId), { readOnly: true });
}

/** [next] as it may stand: what is closed is in neither set, and the version moves when anything does. */
export function nextListNotes(before: ListNotes, next: Omit<ListNotes, "version">): ListNotes {
  const may = open(next);
  const settled = { show: next.show, hidden: next.hidden, shown: next.shown.filter(may), waiting: next.waiting?.filter(may) ?? null };
  const { version, ...was } = before;
  return JSON.stringify(settled) === JSON.stringify({ show: was.show, hidden: was.hidden, shown: was.shown, waiting: was.waiting }) ? before : { ...settled, version: version + 1, ...(next.unjudged ? { unjudged: true } : {}) };
}

/** What the list carries of them; undefined while nothing was ever chosen. */
export function notesOnList(notes: ListNotes): NotesOnList | undefined {
  return notes.version === 0 ? undefined : { version: notes.version, show: notes.show, cards: placesOf(notes.shown) };
}

/** What a publication's answer tells its author: the choice as the server has it, and the cards whose texts went out, or wait. */
export function notesInAnswer(notes: ListNotes): { notes?: NotesOnList & { hidden: readonly string[] } } {
  return notes.version === 0 ? {} : { notes: { version: notes.version, show: notes.show, cards: placesOf(notes.waiting ?? notes.shown), hidden: notes.hidden } };
}

/** An Update's texts as staff judge them: beside each, what people see on that card now, null for a new one. */
export function textsForStaff(notes: ListNotes): { at: number; text: string; was: string | null }[] {
  const now = new Map(notes.shown.map((one) => [one.card, one.text]));
  return (notes.waiting ?? []).map(({ at, card, text }) => ({ at, text, was: now.get(card) ?? null }));
}

export const placesOf = (texts: readonly ShownText[]): number[] => texts.map((one) => one.at).sort((a, b) => a - b);

/** Writes [next] over [before], which this transaction read; nothing when they are the same. */
export function writeListNotes(transaction: Transaction, listId: string, authorUid: string, before: ListNotes, next: ListNotes): void {
  if (next.version === before.version) return;
  const put = (kind: "s" | "w", was: readonly ShownText[], now: readonly ShownText[]): number => {
    const [old, parts] = [toParts(was), toParts(now)];
    parts.forEach((texts, at) => {
      if (texts !== old[at]) transaction.set(partRef(listId, kind, at), { listId, authorUid, texts });
    });
    for (let at = parts.length; at < old.length; at += 1) transaction.delete(partRef(listId, kind, at));
    return parts.length;
  };
  transaction.set(choiceRef(listId), {
    listId,
    authorUid,
    version: next.version,
    show: next.show,
    hidden: JSON.stringify(next.hidden),
    shownParts: put("s", before.shown, next.shown),
    waitingParts: put("w", before.waiting ?? [], next.waiting ?? []),
    waits: next.waiting !== null,
    unjudged: next.unjudged === true,
  });
}

/** The check's word on the texts of [version] is filed, or there was nothing to file. */
export async function markTextsJudged(listId: string, version: number): Promise<void> {
  await getFirestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(choiceRef(listId));
    if (doc.exists && doc.get("version") === version && doc.get("unjudged") === true) transaction.update(choiceRef(listId), { unjudged: false });
  });
}

/** The texts a write has to ask about: those not shown already, and all it would show while those are unjudged. */
export function textsToAsk(before: ListNotes, sent: SentNotes | null, texts: readonly ShownText[]): string[] {
  const judged = new Set(before.unjudged ? [] : before.shown.map((one) => one.text));
  return (sent === null ? before.shown : texts).map((one) => one.text).filter((text) => !judged.has(text));
}

/** Everything kept of a list's texts, gone: the list was withdrawn or taken down. */
export async function removeListNotes(listId: string): Promise<void> {
  const refs = await listNotesRefs(listId);
  if (refs.length === 0) return;
  const batch = getFirestore().batch();
  refs.forEach((ref) => batch.delete(ref));
  await batch.commit();
}

/** Every document kept of a list's texts: the choice and a few parts. */
export async function listNotesRefs(listId: string): Promise<DocumentReference[]> {
  return (await getFirestore().collection(LIST_NOTES).where("listId", "==", listId).select().get()).docs.map((doc) => doc.ref);
}

/**
 * The words' check (`wording.ts`), asked about texts apart from the list's names, so a list's own score stays
 * what it was. Google bills it by 100 characters and gives 50 000 such units a month free: 100 cards of 4000
 * characters are 4000. Past either limit below nobody is asked and a person looks instead.
 */
export const UNITS_PER_DAY = 5_000;
export const UNITS_PER_MONTH = 40_000;
const UNIT = 100;
/** Characters in one question: long enough to read as a whole, short enough that one sentence still weighs. */
const QUESTION = 5_000;
const AT_ONCE = 8;
/** How long a publication waits for it; later, the texts count as unchecked. */
export const TEXTS_WAIT_MS = 10_000;

/** The questions [texts] are asked in: whole texts together up to [QUESTION] characters, a longer one in pieces. */
export function questionsOf(texts: readonly string[]): string[] {
  const questions: string[] = [];
  let open: string[] = [];
  let length = 0;
  for (const text of texts) {
    const characters = [...text];
    for (let from = 0; from < characters.length; from += QUESTION) {
      const piece = characters.slice(from, from + QUESTION);
      if (length > 0 && length + 1 + piece.length > QUESTION) {
        questions.push(open.join("\n"));
        open = [];
        length = 0;
      }
      open.push(piece.join(""));
      length += piece.length + (length > 0 ? 1 : 0);
    }
  }
  if (open.length > 0) questions.push(open.join("\n"));
  return questions;
}

export const unitsOf = (questions: readonly string[]): number => questions.reduce((sum, one) => sum + Math.ceil([...one].length / UNIT), 0);

/** Counts [units] for the account's day and the project's month; false when either has no room. */
export async function chargeTexts(uid: string, units: number, nowMs: number = Date.now()): Promise<boolean> {
  const refused = (limit: string) => {
    console.warn("Card texts not checked", JSON.stringify({ limit, units }));
    return false;
  };
  if (!(await countToday("wordingUsage", uid, "units", units, UNITS_PER_DAY, nowMs))) return refused("day");
  const db = getFirestore();
  const ref = db.doc(`${PROJECT_SPEND}/${dayKey(nowMs).slice(0, 7)}`);
  const fits = await db.runTransaction(async (transaction) => {
    const used = (await transaction.get(ref)).get("cardTexts");
    const before = typeof used === "number" ? used : 0;
    if (before + units > UNITS_PER_MONTH) return false;
    transaction.set(ref, { cardTexts: before + units }, { merge: true });
    return true;
  });
  return fits || refused("month");
}

/** What the check says of [texts] new to the list: null when they are fine, otherwise why a person should look. */
export async function checkTexts(
  uid: string,
  texts: readonly string[],
  tools: { ask: ReadWords; charge: (uid: string, units: number) => Promise<boolean>; waitMs: number } = { ask: realModeration, charge: chargeTexts, waitMs: TEXTS_WAIT_MS },
): Promise<TextsWhy | null> {
  // Too little to judge is not asked, as for a list's names.
  const questions = questionsOf(texts).filter((one) => one.length >= ENOUGH_TO_JUDGE);
  if (questions.length === 0) return null;
  let sexual = 0;
  let unchecked = false;
  const asking = async (): Promise<void> => {
    if (!(await tools.charge(uid, unitsOf(questions)))) {
      unchecked = true;
      return;
    }
    const left = [...questions];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let one = left.shift(); one !== undefined; one = left.shift()) {
        const verdict = await tools.ask(one);
        if (verdict === null) unchecked = true;
        else sexual = Math.max(sexual, verdict.sexual);
      }
    }));
  };
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), tools.waitMs);
  });
  const asked = asking().catch((error: unknown) => {
    unchecked = true;
    console.warn("Card texts not checked", error instanceof Error ? error.name : "");
  });
  if ((await Promise.race([asked, late])) === "late") unchecked = true;
  clearTimeout(timer);
  const worth = decideWordingConcern({ sexual, derogatory: 0, profanity: 0 }) !== "none";
  return worth || unchecked ? { sexual: worth ? sexual : null, unchecked } : null;
}
