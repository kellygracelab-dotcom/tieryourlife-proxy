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
import { revisionOf } from "./listRevision";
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
}): boolean {
  if (!input.on || input.staff || input.house) return false;
  if (input.approved.underReview === true || awaitsApproval(input.approved)) return false;
  return wordsWorthALook(input.wording) || input.edgeNames.length > 0;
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
    why: { words: why.words ?? null, pictures: Array.isArray(why.pictures) ? why.pictures : [] },
    edgeNames: strings(data.edgeNames),
    sawMovedByStaff: data.sawMovedByStaff ?? null,
    ...(data.submittedAt ? { submittedAt: data.submittedAt as Timestamp } : {}),
  };
}

/** The refusal mark on a list, when it has one. */
export function readRefusedMark(raw: unknown): RefusedMark | null {
  const mark = raw as Partial<RefusedMark> | null | undefined;
  if (!mark || typeof mark.reason !== "string" || typeof mark.at !== "number" || typeof mark.revision !== "number") return null;
  return { reason: mark.reason, at: mark.at, revision: mark.revision };
}

/** The list as its author sees it while an Update waits: the waiting version over the approved one. */
export function asAuthorSees<T extends object>(approved: T, pending: PendingUpdate | null): T {
  if (pending === null) return approved;
  const seen: Record<string, unknown> = { ...(approved as Record<string, unknown>), ...pending.list, revision: pending.revision, sentKey: pending.sentKey };
  for (const field of pending.cleared) delete seen[field];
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
export function staleForAuthor(base: number | null, seen: { revision?: unknown } | null | undefined, refused: RefusedMark | null): boolean {
  if (base === null) return false;
  if (base === revisionOf(seen)) return false;
  return !(refused !== null && base === refused.revision);
}

/**
 * What approving writes over the list [current]: the waiting version, its time now, a revision past both,
 * the marks gone. Out of the feed after reports meanwhile, it stays out. A list staff moved after the
 * Update was sent keeps their place.
 */
export function approvalWrite(current: Record<string, unknown>, pending: PendingUpdate): Record<string, unknown> {
  const write: Record<string, unknown> = {
    ...pending.list,
    updatedAt: FieldValue.serverTimestamp(),
    revision: Math.max(pending.revision, revisionOf(current) + 1),
    sentKey: pending.sentKey,
    underReview: current.underReview === true || pending.list.underReview === true,
    pendingUpdate: FieldValue.delete(),
    updateRefused: FieldValue.delete(),
  };
  for (const field of pending.cleared) write[field] = FieldValue.delete();
  if (movedSince(current, pending)) {
    for (const field of PLACEMENT_FIELDS) write[field] = field in current && current[field] !== undefined ? current[field] : FieldValue.delete();
  }
  return write;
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
export function whyOf(wording: WordingVerdict | null, edges: readonly { name: string; verdict: SafeSearchVerdict | null }[]): UpdateWhy {
  return {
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
export function authorMarks(data: { pendingUpdate?: unknown; updateRefused?: unknown }): { updateUnderReview?: true; updateRefused?: { reason: string; at: number } } {
  const refused = readRefusedMark(data.updateRefused);
  return {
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
