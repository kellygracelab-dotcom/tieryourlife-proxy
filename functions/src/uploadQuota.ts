/**
 * How many pictures this account may still upload today (since 19.11.2026). `checkUpload` removes every
 * upload past the day's limit after it lands, without telling anybody, and the card loses its picture; a
 * client asks here first, once for a whole selection, so a guest can be asked to sign in instead.
 */
import { createHash } from "node:crypto";
import type { Response } from "express";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { Identity } from "./auth";
import { GUEST_UPLOADS_PER_DAY, UPLOADS_PER_DAY } from "./pictureBytes";
import { nextDayMs } from "./dailyCount";
import { dayKey } from "./quota";

/** Where `checkUpload` counts a day's uploads of one account. */
export function uploadUsagePath(uid: string, nowMs: number): string {
  return `pictureUploads/${dayKey(nowMs)}/uploads/${uid}`;
}

/**
 * The upload's place among its account's uploads of the day, 1 for the first (Codex audit PX14, B11,
 * 03.12.2026). Given and counted in one transaction, so two uploads racing for the last place get the last
 * place and the one after, not both the one after; and the same file landing again (a trigger delivered
 * twice) keeps the place it had and is counted once. A place within the account's limit is remembered by a
 * short hash of the file's name and generation; one past it only counts, so the day's document stays small.
 */
export async function countUpload(uid: string, name: string, generation: string | number, nowMs: number): Promise<number> {
  const db = getFirestore();
  const ref = db.doc(uploadUsagePath(uid, nowMs));
  const key = createHash("sha256").update(`${name}#${generation}`).digest("base64url").slice(0, 16);
  return db.runTransaction(async (transaction) => {
    const stored = await transaction.get(ref);
    const count = uploadQuota(stored.get("count"), false, nowMs).used;
    const places = (stored.get("places") ?? {}) as Record<string, unknown>;
    const known = places[key];
    if (typeof known === "number") return known;
    const place = count + 1;
    transaction.set(ref, place <= UPLOADS_PER_DAY ? { count: place, places: { ...places, [key]: place } } : { count: place }, { merge: true });
    return place;
  });
}

/**
 * Whether the uploader is a guest (an anonymous account, or none any more), for an upload past a guest's day
 * (Codex audit PX14, B09, 03.12.2026). Auth is asked up to [tries] times; when it still does not answer, null:
 * the upload is kept, as a person signed in would expect, rather than deleted as a guest's.
 */
export async function uploaderIsGuest(uid: string, tries = 3, pauseMs = 400): Promise<boolean | null> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // A signed-in person has a provider, an anonymous account none.
      return (await getAuth().getUser(uid)).providerData.length === 0;
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (code === "auth/user-not-found") return true;
      if (attempt >= tries) {
        console.warn("Upload check: Auth did not say whether the uploader is a guest; the upload is kept", String(code ?? error));
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, pauseMs * attempt));
    }
  }
}

/** A guest is offered to sign in this many uploads before the limit. */
export const GUEST_WARNING_BEFORE = 20;

export interface UploadQuota {
  used: number;
  left: number;
  limit: number;
  guest: boolean;
  /** A guest at `warnAt` or more is offered to sign in, softly; null for an account. */
  warnAt: number | null;
  resetsAt: number;
}

export function uploadQuota(count: unknown, guest: boolean, nowMs: number): UploadQuota {
  const used = typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  const limit = guest ? GUEST_UPLOADS_PER_DAY : UPLOADS_PER_DAY;
  return { used, left: Math.max(0, limit - used), limit, guest, warnAt: guest ? limit - GUEST_WARNING_BEFORE : null, resetsAt: nextDayMs(nowMs) };
}

/** The `count` a client is about to upload, 1-100; null when none was sent. */
function countOf(raw: unknown): number | null | "bad" {
  if (raw === undefined) return null;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^\d{1,3}$/.test(value)) return "bad";
  const count = Number(value);
  return count >= 1 && count <= 100 ? count : "bad";
}

/**
 * `GET /lists/pictures/uploads[?count=n]`: `200 {uploads}`; with `count`, `429` when that many no longer
 * fit: `SIGN_IN_FOR_MORE_UPLOADS` for a guest, `UPLOAD_DAILY_LIMIT` for an account, with `retryAt`.
 */
export async function routeUploadQuota(query: Record<string, unknown>, response: Response, identity: Identity): Promise<void> {
  const count = countOf(query.count);
  response.setHeader("Cache-Control", "no-store");
  if (count === "bad") {
    response.status(400).json({ error: "Ask for 1 to 100 pictures", code: "INVALID" });
    return;
  }
  const now = Date.now();
  const stored = (await getFirestore().doc(uploadUsagePath(identity.uid, now)).get()).get("count");
  const uploads = uploadQuota(stored, identity.isAnonymous === true, now);
  if (count !== null && count > uploads.left) {
    response.setHeader("Retry-After", String(Math.max(1, Math.ceil((uploads.resetsAt - now) / 1000))));
    response.status(429).json(
      uploads.guest
        ? { error: "Sign in to add more pictures", code: "SIGN_IN_FOR_MORE_UPLOADS", retryAt: uploads.resetsAt, uploads }
        : { error: "No more pictures today; try again tomorrow", code: "UPLOAD_DAILY_LIMIT", retryAt: uploads.resetsAt, uploads },
    );
    return;
  }
  response.status(200).json({ uploads });
}
