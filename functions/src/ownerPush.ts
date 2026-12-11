/**
 * The owner's own pushes from the admin (Danylo, 11.12.2026): to themselves ("Me"), to one person, or
 * to everybody on Android. The owner alone sends; the routes refuse everybody else
 * (src/community.ts). Nothing reaches everybody without a preview that counts the devices and the
 * owner's `confirm: true`; one person needs `confirm: true` too; "Me" needs neither.
 *
 * Types (src/pushAddress.ts): "Me" and one person are `personal`, to that account's devices alone;
 * everybody is `news`. Only a push to "Me" may open the admin. Each sending is kept in `pushSends`
 * (the history shows the last [HISTORY]) and logged in `auditLog` as `push.send`: who sent it, to
 * whom, its type and how many it reached.
 *
 * Limits: a title up to [TITLE_MAX] characters, a text up to [BODY_MAX]; everybody at most once in
 * [EVERYONE_GAP_MS]; one person at most [PERSON_PER_DAY] a UTC day; "Me" at most [ME_PER_DAY].
 */

import { randomUUID } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { auditEntry } from "./audit";
import { dayKey } from "./quota";
import { devicesFor, type PushAudience, type PushType } from "./pushAddress";
import { langOf, sendEach, type PushSender, type StoredToken } from "./pushTokens";
import { PUSH_STATE } from "./adminSummary";

export const PUSH_SENDS = "pushSends";
export const PUSH_PREVIEWS = "pushPreviews";
export const OWNER_PUSH_STATE = `${PUSH_STATE}/ownerPush`;
export const TITLE_MAX = 40;
export const BODY_MAX = 120;
export const PREVIEW_TTL_MS = 10 * 60_000;
export const EVERYONE_GAP_MS = 24 * 60 * 60_000;
export const PERSON_PER_DAY = 5;
export const ME_PER_DAY = 30;
/** Sent within the request; a larger audience waits for a background sender. */
export const MAX_DEVICES_PER_SEND = 4000;
export const HISTORY = 20;

export const RECIPIENTS = ["me", "person", "everyone"] as const;
export type Recipient = (typeof RECIPIENTS)[number];
export const OPENS = ["home", "community", "list", "admin"] as const;
export type Opens = (typeof OPENS)[number];

const LIST_ID = /^[A-Za-z0-9]{20}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;

export const isRecipient = (value: unknown): value is Recipient => typeof value === "string" && (RECIPIENTS as readonly string[]).includes(value);
export const isPushUid = (value: unknown): value is string => typeof value === "string" && UID.test(value);

/** Text as people type it: no control characters but line breaks, no surrounding spaces; null if empty or too long. */
export function cleanText(value: unknown, max: number, lines: boolean): string | null {
  if (typeof value !== "string") return null;
  let text = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "");
  if (!lines) text = text.replace(/\n/g, " ");
  text = text.trim();
  return text.length > 0 && [...text].length <= max ? text : null;
}

export interface OwnerPush {
  to: Recipient;
  /** The person, for `to: "person"`. */
  uid: string | null;
  /** One language for `to: "everyone"`; null for all. */
  lang: string | null;
  title: string;
  body: string;
  opens: Opens;
  listId: string | null;
  previewId: string | null;
}

export type OwnerPushInvalid = "to" | "uid" | "lang" | "title" | "body" | "opens" | "listId" | "previewId" | "confirm";

export function readOwnerPush(raw: unknown): OwnerPush | { invalid: OwnerPushInvalid } {
  const body = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  if (!isRecipient(body.to)) return { invalid: "to" };
  const to = body.to;
  const uid = to === "person" ? (isPushUid(body.uid) ? body.uid : null) : null;
  if (to === "person" && uid === null) return { invalid: "uid" };
  // A language chooses among everybody; to one person or to "Me" it is not asked and is ignored.
  let lang: string | null = null;
  if (to === "everyone" && body.lang !== undefined && body.lang !== null && body.lang !== "") {
    lang = langOf(body.lang);
    if (lang === null) return { invalid: "lang" };
  }
  const title = cleanText(body.title, TITLE_MAX, false);
  if (title === null) return { invalid: "title" };
  const text = cleanText(body.body, BODY_MAX, true);
  if (text === null) return { invalid: "body" };
  const opens = body.opens ?? "home";
  if (typeof opens !== "string" || !(OPENS as readonly string[]).includes(opens) || (opens === "admin" && to !== "me")) return { invalid: "opens" };
  const listId = opens === "list" ? (typeof body.listId === "string" && LIST_ID.test(body.listId) ? body.listId : null) : null;
  if (opens === "list" && listId === null) return { invalid: "listId" };
  const previewId = typeof body.previewId === "string" && /^[0-9a-f-]{36}$/.test(body.previewId) ? body.previewId : null;
  if (to === "everyone" && previewId === null) return { invalid: "previewId" };
  if (to !== "me" && body.confirm !== true) return { invalid: "confirm" };
  return { to, uid, lang, title, body: text, opens: opens as Opens, listId, previewId };
}

/** The type and the audience of an owner's push; "Me" is the calling owner's own account. */
export function audienceOf(ownerUid: string, asked: Pick<OwnerPush, "to" | "uid" | "lang">): { type: PushType; audience: PushAudience } {
  if (asked.to === "everyone") return { type: "news", audience: { type: "news", lang: asked.lang } };
  return { type: "personal", audience: { type: "personal", uid: asked.to === "me" ? ownerUid : asked.uid ?? "" } };
}

export interface OwnerPushState {
  lastEveryoneAtMs: number;
  day: string;
  meToday: number;
  /** Pushes to each person on `day`, by uid. */
  personToday: Record<string, number>;
}

export function readOwnerPushState(data: Record<string, unknown> | undefined, nowMs: number): OwnerPushState {
  const today = dayKey(nowMs);
  const sameDay = data?.day === today;
  const persons = (sameDay ? data?.personToday ?? {} : {}) as Record<string, unknown>;
  return {
    lastEveryoneAtMs: typeof data?.lastEveryoneAtMs === "number" ? data.lastEveryoneAtMs : 0,
    day: today,
    meToday: sameDay && typeof data?.meToday === "number" ? data.meToday : 0,
    personToday: Object.fromEntries(Object.entries(persons).filter(([, count]) => typeof count === "number")) as Record<string, number>,
  };
}

/** The earliest the next push to [asked] may go, [nowMs] or later. */
export function nextAllowedAtMs(state: OwnerPushState, asked: Pick<OwnerPush, "to" | "uid">, nowMs: number): number {
  const tomorrow = Date.parse(`${state.day}T00:00:00Z`) + 24 * 60 * 60_000;
  if (asked.to === "everyone") return Math.max(nowMs, state.lastEveryoneAtMs + EVERYONE_GAP_MS);
  if (asked.to === "me") return state.meToday >= ME_PER_DAY ? tomorrow : nowMs;
  return (state.personToday[asked.uid ?? ""] ?? 0) >= PERSON_PER_DAY ? tomorrow : nowMs;
}

export function afterPush(state: OwnerPushState, asked: Pick<OwnerPush, "to" | "uid">, nowMs: number): OwnerPushState {
  if (asked.to === "everyone") return { ...state, lastEveryoneAtMs: nowMs };
  if (asked.to === "me") return { ...state, meToday: state.meToday + 1 };
  const uid = asked.uid ?? "";
  return { ...state, personToday: { ...state.personToday, [uid]: (state.personToday[uid] ?? 0) + 1 } };
}

export interface OwnerPushPreview {
  to: Recipient;
  uid?: string;
  lang: string | null;
  devices: number;
  nextAllowedAtMs: number;
  /** For `to: "everyone"`: sent back with the push, good for [PREVIEW_TTL_MS]. */
  previewId?: string;
  expiresAtMs?: number;
  limits: { titleMax: number; bodyMax: number; maxDevices: number };
}

export async function previewOwnerPush(ownerUid: string, asked: Pick<OwnerPush, "to" | "uid" | "lang">, nowMs: number): Promise<OwnerPushPreview> {
  const db = getFirestore();
  const [devices, stored] = await Promise.all([devicesFor(audienceOf(ownerUid, asked).audience), db.doc(OWNER_PUSH_STATE).get()]);
  const preview: OwnerPushPreview = {
    to: asked.to,
    ...(asked.to === "person" ? { uid: asked.uid ?? "" } : {}),
    lang: asked.lang,
    devices: devices.length,
    nextAllowedAtMs: nextAllowedAtMs(readOwnerPushState(stored.data(), nowMs), asked, nowMs),
    limits: { titleMax: TITLE_MAX, bodyMax: BODY_MAX, maxDevices: MAX_DEVICES_PER_SEND },
  };
  if (asked.to === "everyone") {
    const previewId = randomUUID();
    await db.collection(PUSH_PREVIEWS).doc(previewId).set({ by: ownerUid, lang: asked.lang, devices: devices.length, atMs: nowMs, used: false });
    Object.assign(preview, { previewId, expiresAtMs: nowMs + PREVIEW_TTL_MS });
  }
  return preview;
}

/** The push's data, every value a string. */
export function ownerPushData(type: PushType, id: string, asked: OwnerPush): Record<string, string> {
  return { type, id, title: asked.title, body: asked.body, opens: asked.opens, ...(asked.listId === null ? {} : { listId: asked.listId }) };
}

export type Answer = { status: number; body: Record<string, unknown> };

export interface OwnerPushTools {
  send: PushSender;
  /** Whether a list may be opened from a push: published and in the feed. */
  listShown(listId: string): Promise<boolean>;
  devices?: (audience: PushAudience) => Promise<StoredToken[]>;
}

/**
 * The sending. The preview is taken and the limits checked in one transaction; FCM refusing the
 * project gives both back, so the owner may send again once it is allowed.
 */
export async function sendOwnerPush(ownerUid: string, asked: OwnerPush, nowMs: number, tools: OwnerPushTools): Promise<Answer> {
  const db = getFirestore();
  if (asked.listId !== null && !(await tools.listShown(asked.listId))) {
    return { status: 400, body: { error: "Open a list everybody can see", code: "INVALID", detail: "listId" } };
  }
  const { type, audience } = audienceOf(ownerUid, asked);
  const devices = await (tools.devices ?? devicesFor)(audience);
  if (devices.length === 0) return { status: 409, body: { error: "No phones with notifications on", code: "NO_DEVICES" } };
  if (devices.length > MAX_DEVICES_PER_SEND) {
    return { status: 413, body: { error: `At most ${MAX_DEVICES_PER_SEND} devices at once for now`, code: "AUDIENCE_TOO_LARGE", devices: devices.length } };
  }
  const previewRef = asked.previewId === null ? null : db.collection(PUSH_PREVIEWS).doc(asked.previewId);
  const stateRef = db.doc(OWNER_PUSH_STATE);
  const taken = await db.runTransaction(async (transaction) => {
    const [preview, stored] = await Promise.all([previewRef === null ? Promise.resolve(null) : transaction.get(previewRef), transaction.get(stateRef)]);
    if (preview !== null) {
      if (!preview.exists || preview.get("by") !== ownerUid || (preview.get("lang") ?? null) !== asked.lang) return { refused: "PREVIEW_MISSING" as const };
      if (preview.get("used") === true) return { refused: "PREVIEW_USED" as const };
      if (nowMs - Number(preview.get("atMs")) > PREVIEW_TTL_MS) return { refused: "PREVIEW_EXPIRED" as const };
    }
    const state = readOwnerPushState(stored.data(), nowMs);
    const allowedAt = nextAllowedAtMs(state, asked, nowMs);
    if (allowedAt > nowMs) return { refused: "TOO_SOON" as const, retryAtMs: allowedAt };
    if (previewRef !== null) transaction.update(previewRef, { used: true });
    transaction.set(stateRef, afterPush(state, asked, nowMs));
    return { before: stored.data() ?? null };
  });
  if ("refused" in taken) {
    if (taken.refused === "TOO_SOON") return { status: 429, body: { error: "Too soon after the last push", code: "TOO_SOON", retryAtMs: taken.retryAtMs } };
    return { status: 409, body: { error: "Count the phones again first", code: taken.refused } };
  }
  const id = randomUUID();
  const data = ownerPushData(type, id, asked);
  const result = await sendEach(devices.map((device) => ({ id: device.id, token: device.token, data })), tools.send);
  if (result.notAllowed) {
    await db.runTransaction(async (transaction) => {
      if (previewRef !== null) transaction.update(previewRef, { used: false });
      if (taken.before === null) transaction.delete(stateRef);
      else transaction.set(stateRef, taken.before);
    });
    return { status: 503, body: { error: "The project may not send pushes yet", code: "PUSH_NOT_ALLOWED" } };
  }
  await recordSend(ownerUid, id, nowMs, {
    type,
    to: asked.to,
    ...(asked.to === "person" ? { toUid: asked.uid } : {}),
    lang: asked.lang,
    title: asked.title,
    body: asked.body,
    opens: asked.opens,
    listId: asked.listId,
    devices: result.devices,
    sent: result.sent,
    failed: result.failed,
    removed: result.removed,
  });
  return { status: 200, body: { id, type, to: asked.to, devices: result.devices, sent: result.sent, failed: result.failed, removed: result.removed } };
}

/** Keeps a sending for the history and logs it: who sent it, to whom, its type and how many it reached. */
export async function recordSend(ownerUid: string, id: string, nowMs: number, record: Record<string, unknown>): Promise<void> {
  const db = getFirestore();
  const logged = Object.fromEntries(["type", "to", "toUid", "lang", "listId", "people", "devices", "sent", "failed"].filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));
  const batch = db.batch();
  batch.set(db.collection(PUSH_SENDS).doc(id), { ...record, by: ownerUid, atMs: nowMs, at: FieldValue.serverTimestamp() });
  batch.set(db.collection("auditLog").doc(), { ...auditEntry(ownerUid, "owner", "push.send", `${PUSH_SENDS}/${id}`, null, logged), at: FieldValue.serverTimestamp() });
  await batch.commit();
}

/** The last [HISTORY] sendings, newest first, a person by the name Auth has for them now. */
export async function readPushHistory(nameOf: (uid: string) => Promise<string | null>): Promise<Record<string, unknown>[]> {
  const docs = (await getFirestore().collection(PUSH_SENDS).orderBy("atMs", "desc").limit(HISTORY).get()).docs;
  return await Promise.all(
    docs.map(async (doc) => {
      const data = doc.data();
      const toUid = typeof data.toUid === "string" ? data.toUid : null;
      return {
        id: doc.id,
        atMs: data.atMs,
        type: data.type,
        to: data.to,
        ...(toUid === null ? {} : { toUid, toName: await nameOf(toUid) }),
        ...(typeof data.lang === "string" ? { lang: data.lang } : {}),
        title: data.title ?? null,
        ...(typeof data.people === "number" ? { people: data.people } : {}),
        devices: data.devices ?? 0,
        sent: data.sent ?? 0,
      };
    }),
  );
}

/** Counts of phones nobody sent with, past their minutes, for the daily sweep. */
export async function sweepPushPreviews(nowMs: number): Promise<number> {
  const db = getFirestore();
  const old = await db.collection(PUSH_PREVIEWS).where("atMs", "<", nowMs - PREVIEW_TTL_MS).limit(400).get();
  if (old.empty) return 0;
  const batch = db.batch();
  old.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
  return old.size;
}
