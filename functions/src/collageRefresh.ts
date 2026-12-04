import { createHash } from "node:crypto";
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import type { File } from "@google-cloud/storage";
import { collageArtOf, collageVersionForWrite, isByteDigest, webPicture, type CollageData } from "./collageArt";
import { queuePictureWarm } from "./pictureWarm";
import { bucketPathOf } from "./publicMedia";
import { EDGE_META } from "./safety";
import { RETIRED_AT, SOURCE_GENERATION } from "./publishedPictures";
import { copyNameOf } from "./pictureAttribution";

/** An ordinary re-fetch with identical bytes keeps even a pre-versioning file's URL. */
export function refreshedDigest(previousMd5: string, previousTag: unknown, bytes: Buffer): string | undefined {
  if (createHash("md5").update(bytes).digest("base64") === previousMd5) {
    return isByteDigest(previousTag) ? previousTag : undefined;
  }
  return createHash("sha256").update(bytes).digest("hex");
}

/** Save only over the generation inspected. A crash after this write leaves the tag available to the next scan. */
export async function saveRefreshedCopy(file: File, bytes: Buffer, type: string, metadata: Record<string, string>) {
  const generation = file.metadata.generation;
  if (!generation) return null;
  try {
    const previousMd5 = file.metadata.md5Hash ||
      createHash("md5").update((await file.bucket.file(file.name, { generation }).download())[0]).digest("base64");
    const tag = refreshedDigest(String(previousMd5), file.metadata.metadata?.collageBytes, bytes);
    const custom = { ...metadata };
    for (const key of [EDGE_META, RETIRED_AT, SOURCE_GENERATION]) {
      const value = file.metadata.metadata?.[key];
      if (typeof value === "string") custom[key] = value;
    }
    if (tag) custom.collageBytes = tag;
    await file.save(bytes, {
      contentType: type, resumable: false, metadata: { metadata: custom },
      preconditionOpts: { ifGenerationMatch: generation, ifMetagenerationMatch: file.metadata.metageneration },
    });
    return { tag };
  } catch (error) {
    if ([404, 412].includes(Number((error as { code?: unknown }).code))) return null;
    throw error;
  }
}

function visibleFiles(data: CollageData): Map<string, string> {
  const urls = Array.isArray(data.previewImages) ? data.previewImages.filter((url): url is string => webPicture(url) !== null) : [];
  const files = new Map<string, string>();
  if (webPicture(data.coverImageUrl) !== null || urls.length < 2) return files;
  for (const url of urls) {
    const path = bucketPathOf(url);
    if (path?.startsWith("published/")) files.set(url, path);
  }
  return files;
}

/** Only a changed visible file needs a Firestore write. Drop obsolete entries when making that write. */
export function changedCollageBytes(data: CollageData, tags: ReadonlyMap<string, string>): Record<string, string> | null {
  const stored = (data.collageBytes ?? {}) as Record<string, unknown>;
  const visible: Record<string, string> = {};
  let changed = false;
  for (const [url, path] of visibleFiles(data)) {
    const tag = tags.get(path) ?? stored[url];
    if (!isByteDigest(tag)) continue;
    visible[url] = tag;
    if (tag !== stored[url]) changed = true;
  }
  return changed ? visible : null;
}

async function latestTags(paths: Iterable<string>): Promise<Map<string, string>> {
  const tags = new Map<string, string>();
  await Promise.all([...new Set(paths)].map(async (path) => {
    try {
      const [meta] = await getStorage().bucket().file(path).getMetadata();
      const tag = meta.metadata?.collageBytes;
      if (isByteDigest(tag)) tags.set(path, tag);
    } catch (error) {
      if ((error as { code?: number }).code !== 404) throw error;
    }
  }));
  return tags;
}

/** Existing visible copies keep their tags. Only a newly selected, previously stored catalogue copy needs a metadata read. */
export async function selectedByteFields(
  previous: CollageData | undefined | null, next: CollageData, justCreated: readonly string[] = [],
  read: (paths: Iterable<string>) => Promise<Map<string, string>> = latestTags,
): Promise<{ collageBytes?: Record<string, string> }> {
  const before = visibleFiles(previous ?? {});
  const selected = visibleFiles(next);
  const known = (previous?.collageBytes ?? {}) as Record<string, string>;
  const added = [...selected].filter(([url, path]) => !before.has(url) && copyNameOf(url) !== null && !justCreated.includes(path));
  const tags = added.length ? await read(added.map(([, path]) => path)) : new Map<string, string>();
  const kept: Record<string, string> = {};
  for (const [url, path] of selected) {
    const tag = before.has(url) ? known[url] : tags.get(path);
    if (isByteDigest(tag)) kept[url] = tag;
  }
  if (Object.keys(known).length === Object.keys(kept).length && Object.keys(kept).every((url) => known[url] === kept[url])) return {};
  return { collageBytes: kept };
}

/** Reconcile the durable file markers, also recovering a previous run interrupted after the Storage write. */
export async function syncRefreshedCollages(
  docs: readonly QueryDocumentSnapshot[], tags: ReadonlyMap<string, string>, untilMs: number,
): Promise<number> {
  if (tags.size === 0) return 0;
  let changed = 0;
  for (const doc of docs) {
    if (Date.now() > untilMs) break;
    if (doc.ref.parent.id !== "publishedLists" || !changedCollageBytes(doc.data(), tags)) continue;
    const result = await getFirestore().runTransaction(async (transaction) => {
      const data = (await transaction.get(doc.ref)).data();
      if (!data || !changedCollageBytes(data, tags)) return null;
      // Concurrent refreshes can finish in a different order. Read the current object tags before committing.
      const paths = [...visibleFiles(data).values()].filter((path) => tags.has(path));
      const collageBytes = changedCollageBytes(data, await latestTags(paths));
      if (!collageBytes) return null;
      const fields = { collageBytes, collageVersion: collageVersionForWrite(data) };
      transaction.update(doc.ref, fields);
      return { url: collageArtOf(doc.id, { ...data, ...fields }).collageUrl, warm: !data.underReview && !data.awaitingApproval };
    }).catch((error: unknown) => {
      console.warn("Collage refresh deferred", (error as { code?: unknown } | null)?.code ?? "unavailable");
      return null;
    });
    if (result === null) continue;
    changed++;
    if (result.warm && result.url) {
      const version = new URL(result.url).searchParams.get("v");
      await queuePictureWarm({ listId: doc.id, revision: `art-${version}`, cards: [], previews: [] });
    }
  }
  return changed;
}
