/**
 * An Update that waits for staff (Danylo, 29.11.2026, update-review BRIEF). An Update of a list people can
 * see waits for the owner or a moderator when its words reach [WORTH_A_LOOK] or a picture new to it passed
 * SafeSearch on the edge (`onTheEdge` in src/safety.ts). Until somebody decides, every reader -- the feed,
 * sections and topics, search, Popular, the list's address, rankings -- sees the last approved version:
 * the waiting one is kept apart, in `pendingUpdates/{listId}`, and the list itself is not written but for a
 * small mark its author is shown by. Approved, the waiting version becomes the list; refused, it is dropped
 * and the author is told why. A newer Update replaces the waiting one, and goes out at once when it is clean.
 *
 * Never held: the owner's, a moderator's and the house's lists; a list still waiting for its first approval
 * (src/feedApproval.ts: staff see its latest version there) and a list out of the feed after reports. The
 * switch is `config/feedApproval`, as for new lists: off, Updates go out at once; unreadable, it is on.
 * Pure but for the field values; src/community.ts reads and writes.
 */

import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { awaitsApproval } from "./feedApproval";
import { contentRevisionOf, contentWritten, revisionOf } from "./listRevision";
import type { SafeSearchVerdict } from "./safety";
import { decideWordingConcern, type WordingVerdict } from "./wording";

export const PENDING_UPDATES = "pendingUpdates";

/** A refusal says why in at most this many characters. */
export const MAX_REFUSAL_REASON = 500;

/**
 * How long an Update that may wait waits for the words' verdict, asked while its pictures are copied. Past
 * it the words count as unread, as a classifier that fails does: publishing never stops on the classifier.
 */
export const WORDING_WAIT_MS = 5_000;

/** What made an Update wait: the words' sexual score at or above the bar, and the pictures on the edge. */
export interface UpdateWhy {
  words: { sexual: number } | null;
  /** By file name in `published/{listId}/`, with what Vision said. */
  pictures: { name: string; adult: string; racy: string; violence: string }[];
  /** The cards' own texts it would show (src/listNotes.ts): their score when worth a look, and whether some went unread. */
  texts?: TextsWhy | null;
}

export interface TextsWhy {
  sexual: number | null;
  unchecked: boolean;
}

/** `pendingUpdates/{listId}`: the waiting version, as the list would be written. */
export interface PendingUpdate {
  listId: string;
  authorUid: string;
  /** The revision the author's clients hold for it: past the list's and any waiting or refused before. */
  revision: number;
  sentKey: string;
  /** The list's revision when this was sent: the approved version it is shown beside. */
  approvedRevision: number;
  /** The list's fields as the Update would have written them, without `updatedAt`. */
  list: Record<string, unknown>;
  /** Fields the Update would have removed from the list. */
  cleared: string[];
  why: UpdateWhy;
  /** The copies on the edge this version shows: still on the edge in the next Update that shows them. */
  edgeNames: string[];
  /** The cards, by their place in this version, whose texts wait with it (src/listNotes.ts); absent without any. */
  noteCards?: number[];
  /** Where staff had moved the list when this was sent; moved since, the list keeps the staff's place. */
  sawMovedByStaff: unknown;
  submittedAt?: Timestamp;
}

/** The mark on a list whose Update waits: only its author is told. */
export interface PendingMark {
  revision: number;
  at: Timestamp | FieldValue;
}

/** The mark on a list whose last Update was refused, until its author publishes again. */
export interface RefusedMark {
  reason: string;
  /** Epoch ms. */
  at: number;
  /** The revision the refused version had: an Update read at it is not stale. */
  revision: number;
}

/** The fields staff place a list by; a list they moved after an Update was sent keeps them. */
export const PLACEMENT_FIELDS = ["category", "topicId", "topicName", "proposedSection", "movedByStaff"] as const;

/**
 * The fields only the server and staff write: a waiting version's copy of them is as they were when it was
 * sent, so the list's own always stand. Out of the feed after reports stays out; a staff move stays.
 */
export const STAFF_FIELDS = ["underReview", "reviewed", "movedByStaff", "awaitingApproval"] as const;

/** Whether the words reach the queue's bar ([WORTH_A_LOOK]): unread words never do. */
export function wordsWorthALook(wording: WordingVerdict | null): boolean {
  return wording !== null && decideWordingConcern(wording) !== "none";
}

/**
 * Whether this Update waits for staff: the switch on, an author who is not staff, not the house, a list
 * people can see now, and words worth a look or a copy on the edge among the ones it shows.
 */
export function holdsUpdate(input: {
  on: boolean;
  staff: boolean;
  house: boolean;
  approved: { underReview?: unknown; awaitingApproval?: unknown };
  wording: WordingVerdict | null;
  edgeNames: readonly string[];
  texts?: TextsWhy | null;
}): boolean {
  if (!input.on || input.staff || input.house) return false;
  if (input.approved.underReview === true || awaitsApproval(input.approved)) return false;
  return wordsWorthALook(input.wording) || input.edgeNames.length > 0 || (input.texts ?? null) !== null;
}

/** Whether a list could have an Update held at all, before its words and pictures are known. */
export function mayHoldUpdate(input: { on: boolean; house: boolean; approved: { underReview?: unknown; awaitingApproval?: unknown } }): boolean {
  return input.on && !input.house && input.approved.underReview !== true && !awaitsApproval(input.approved);
}

const isDelete = (value: unknown): boolean => value instanceof FieldValue && value.isEqual(FieldValue.delete());

/**
 * The waiting version of [document], the fields an Update writes: removals become [cleared], the time of
 * writing is left to the approval, and nothing else may be a field value.
 */
export function pendingFieldsOf(document: Record<string, unknown>): { list: Record<string, unknown>; cleared: string[] } {
  const list: Record<string, unknown> = {};
  const cleared: string[] = [];
  for (const [field, value] of Object.entries(document)) {
    if (field === "updatedAt") continue;
    if (isDelete(value)) cleared.push(field);
    else if (value instanceof FieldValue) throw new Error(`A waiting Update cannot keep ${field} as a field value`);
    else list[field] = value;
  }
  return { list, cleared };
}

/** Reads `pendingUpdates/{id}`; null when it is not one. */
export function readPendingUpdate(raw: unknown): PendingUpdate | null {
  const data = (raw ?? {}) as Record<string, unknown>;
  if (typeof data.listId !== "string" || typeof data.authorUid !== "string" || typeof data.revision !== "number") return null;
  if (data.list === null || typeof data.list !== "object") return null;
  const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);
  const why = (data.why ?? {}) as Partial<UpdateWhy>;
  return {
    listId: data.listId,
    authorUid: data.authorUid,
    revision: data.revision,
    sentKey: typeof data.sentKey === "string" ? data.sentKey : "",
    approvedRevision: typeof data.approvedRevision === "number" ? data.approvedRevision : 0,
    list: data.list as Record<string, unknown>,
    cleared: strings(data.cleared),
    why: { words: why.words ?? null, pictures: Array.isArray(why.pictures) ? why.pictures : [], texts: why.texts ?? null },
    edgeNames: strings(data.edgeNames),
    sawMovedByStaff: data.sawMovedByStaff ?? null,
    ...(Array.isArray(data.noteCards) ? { noteCards: data.noteCards as number[] } : {}),
    ...(data.submittedAt ? { submittedAt: data.submittedAt as Timestamp } : {}),
  };
}

/** The refusal mark on a list, when it has one. */
export function readRefusedMark(raw: unknown): RefusedMark | null {
  const mark = raw as Partial<RefusedMark> | null | undefined;
  if (!mark || typeof mark.reason !== "string" || typeof mark.at !== "number" || typeof mark.revision !== "number") return null;
  return { reason: mark.reason, at: mark.at, revision: mark.revision };
}

/**
 * The list as its author sees it while an Update waits: the waiting version over the approved one, the
 * fields only the server and staff write ([STAFF_FIELDS]) as the list has them now.
 */
export function asAuthorSees<T extends object>(approved: T, pending: PendingUpdate | null): T {
  if (pending === null) return approved;
  const now = approved as Record<string, unknown>;
  const seen: Record<string, unknown> = { ...now, ...pending.list, revision: pending.revision, sentKey: pending.sentKey };
  // The waiting version is its author's content: its revision is the content's.
  delete seen.contentRevision;
  for (const field of pending.cleared) delete seen[field];
  if (now.cardNotes) seen.cardNotes = { ...(now.cardNotes as object), cards: pending.noteCards ?? [] };
  for (const field of STAFF_FIELDS) {
    if (field in now && now[field] !== undefined) seen[field] = now[field];
    else delete seen[field];
  }
  return seen as T;
}

/** The revision the next version gets: past the list's, the waiting one's and a refused one's. */
export function nextRevisionAfter(approved: { revision?: unknown } | null | undefined, pending: PendingUpdate | null, refused: RefusedMark | null): number {
  return Math.max(revisionOf(approved), pending?.revision ?? 0, refused?.revision ?? 0) + 1;
}

/**
 * Whether an Update read at [base] would write over a version its author has not seen: the one they see
 * ([seen], the waiting version over the list) has moved on. A refused version's revision is not stale:
 * its author's devices hold it, and the list went back under them, not past them.
 */
export function staleForAuthor(base: number | null, seen: { revision?: unknown; contentRevision?: unknown } | null | undefined, refused: RefusedMark | null): boolean {
  if (base === null) return false;
  // Read at the content's revision or after: what moved the revision since changed only pictures' addresses.
  if (base <= revisionOf(seen) && base >= contentRevisionOf(seen)) return false;
  return !(refused !== null && base === refused.revision);
}

/**
 * What approving writes over the list [current]: the waiting version, its time now, a revision past both,
 * the marks gone. The fields only the server and staff write stay the list's: out of the feed after
 * reports meanwhile, it stays out. A list staff moved after the Update was sent keeps their place, and so
 * does one whose waiting place was decided away meanwhile ([placeGone]: its topic merged, rejected or
 * removed, or its proposed section decided).
 */
export function approvalWrite(current: Record<string, unknown>, pending: PendingUpdate, placeGone = false): Record<string, unknown> {
  const write: Record<string, unknown> = {
    ...pending.list,
    updatedAt: FieldValue.serverTimestamp(),
    revision: Math.max(pending.revision, revisionOf(current) + 1),
    sentKey: pending.sentKey,
    pendingUpdate: FieldValue.delete(),
    updateRefused: FieldValue.delete(),
    // Its author's devices hold the waiting version's revision: still a base when nothing but pictures'
    // addresses was written to the list while it waited (14.12.2026).
    ...(contentRevisionOf(current) <= pending.approvedRevision
      ? { contentRevision: pending.revision }
      : contentWritten()),
  };
  for (const field of pending.cleared) write[field] = FieldValue.delete();
  for (const field of STAFF_FIELDS) delete write[field];
  write.underReview = current.underReview === true;
  if (placeGone || movedSince(current, pending)) {
    for (const field of PLACEMENT_FIELDS) write[field] = field in current && current[field] !== undefined ? current[field] : FieldValue.delete();
  }
  return write;
}

/**
 * Whether the place a waiting Update asks for was decided away while it waited: a topic it moves the
 * list into that is gone, rejected or merged, or a proposed section it waits for that is no longer pending.
 * [topic] and [section] are as read now; undefined when the Update asks for neither change.
 */
export function placeGoneSince(
  topic: { status?: unknown; mergedInto?: unknown } | null | undefined,
  section: { status?: unknown } | null | undefined,
): boolean {
  if (topic === null) return true;
  if (topic !== undefined && (topic.status === "rejected" || topic.status === "merged" || (typeof topic.mergedInto === "string" && topic.mergedInto !== ""))) return true;
  if (section === null) return true;
  return section !== undefined && section.status !== "pending";
}

/** Whether staff moved the list after the Update was sent. */
export function movedSince(current: { movedByStaff?: unknown }, pending: PendingUpdate): boolean {
  return JSON.stringify(current.movedByStaff ?? null) !== JSON.stringify(pending.sawMovedByStaff ?? null);
}

/** A refusal's reason: trimmed, 1 to [MAX_REFUSAL_REASON] characters; null otherwise. */
export function refusalReason(body: unknown): string | null {
  const reason = (body as { reason?: unknown } | null)?.reason;
  if (typeof reason !== "string") return null;
  const trimmed = reason.trim();
  return trimmed.length === 0 || trimmed.length > MAX_REFUSAL_REASON ? null : trimmed;
}

/** What made an Update wait, for the queue: the words' score when worth a look, and each picture on the edge. */
export function whyOf(wording: WordingVerdict | null, edges: readonly { name: string; verdict: SafeSearchVerdict | null }[], texts: TextsWhy | null = null): UpdateWhy {
  return {
    texts,
    words: wordsWorthALook(wording) ? { sexual: wording!.sexual } : null,
    pictures: edges.map(({ name, verdict }) => ({
      name,
      adult: verdict?.adult ?? "UNKNOWN",
      racy: verdict?.racy ?? "UNKNOWN",
      violence: verdict?.violence ?? "UNKNOWN",
    })),
  };
}

/** The author's own fields on a list they read: whether an Update waits, and why the last one was refused. */
export function authorMarks(data: { pendingUpdate?: unknown; updateRefused?: unknown; cardNotes?: { version: number; show: boolean | null } }): {
  updateUnderReview?: true;
  updateRefused?: { reason: string; at: number };
  /** Their choice of showing the cards' own texts (src/listNotes.ts); absent, or null, until they make one. */
  ownNotes?: { version: number; show: boolean | null };
} {
  const refused = readRefusedMark(data.updateRefused);
  return {
    ...(data.cardNotes ? { ownNotes: { version: data.cardNotes.version, show: data.cardNotes.show } } : {}),
    ...(data.pendingUpdate ? { updateUnderReview: true as const } : {}),
    ...(refused !== null && !data.pendingUpdate ? { updateRefused: { reason: refused.reason, at: refused.at } } : {}),
  };
}

/**
 * The words' verdict, waited for at most [waitMs]: null when it does not come in time, as when the
 * classifier fails.
 */
export async function wordingWithin(wording: Promise<WordingVerdict | null>, waitMs: number = WORDING_WAIT_MS): Promise<WordingVerdict | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), waitMs);
  });
  try {
    const first = await Promise.race([wording.catch(() => null), late]);
    if (first === "late") {
      console.warn("Wording check late: the Update is judged on its pictures alone");
      return null;
    }
    return first;
  } finally {
    clearTimeout(timer);
  }
}
