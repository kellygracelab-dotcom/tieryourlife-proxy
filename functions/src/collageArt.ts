import { createHash } from "node:crypto";
import { readFocus, type CoverFocus } from "./coverFocus";

/** Where the website draws a list's collage as one picture (Web's `/img/collage`, 23.11.2026). */
const COLLAGE_BASE = "https://tieryourlife.com/img/collage/";

/** Old lists keep the word "null" as their cover; only a web address goes out as a picture. */
export function webPicture(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://") ? value : null;
}

/**
 * Each collage picture's focus, beside [previews] one for one: the
 * `pictureFocus` of the first card showing that picture, or null for none
 * (second round of cover focus, 15.11.2026). Left out when no picture has
 * one, so a feed card reads as it did.
 */
export function previewFocusOf(previews: readonly string[], items: readonly unknown[] | undefined): { previewFocus?: (CoverFocus | null)[] } {
  const focusOf = new Map<string, CoverFocus>();
  for (const raw of items ?? []) {
    const card = raw as { imageUrl?: unknown; pictureFocus?: unknown } | null;
    if (!card || typeof card.imageUrl !== "string" || !card.pictureFocus || focusOf.has(card.imageUrl)) continue;
    const focus = readFocus(card.pictureFocus);
    if (focus !== null && focus !== "invalid") focusOf.set(card.imageUrl, focus);
  }
  const previewFocus = previews.map((url) => focusOf.get(url) ?? null);
  return previewFocus.some((one) => one !== null) ? { previewFocus } : {};
}

export interface CollageData {
  coverImageUrl?: unknown;
  previewImages?: unknown;
  items?: unknown;
  updatedAt?: unknown;
  collageVersion?: unknown;
  collageBytes?: unknown;
}

export function isByteDigest(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

function artOf(data: CollageData) {
  const coverImageUrl = webPicture(data.coverImageUrl);
  const previewImages: string[] = (Array.isArray(data.previewImages) ? data.previewImages : [])
    .filter((url): url is string => webPicture(url) !== null);
  const focus = previewFocusOf(previewImages, Array.isArray(data.items) ? data.items : undefined);
  return { coverImageUrl, previewImages, ...focus };
}

function drawingOf(art: ReturnType<typeof artOf>, versions: unknown): string | null {
  if (art.coverImageUrl !== null || art.previewImages.length < 2) return null;
  const bytes = versions as Record<string, unknown> | null;
  const pictures = art.previewImages.map((url, index) => {
    const digest = bytes?.[url];
    return { url, focus: art.previewFocus?.[index] ?? null, ...(isByteDigest(digest) ? { bytes: digest } : {}) };
  });
  return createHash("sha256").update(JSON.stringify({ look: 1, pictures })).digest("hex").slice(0, 32);
}

type LegacyVersion = { digest: string; timestamp: number };

function legacyVersion(value: unknown): LegacyVersion | null {
  const version = value as Partial<LegacyVersion> | null;
  return typeof version?.digest === "string" && /^[0-9a-f]{32}$/.test(version.digest) &&
    typeof version.timestamp === "number" && Number.isSafeInteger(version.timestamp) && version.timestamp >= 0
    ? { digest: version.digest, timestamp: version.timestamp } : null;
}

function updatedMillis(data: CollageData): number {
  const time = data.updatedAt as { toMillis?: () => number } | null;
  return typeof time?.toMillis === "function" ? time.toMillis() : 0;
}

/** Preserve an old published URL on its first write while its drawing is still the same. */
export function collageVersionForWrite(previous?: CollageData | null): 1 | LegacyVersion {
  if (!previous || previous.collageVersion === 1) return 1;
  const legacy = legacyVersion(previous.collageVersion);
  if (legacy !== null) return legacy;
  const digest = drawingOf(artOf(previous), previous.collageBytes);
  return digest === null ? 1 : { digest, timestamp: updatedMillis(previous) };
}

/** Feed, detail and warm-up use the exact public address the compatible Web first screen uses. */
export function collageArtOf(id: string, data: CollageData) {
  const art = artOf(data);
  const digest = drawingOf(art, data.collageBytes);
  if (digest === null) return { ...art, collageUrl: undefined };
  const legacy = legacyVersion(data.collageVersion);
  let version: string | number = digest;
  if (legacy?.digest === digest) version = legacy.timestamp;
  else if (data.collageVersion !== 1 && legacy === null) version = updatedMillis(data);
  return { ...art, collageUrl: `${COLLAGE_BASE}${encodeURIComponent(id)}.webp?v=${version}` };
}
