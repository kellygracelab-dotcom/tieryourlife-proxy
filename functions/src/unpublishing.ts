/**
 * Withdrawing a list finishes, also after a failure halfway (Codex audit B05, 03.12.2026). The list's
 * document goes first, in one batch with its hold, audit row and topic count; its pictures, the site's CDN
 * note and the app's rankings of it follow. Before, a failure after the batch left those for good: the
 * same `DELETE /lists/{id}` again found no list and answered `204` at once.
 *
 * Now the batch also writes `unpublishings/{listId}` `{listId, authorUid, at, paths?}`, server only, and
 * [finishUnpublishing] does what follows from it, then deletes it. Each step may run again: pictures are
 * deleted or kept in `pictureDeletions` (src/pictureDeletions.ts), the CDN note is written with the
 * `published/` files read once and kept in `paths` (so a run after the files are gone still names them),
 * rankings that are gone are not found again. The author's `DELETE` again finishes it; so does
 * `copyPicturesSoon` every quarter of an hour for one older than [STALE_AFTER_MS].
 */

import { getFirestore } from "firebase-admin/firestore";
import { removeListNotes } from "./listNotes";
import { discardPublishedOrQueue } from "./publishedPictures";
import { discardRankingsOf } from "./rankingRemains";
import { notePurge, publishedFilesOf, realPurgeNoteTools, type WebCdnPurge } from "./webCdnPurge";

export const UNPUBLISHINGS = "unpublishings";
/** Older than this, nobody is still running it. */
export const STALE_AFTER_MS = 10 * 60 * 1000;
export const UNPUBLISHINGS_PER_RUN = 10;

export interface UnpublishingTools {
  publishedFilesOf(listId: string): Promise<string[]>;
  discardPictures(listId: string): Promise<void>;
  notePurge(purge: WebCdnPurge): Promise<void>;
  discardRankingsOf(listId: string): Promise<void>;
  /** The texts its author showed on its cards (src/listNotes.ts). */
  discardNotes(listId: string): Promise<void>;
}

export const unpublishingOf = (listId: string) => getFirestore().collection(UNPUBLISHINGS).doc(listId);

/** The record the withdrawal's batch writes beside deleting the list. */
export function unpublishingRecord(listId: string, authorUid: string, nowMs: number) {
  return { listId, authorUid, at: nowMs };
}

/** Everything that follows from a withdrawn list, then its record gone. False when there was none. */
export async function finishUnpublishing(listId: string, tools: UnpublishingTools): Promise<boolean> {
  const ref = unpublishingOf(listId);
  const record = await ref.get();
  if (!record.exists) return false;
  await tools.discardNotes(listId);
  let paths = record.get("paths") as string[] | undefined;
  if (!Array.isArray(paths)) {
    // Read once, before anything is deleted, and kept: a later run finds the folder empty.
    paths = await tools.publishedFilesOf(listId);
    await ref.update({ paths });
  }
  await tools.discardPictures(listId);
  await Promise.all([tools.notePurge({ listId, reason: "withdrawn", paths }), tools.discardRankingsOf(listId)]);
  await ref.delete();
  return true;
}

/** The author's own unfinished withdrawal of [listId], if there is one: finished. */
export async function finishOwnUnpublishing(listId: string, uid: string, tools: UnpublishingTools): Promise<boolean> {
  const record = await unpublishingOf(listId).get();
  if (!record.exists || record.get("authorUid") !== uid) return false;
  return finishUnpublishing(listId, tools);
}

/** Withdrawals nobody finished, the oldest first; each failure is left for the next pass. */
export async function finishStaleUnpublishings(tools: UnpublishingTools, nowMs: number = Date.now()): Promise<{ finished: number; failed: number }> {
  const stale = await getFirestore().collection(UNPUBLISHINGS).where("at", "<", nowMs - STALE_AFTER_MS).orderBy("at", "asc").limit(UNPUBLISHINGS_PER_RUN).get();
  let finished = 0;
  let failed = 0;
  for (const doc of stale.docs) {
    try {
      if (await finishUnpublishing(doc.id, tools)) finished += 1;
    } catch (error) {
      failed += 1;
      console.warn(`Unpublishing ${doc.id} not finished: ${(error as Error).message}`);
    }
  }
  return { finished, failed };
}

/** The real steps: the list's public folders (failures kept for the retries), its CDN note, the app's rankings of it. */
export function realUnpublishingTools(): UnpublishingTools {
  return {
    publishedFilesOf,
    discardPictures: (listId) => discardPublishedOrQueue(listId, "withdrawn"),
    notePurge: (purge) => notePurge(purge, realPurgeNoteTools(), { now: false }),
    discardRankingsOf,
    discardNotes: removeListNotes,
  };
}
