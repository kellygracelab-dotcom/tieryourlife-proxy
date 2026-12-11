import { getFirestore } from "firebase-admin/firestore";
import { countSubjectReports } from "./subjectReports";
import { PENDING_UPDATES } from "./updateReview";

/**
 * What waits for the staff, counted and never read: `GET /lists/admin/counts` and the staff push
 * (src/staffDigest.ts) count the same queues.
 */
export interface QueueCounts {
  /** Open reports about lists. */
  reports: number;
  /** Section proposals waiting. */
  proposals: number;
  /** New lists waiting for approval before the feed (src/feedApproval.ts). */
  awaitingApproval: number;
  /** Updates of published lists held for staff (src/updateReview.ts). */
  updatesAwaiting: number;
  /** Reports about a ranking, an author or a face (src/subjectReports.ts). */
  subjectReports: number;
}

export const QUEUE_KEYS = ["reports", "proposals", "awaitingApproval", "updatesAwaiting", "subjectReports"] as const satisfies readonly (keyof QueueCounts)[];

export async function queueCounts(): Promise<QueueCounts> {
  const db = getFirestore();
  const [reports, proposals, approvals, updates, subjects] = await Promise.all([
    db.collection("reports").count().get(),
    db.collection("sections").where("status", "==", "pending").count().get(),
    db.collection("publishedLists").where("awaitingApproval", "==", true).count().get(),
    db.collection(PENDING_UPDATES).count().get(),
    countSubjectReports(),
  ]);
  return {
    reports: reports.data().count,
    proposals: proposals.data().count,
    awaitingApproval: approvals.data().count,
    updatesAwaiting: updates.data().count,
    subjectReports: subjects,
  };
}

/** Everything waiting, all queues together: the number to show on the admin's door. */
export function queueTotal(counts: QueueCounts): number {
  return QUEUE_KEYS.reduce((sum, key) => sum + counts[key], 0);
}
