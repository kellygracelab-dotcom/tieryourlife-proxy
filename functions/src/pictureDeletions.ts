/**
 * Public pictures whose deletion failed, kept until it succeeds (Codex audit B04, 03.12.2026). Before, a
 * copy whose deletion failed was simply left out of what was deleted: an erasure went on and deleted the
 * list that was the only way to find it again, and the copy of somebody's photograph stayed public.
 *
 * `pictureDeletions/{auto}` `{at, listId, reason, paths, prefixes, attempts, lastTriedAt?}`, server only:
 * `paths` are files, `prefixes` folders (all their files). Every quarter of an hour `copyPicturesSoon`
 * takes the oldest [RETRIES_PER_RUN] and tries again; a file already gone counts as deleted. A document
 * is removed once everything in it is gone, and the `published/` files it deleted get a CDN purge note
 * (src/webCdnPurge.ts). After [STUCK_AFTER] tries each further failing try logs one ERROR line
 * `PICTURE_DELETION_STUCK` (no names, the document and how much is left).
 */

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import type { WebCdnPurge } from "./webCdnPurge";

export const PICTURE_DELETIONS = "pictureDeletions";
export const RETRIES_PER_RUN = 20;
export const STUCK_AFTER = 8;
/** Paths per document: some 300 KB, well inside a document's megabyte. */
const PATHS_PER_DOCUMENT = 4000;

export interface DeletionContext {
  listId: string;
  reason: WebCdnPurge["reason"];
}

export interface DeletableFile {
  name: string;
  delete(): Promise<unknown>;
}

/** What retrying needs of a bucket. */
export interface DeletionBucket {
  file(path: string): DeletableFile;
  getFiles(options: { prefix: string }): Promise<[DeletableFile[], ...unknown[]]>;
}

/** Storage's "No such object": the file is gone, which is what was wanted. */
export function isNotFound(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 404 || code === "404";
}

/** The deletions that failed, kept for the retries. Throws when they cannot be kept, so the caller fails as before. */
export async function queuePictureDeletions(what: DeletionContext & { paths?: string[]; prefixes?: string[] }): Promise<void> {
  const paths = [...new Set(what.paths ?? [])];
  const prefixes = [...new Set(what.prefixes ?? [])];
  if (paths.length === 0 && prefixes.length === 0) return;
  const collection = getFirestore().collection(PICTURE_DELETIONS);
  for (let at = 0; at === 0 || at < paths.length; at += PATHS_PER_DOCUMENT) {
    await collection.add({
      at: FieldValue.serverTimestamp(),
      listId: what.listId,
      reason: what.reason,
      paths: paths.slice(at, at + PATHS_PER_DOCUMENT),
      prefixes: at === 0 ? prefixes : [],
      attempts: 0,
    });
  }
  console.warn(`Picture deletions queued for ${what.listId}: ${paths.length} files, ${prefixes.length} folders`);
}

/** Each file deleted; one already gone counts as deleted. The names deleted, and those that failed. */
async function deleteEach(files: readonly DeletableFile[]): Promise<{ deleted: string[]; failed: string[] }> {
  const outcomes = await Promise.all(
    files.map((file) => file.delete().then(() => true, (error: unknown) => isNotFound(error))),
  );
  return {
    deleted: files.filter((_, at) => outcomes[at]).map((file) => file.name),
    failed: files.filter((_, at) => !outcomes[at]).map((file) => file.name),
  };
}

/** Each file deleted, and any that failed kept for the retries. The names deleted now. */
export async function deleteFilesOrQueue(files: readonly DeletableFile[], context: DeletionContext): Promise<string[]> {
  const { deleted, failed } = await deleteEach(files);
  if (failed.length > 0) await queuePictureDeletions({ ...context, paths: failed });
  return deleted;
}

/** Whole folders deleted; one that fails, whatever part of it, is kept for the retries. */
export async function deletePrefixesOrQueue(
  prefixes: readonly string[],
  context: DeletionContext,
  bucket: { deleteFiles(options: { prefix: string; force?: boolean }): Promise<unknown> } = getStorage().bucket(),
): Promise<void> {
  const failed: string[] = [];
  await Promise.all(prefixes.map((prefix) => bucket.deleteFiles({ prefix, force: true }).catch(() => void failed.push(prefix))));
  if (failed.length > 0) await queuePictureDeletions({ ...context, prefixes: failed });
}

export interface RetrySummary {
  /** Documents whose every file is gone now. */
  done: number;
  /** Documents with something still left. */
  left: number;
  deleted: number;
}

/**
 * One pass over the oldest queued deletions. [notePurge] gets the `published/` files each finished or
 * partly finished document deleted, for the site's CDN. Never throws for a file; a document that cannot be
 * read or written is left for the next pass.
 */
export async function retryPictureDeletions(
  notePurge: (purge: WebCdnPurge) => Promise<void>,
  bucket: DeletionBucket = getStorage().bucket(),
  nowMs: number = Date.now(),
): Promise<RetrySummary> {
  const summary: RetrySummary = { done: 0, left: 0, deleted: 0 };
  const queued = await getFirestore().collection(PICTURE_DELETIONS).orderBy("at", "asc").limit(RETRIES_PER_RUN).get();
  for (const doc of queued.docs) {
    const paths = strings(doc.get("paths"));
    const prefixes = strings(doc.get("prefixes"));
    const deleted: string[] = [];
    const failedPaths: string[] = [];
    const failedPrefixes: string[] = [];
    const files = await deleteEach(paths.map((path) => bucket.file(path)));
    deleted.push(...files.deleted);
    failedPaths.push(...files.failed);
    for (const prefix of prefixes) {
      try {
        const [inside] = await bucket.getFiles({ prefix });
        const outcome = await deleteEach(inside);
        deleted.push(...outcome.deleted);
        // A folder with a file left is tried again as a folder: what was deleted is not listed again.
        if (outcome.failed.length > 0) failedPrefixes.push(prefix);
      } catch {
        failedPrefixes.push(prefix);
      }
    }
    summary.deleted += deleted.length;
    const published = deleted.filter((path) => path.startsWith("published/"));
    if (published.length > 0) {
      const reason = readReason(doc.get("reason"));
      await notePurge({ listId: String(doc.get("listId") ?? ""), reason, paths: published }).catch(() => undefined);
    }
    try {
      if (failedPaths.length === 0 && failedPrefixes.length === 0) {
        await doc.ref.delete();
        summary.done += 1;
        continue;
      }
      const attempts = (typeof doc.get("attempts") === "number" ? (doc.get("attempts") as number) : 0) + 1;
      await doc.ref.update({ paths: failedPaths, prefixes: failedPrefixes, attempts, lastTriedAt: nowMs });
      summary.left += 1;
      if (attempts >= STUCK_AFTER) {
        console.error(JSON.stringify({ severity: "ERROR", message: "PICTURE_DELETION_STUCK", id: doc.id, attempts, files: failedPaths.length, folders: failedPrefixes.length }));
      }
    } catch (error) {
      console.warn(`Picture deletion ${doc.id} not updated: ${(error as Error).message}`);
      summary.left += 1;
    }
  }
  return summary;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

function readReason(value: unknown): WebCdnPurge["reason"] {
  return value === "takedown" || value === "withdrawn" || value === "erased" ? value : "erased";
}
