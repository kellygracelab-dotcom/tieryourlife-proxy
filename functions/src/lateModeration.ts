/**
 * A moderation mark that lands after its list changed (Codex audit B16, 03.12.2026). The wording check is
 * answered after the list is stored, and a report is counted after it is filed; before, both wrote
 * `{underReview: true}` with a merge, so a list withdrawn meanwhile came back as a document with that one
 * field, and a list its author had corrected meanwhile was hidden for words it no longer has.
 *
 * Now each mark is written in a transaction that reads the list again: nothing when it is gone, nothing
 * when its revision is no longer the one judged (the newer revision gets its own check, and the reports
 * filed stay and count at the next one), and for reports nothing once staff kept it. A list already out
 * of the feed stays out: nothing here ever puts one back.
 */

import { getFirestore } from "firebase-admin/firestore";
import { revisionOf } from "./listRevision";
import { decideHide, type Reason } from "./moderation";

/** What became of a late mark. */
export type LateMark = "hidden" | "filed" | "kept" | "gone" | "changed";

const PUBLISHED = "publishedLists";

/**
 * Files the wording check's report about revision [judged] of [listId] and, for "hide", takes the list out
 * of the feed, both only while the list is there at that revision.
 */
export async function fileWordingConcernOn(
  listId: string,
  judged: number,
  reportId: string,
  report: Record<string, unknown>,
  hide: boolean,
): Promise<LateMark> {
  const db = getFirestore();
  const listRef = db.collection(PUBLISHED).doc(listId);
  const reportRef = db.collection("reports").doc(reportId);
  const outcome = await db.runTransaction(async (transaction) => {
    const list = await transaction.get(listRef);
    if (!list.exists) return "gone" as const;
    if (revisionOf(list.data()) !== judged) return "changed" as const;
    // A note of an earlier revision still standing in the queue is kept when this one has none to put in its place.
    const earlier: unknown = (await transaction.get(reportRef)).get("note");
    transaction.set(reportRef, typeof earlier === "string" && report.note === null ? { ...report, note: earlier } : report);
    if (!hide) return "filed" as const;
    if (list.get("underReview") !== true) transaction.update(listRef, { underReview: true });
    return "hidden" as const;
  });
  noteLate("wording", listId, outcome);
  return outcome;
}

/**
 * Takes [listId] out of the feed after a report filed against revision [seen], if [reasons] (the reports
 * that count) call for it as the list is now: there, at that revision, not kept by staff.
 */
export async function hideAfterReports(listId: string, seen: number, reasons: readonly Reason[]): Promise<LateMark> {
  const db = getFirestore();
  const listRef = db.collection(PUBLISHED).doc(listId);
  const outcome = await db.runTransaction(async (transaction) => {
    const list = await transaction.get(listRef);
    if (!list.exists) return "gone" as const;
    if (revisionOf(list.data()) !== seen) return "changed" as const;
    if (!decideHide({ reasons: [...reasons], reviewed: list.get("reviewed") === true })) return "kept" as const;
    if (list.get("underReview") !== true) transaction.update(listRef, { underReview: true });
    return "hidden" as const;
  });
  noteLate("report", listId, outcome);
  return outcome;
}

/** One line when a mark found its list gone or changed; no names, no text. */
function noteLate(kind: "wording" | "report", listId: string, outcome: LateMark): void {
  if (outcome === "gone" || outcome === "changed") {
    console.log(JSON.stringify({ severity: "INFO", message: "Late moderation mark skipped", kind, listId, outcome }));
  }
}
