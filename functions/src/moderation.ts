/**
 * When a complaint takes a list out of the feed, and when it stops being able
 * to. Pure, like the rest of the deciding here; `community.ts` does the writes.
 */
/** Five, because five is what a person reads before choosing at random; the sixth is a note about filing, not a complaint. */
export const REPORT_REASONS = [
  "sexual",
  "violence",
  "hate",
  "spam",
  "other",
  "wrong_category",
] as const;
export type Reason = (typeof REPORT_REASONS)[number];

/** A list in the wrong place is still a list people may see; moderators move it. */
export const NEVER_HIDES: Reason = "wrong_category";

/**
 * Three, so one person cannot silence anybody they dislike -- except the one
 * complaint that cannot wait: a list reported as sexual content.
 */
export const REPORTS_BEFORE_HIDING = 3;
export const HIDES_ON_FIRST: Reason = "sexual";

/** Three accounts made this morning are one person as often as not. */
export const ACCOUNT_AGE_TO_HIDE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether a complaint counts towards taking a list out of the feed. A guest is
 * one request away, a week-old account barely more, and a banned account has
 * shown what it does, so theirs are kept for the staff to read but move nothing.
 */
export function weighsOnHiding(reporter: { isAnonymous: boolean; banned: boolean; accountAgeMs: number }): boolean {
  return !reporter.isAnonymous && !reporter.banned && reporter.accountAgeMs >= ACCOUNT_AGE_TO_HIDE_MS;
}

/**
 * Staff do not judge staff: a list by the owner or a moderator, a moderator's
 * own included, is the owner's alone to take down, ban for, dismiss, move or report.
 */
export function mayJudge(actor: "owner" | "moderator", author: "owner" | "moderator" | null): boolean {
  return actor === "owner" || author === null;
}

/**
 * Whom a takedown bans: the author the list itself names, and only when the
 * list is gone, the one a complaint kept. A complaint about an anonymous list
 * names nobody, so the list has to be asked first.
 */
export function banTarget(listAuthorUid: unknown, filedAuthorUids: unknown[]): string | null {
  const named = (uid: unknown): uid is string => typeof uid === "string" && uid.length > 0;
  if (named(listAuthorUid)) return listAuthorUid;
  return filedAuthorUids.find(named) ?? null;
}

export interface HideInput {
  reasons: Reason[];
  /** True once somebody has looked at this snapshot and left it up. */
  reviewed: boolean;
}

/**
 * A snapshot that has been looked at and kept is never hidden again, or three
 * accounts could keep a list invisible for ever; the complaints still arrive
 * and are shown. Reviewing is per snapshot: republishing makes a new one, or
 * one approval would be a shield to hide anything behind.
 */
export function decideHide({ reasons, reviewed }: HideInput): boolean {
  if (reviewed) return false;
  const complaints = reasons.filter((reason) => reason !== NEVER_HIDES);
  if (complaints.includes(HIDES_ON_FIRST)) return true;
  return complaints.length >= REPORTS_BEFORE_HIDING;
}

export interface QueuedReport {
  listId: string;
  listTitle: string;
  authorName: string;
  reason: Reason;
  note: string | null;
  createdAtMs: number;
}

export interface ListStanding {
  hidden: boolean;
  reviewed: boolean;
  /**
   * The picture the list shows in the feed, so a moderator can see what was
   * complained about without opening it. The whole complaint is often the
   * picture; making somebody travel to it is making them decide blind.
   */
  coverImageUrl: string | null;
  authorUid: string | null;
  authorPhotoUrl: string | null;
  /** Published without a name: its author goes only to the owner. */
  anonymous: boolean;
  /** How many of its cards show a text of the author's own (src/listNotes.ts). */
  noteCards?: number;
}

export interface QueuedList {
  listId: string;
  listTitle: string;
  authorName: string;
  authorUid: string | null;
  authorPhotoUrl: string | null;
  /** Published without a name: its author goes only to the owner. */
  anonymous: boolean;
  coverImageUrl: string | null;
  /** Newest first, because the last thing said is the most useful. */
  reasons: Reason[];
  notes: string[];
  reportCount: number;
  /** When the most recent complaint arrived. The queue is ordered by it. */
  newestAtMs: number;
  hidden: boolean;
  reviewed: boolean;
  noteCards: number;
}

/**
 * One row per list rather than per complaint: the decision is about a list.
 * How many complained is kept, being the difference between one person
 * taking offence and a queue forming.
 */
export function groupReports(
  reports: QueuedReport[],
  state: Map<string, ListStanding>,
): QueuedList[] {
  const byList = new Map<string, QueuedReport[]>();
  for (const report of reports) {
    const kept = byList.get(report.listId);
    if (kept) kept.push(report);
    else byList.set(report.listId, [report]);
  }

  return [...byList.values()]
    .map((filed) => {
      const newest = [...filed].sort((a, b) => b.createdAtMs - a.createdAtMs);
      const known = state.get(newest[0].listId) ?? {
        hidden: false,
        reviewed: false,
        coverImageUrl: null,
        authorUid: null,
        authorPhotoUrl: null,
        anonymous: false,
        noteCards: 0,
      };
      return {
        listId: newest[0].listId,
        listTitle: newest[0].listTitle,
        authorName: newest[0].authorName,
        authorUid: known.authorUid,
        authorPhotoUrl: known.authorPhotoUrl,
        anonymous: known.anonymous,
        coverImageUrl: known.coverImageUrl,
        reasons: newest.map((one) => one.reason),
        notes: newest.map((one) => one.note).filter((note): note is string => note !== null),
        reportCount: newest.length,
        newestAtMs: newest[0].createdAtMs,
        hidden: known.hidden,
        reviewed: known.reviewed,
        noteCards: known.noteCards ?? 0,
      };
    })
    .sort((a, b) => {
      // A list nobody can see is waiting on this queue in a way the others are
      // not: until somebody looks, its author is being punished by three
      // strangers. Those come first however old they are.
      if (a.hidden !== b.hidden) return a.hidden ? -1 : 1;
      return b.newestAtMs - a.newestAtMs;
    });
}
