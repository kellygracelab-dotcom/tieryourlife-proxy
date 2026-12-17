/**
 * A short check of a section's or topic's picture for the admin's Pictures tab (Danylo, 17.12.2026; the
 * Designer's brief `_coordination/designer-feed-admin-2026-12-17/BRIEF.md`, «Pictures»): «ok», or
 * «dim, check» when it is dark or narrower than NARROW_BELOW pixels (the threshold of the Designer's audit,
 * findings 60–66). A stored picture never changes under its address, so each is checked once, the first
 * time staff look at it, and the answer kept in `pictureLooks/{sha1(path)}` (not `pictureChecks`, the daily picture refresh's).
 */

import { createHash } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import type sharpModule from "sharp";
import { readStoredPicture, storedPathOf } from "./sectionPictures";

export const PICTURE_LOOKS = "pictureLooks";
/** Narrower than this is «check». */
export const NARROW_BELOW = 1200;
/** Darker than this mean luminance (0 black to 1 white) is «check». */
export const DIM_BELOW = 0.25;
/** At most this many addresses in one request. */
export const CHECKS_MAX = 60;

export interface PictureCheck {
  width: number;
  height: number;
  /** Mean relative luminance, 0 to 1, rounded to 3 places. */
  luminance: number;
  dim: boolean;
  narrow: boolean;
  ok: boolean;
}

/** The verdict from a picture's size and mean channel values (0–255). */
export function judgePicture(width: number, height: number, means: readonly number[]): PictureCheck {
  const [r = 0, g = r, b = r] = means;
  const luminance = Math.round(((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * 1000) / 1000;
  const dim = luminance < DIM_BELOW;
  const narrow = width < NARROW_BELOW;
  return { width, height, luminance, dim, narrow, ok: !dim && !narrow };
}

let loaded: Promise<typeof sharpModule> | null = null;
function sharp(): Promise<typeof sharpModule> {
  loaded ??= import("sharp").then((one) => ((one as unknown as { default?: typeof sharpModule }).default ?? (one as unknown as typeof sharpModule)));
  return loaded;
}

/** The check of [bytes], or null when sharp cannot read them. */
export async function checkBytes(bytes: Buffer): Promise<PictureCheck | null> {
  try {
    const make = await sharp();
    const image = make(bytes).rotate();
    const meta = await make(bytes).metadata();
    const turned = (meta.orientation ?? 1) >= 5;
    const width = (turned ? meta.height : meta.width) ?? 0;
    const height = (turned ? meta.width : meta.height) ?? 0;
    if (width === 0 || height === 0) return null;
    const stats = await image.stats();
    return judgePicture(width, height, stats.channels.slice(0, 3).map((channel) => channel.mean));
  } catch {
    return null;
  }
}

/** The addresses asked, `{urls: string[]}` with 1 to CHECKS_MAX of them, or what is wrong. */
export function readCheckBody(body: unknown): string[] | { invalid: "urls" } {
  const urls = (body as { urls?: unknown } | null)?.urls;
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > CHECKS_MAX) return { invalid: "urls" };
  if (!urls.every((url) => typeof url === "string" && url.length > 0 && url.length <= 2048)) return { invalid: "urls" };
  return urls as string[];
}

/** Whether [path] is a section's or a topic's picture: the only ones checked. */
export function checkablePath(path: string | null): path is string {
  return path !== null && /^(sections|topics)\/[^/]+\/[^/]+$/.test(path);
}

export type CheckAnswer = { url: string; check: PictureCheck } | { url: string; check: null; why: "not_ours" | "unreadable" };

/** Each address's check, kept or made now (four at a time), in the order asked. */
export async function checkPictures(urls: readonly string[]): Promise<CheckAnswer[]> {
  const db = getFirestore();
  const paths = urls.map((url) => storedPathOf(url));
  const refs = paths.map((path) => (checkablePath(path) ? db.collection(PICTURE_LOOKS).doc(createHash("sha1").update(path).digest("hex")) : null));
  const kept = await Promise.all(refs.map((ref) => (ref === null ? Promise.resolve(null) : ref.get())));
  const answers: CheckAnswer[] = new Array(urls.length);
  const todo: number[] = [];
  urls.forEach((url, index) => {
    if (refs[index] === null) answers[index] = { url, check: null, why: "not_ours" };
    else if (kept[index]?.exists) answers[index] = { url, check: kept[index]!.get("check") as PictureCheck };
    else todo.push(index);
  });
  for (let from = 0; from < todo.length; from += 4) {
    await Promise.all(
      todo.slice(from, from + 4).map(async (index) => {
        const bytes = await readStoredPicture(paths[index]!);
        const check = bytes === null ? null : await checkBytes(bytes);
        if (check === null) {
          answers[index] = { url: urls[index]!, check: null, why: "unreadable" };
          return;
        }
        await refs[index]!.set({ path: paths[index], check, checkedAtMs: Date.now() });
        answers[index] = { url: urls[index]!, check };
      }),
    );
  }
  return answers;
}
