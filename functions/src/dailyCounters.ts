/**
 * Records kept by uid or by search words for a limited time (Codex audit PX12, 03.12.2026, so the data
 * disclosure in CONTRACT.md, "Data the service keeps and shares", is true):
 *
 * - The per-account counts behind the daily limits, `{collection}/{YYYY-MM-DD}/.../{uid}`, are needed only
 *   on their own UTC day. Every day older than yesterday is deleted by the nightly `sweepGuests`, so an
 *   erased account's or a swept guest's counts are gone within two days.
 * - `searchMisses` (searches nothing answered) not asked again for [MISSES_KEEP_DAYS] are deleted, as the
 *   search statistics are.
 */

import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { dayKey } from "./quota";

/** Each holds one document per UTC day, with the day's counts by uid under it. */
export const DAILY_COUNTERS = ["pictureSearches", "pictureWeb", "visionUsage", "reportUsage", "pictureUploads", "wordingUsage"] as const;
export const SEARCH_MISSES = "searchMisses";
export const MISSES_KEEP_DAYS = 90;
const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DELETE_BATCH = 400;

/** Deletes every counted day before yesterday; the number of days deleted. */
export async function sweepDailyCounters(nowMs: number): Promise<number> {
  const db = getFirestore();
  const keepFrom = dayKey(nowMs - DAY_MS);
  let days = 0;
  for (const name of DAILY_COUNTERS) {
    for (const ref of await db.collection(name).listDocuments()) {
      if (!DAY.test(ref.id) || ref.id >= keepFrom) continue;
      await db.recursiveDelete(ref);
      days += 1;
    }
  }
  return days;
}

/** Deletes the misses last asked more than [MISSES_KEEP_DAYS] ago; how many. */
export async function sweepSearchMisses(nowMs: number): Promise<number> {
  const db = getFirestore();
  const before = Timestamp.fromMillis(nowMs - MISSES_KEEP_DAYS * DAY_MS);
  let removed = 0;
  for (;;) {
    const old = await db.collection(SEARCH_MISSES).where("lastAt", "<", before).limit(DELETE_BATCH).get();
    if (old.empty) return removed;
    const batch = db.batch();
    old.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += old.size;
    if (old.size < DELETE_BATCH) return removed;
  }
}
