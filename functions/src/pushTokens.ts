/**
 * Push notifications through Firebase Cloud Messaging, Android only (Danylo, 11.12.2026): the devices'
 * tokens, their channels, and the sending.
 *
 * `pushTokens/{sha256(token)}`: `{uid, token, platform: "android", lang, channels: {admin, askedFor,
 * news}, updatedAt, createdAt}`. One token is one device is one account: a token registered by another
 * account moves to it, and the account it was with no longer has it. The app forgets it as its account
 * signs out on the device. A token also goes when the account is erased or swept as an abandoned guest,
 * when FCM says it is no longer valid, and when it was not registered again for [STALE_TOKEN_DAYS]
 * days. An account keeps its [TOKENS_PER_ACCOUNT] newest.
 *
 * Every push has a type, and each type goes only to the devices it is for, and only by the channel the
 * device has on (src/pushAddress.ts). Every message is data only: the app draws it in the device's
 * language. Clients cannot read or write the collection.
 */

import { createHash } from "node:crypto";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { isDemoEmulator } from "./emulator";

export const PUSH_TOKENS = "pushTokens";
/** The app's notification channels: Admin (the owner's), Lists you asked for, From TierYourLife. */
export const PUSH_CHANNELS = ["admin", "askedFor", "news"] as const;
export type PushChannel = (typeof PUSH_CHANNELS)[number];
export type Channels = Record<PushChannel, boolean>;
/** Devices one account keeps at once; the oldest goes past this. */
export const TOKENS_PER_ACCOUNT = 10;
/** A token not registered again for this long is forgotten. */
export const STALE_TOKEN_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Firestore's `in` takes thirty values. */
const IN_LIMIT = 30;
/** FCM's `sendEach` takes five hundred messages. */
const SEND_BATCH = 500;

export interface PushRegistration {
  token: string;
  lang: string;
  channels: Channels;
}

/** The document id of a token: its hash, so no id is ever a token and every token has one id. */
export function tokenId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokenOf(value: unknown): string | null {
  return typeof value === "string" && value.length >= 32 && value.length <= 4096 && /^[A-Za-z0-9_:.\-]+$/.test(value) ? value : null;
}

/** A language as the app sends it: `uk`, `pt-BR`. */
export function langOf(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(value) ? value : null;
}

/** A registration as sent, or what is wrong with it. Android only: any other platform is refused. */
export function readRegistration(body: unknown): PushRegistration | { invalid: "token" | "platform" | "lang" | "channels" } {
  const raw = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const token = tokenOf(raw.token);
  if (token === null) return { invalid: "token" };
  if (raw.platform !== undefined && raw.platform !== "android") return { invalid: "platform" };
  const lang = langOf(raw.lang ?? "en");
  if (lang === null) return { invalid: "lang" };
  const asked = raw.channels;
  if (typeof asked !== "object" || asked === null) return { invalid: "channels" };
  const channels = {} as Channels;
  for (const channel of PUSH_CHANNELS) {
    const on = (asked as Record<string, unknown>)[channel] ?? false;
    if (typeof on !== "boolean") return { invalid: "channels" };
    channels[channel] = on;
  }
  return { token, lang, channels };
}

/** The token as sent to forget it, or null. */
export function readTokenOnly(body: unknown): string | null {
  return tokenOf(typeof body === "object" && body !== null ? (body as Record<string, unknown>).token : undefined);
}

/**
 * Keeps the device for [uid], taken from whichever account had it, and drops the account's oldest past
 * [TOKENS_PER_ACCOUNT].
 */
export async function registerPushToken(uid: string, registration: PushRegistration): Promise<void> {
  const db = getFirestore();
  const ref = db.collection(PUSH_TOKENS).doc(tokenId(registration.token));
  await db.runTransaction(async (transaction) => {
    const stored = await transaction.get(ref);
    const sameAccount = stored.exists && stored.get("uid") === uid;
    transaction.set(ref, {
      uid,
      token: registration.token,
      platform: "android",
      lang: registration.lang,
      channels: registration.channels,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: sameAccount ? stored.get("createdAt") ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
    });
  });
  const own = (await db.collection(PUSH_TOKENS).where("uid", "==", uid).get()).docs;
  if (own.length <= TOKENS_PER_ACCOUNT) return;
  const millis = (doc: FirebaseFirestore.QueryDocumentSnapshot) => (doc.get("updatedAt") as Timestamp | undefined)?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
  const oldest = own.filter((doc) => doc.id !== ref.id).sort((a, b) => millis(a) - millis(b)).slice(0, own.length - TOKENS_PER_ACCOUNT);
  const batch = db.batch();
  oldest.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

/** Forgets the device if [uid] holds it; another account's device, or none, is left as it is. */
export async function forgetPushToken(uid: string, token: string): Promise<boolean> {
  const db = getFirestore();
  const ref = db.collection(PUSH_TOKENS).doc(tokenId(token));
  return await db.runTransaction(async (transaction) => {
    const stored = await transaction.get(ref);
    if (!stored.exists || stored.get("uid") !== uid) return false;
    transaction.delete(ref);
    return true;
  });
}

export interface StoredToken {
  id: string;
  uid: string;
  token: string;
  lang: string;
  channels: Channels;
}

export function storedToken(doc: { id: string; get(field: string): unknown }): StoredToken {
  const channels = (doc.get("channels") ?? {}) as Record<string, unknown>;
  return {
    id: doc.id,
    uid: String(doc.get("uid")),
    token: String(doc.get("token")),
    lang: String(doc.get("lang") ?? "en"),
    channels: Object.fromEntries(PUSH_CHANNELS.map((channel) => [channel, channels[channel] === true])) as Channels,
  };
}

/** Every device of these accounts as it is now, thirty accounts a query. */
export async function devicesOf(uids: readonly string[]): Promise<StoredToken[]> {
  const db = getFirestore();
  const found: StoredToken[] = [];
  for (let at = 0; at < uids.length; at += IN_LIMIT) {
    const docs = (await db.collection(PUSH_TOKENS).where("uid", "in", uids.slice(at, at + IN_LIMIT)).get()).docs;
    found.push(...docs.map(storedToken));
  }
  return found;
}

/** Every Android device with this channel on. */
export async function devicesWith(channel: PushChannel): Promise<StoredToken[]> {
  const docs = (await getFirestore().collection(PUSH_TOKENS).where(`channels.${channel}`, "==", true).get()).docs;
  return docs.map(storedToken);
}

/** The devices of accounts that are gone: an abandoned guest's, swept (src/sweep.ts). */
export async function forgetTokensOf(uids: readonly string[]): Promise<number> {
  const db = getFirestore();
  let removed = 0;
  for (let at = 0; at < uids.length; at += IN_LIMIT) {
    const docs = (await db.collection(PUSH_TOKENS).where("uid", "in", uids.slice(at, at + IN_LIMIT)).get()).docs;
    if (docs.length === 0) continue;
    const batch = db.batch();
    docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += docs.length;
  }
  return removed;
}

/** Devices nobody registered again for [STALE_TOKEN_DAYS] days, for the daily sweep. */
export async function sweepStaleTokens(nowMs: number): Promise<number> {
  const db = getFirestore();
  const before = Timestamp.fromMillis(nowMs - STALE_TOKEN_DAYS * DAY_MS);
  let removed = 0;
  for (;;) {
    const old = await db.collection(PUSH_TOKENS).where("updatedAt", "<", before).limit(400).get();
    if (old.empty) return removed;
    const batch = db.batch();
    old.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += old.size;
    if (old.size < 400) return removed;
  }
}

/** What FCM answered for one message, as firebase-admin's `sendEach` gives it. */
export interface SendOutcome {
  success: boolean;
  error?: { code?: string; message?: string };
}

export interface OutgoingMessage {
  token: string;
  data: Record<string, string>;
}

/** The sending, swapped out in tests and in the emulator. */
export type PushSender = (messages: OutgoingMessage[]) => Promise<SendOutcome[]>;

export type PushFailure = "gone" | "notAllowed" | "other";

/**
 * Why one message failed. A token FCM no longer knows, or one of another Firebase project, is "gone"
 * and is forgotten. FCM refusing the project itself (no `cloudmessaging.messages.create` for the
 * functions' service account) is "notAllowed": nothing is forgotten and the sending stops.
 */
export function failureOf(error: SendOutcome["error"]): PushFailure {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") return "gone";
  if (code === "messaging/invalid-argument" && /registration token/i.test(message)) return "gone";
  if (code === "messaging/mismatched-credential" && /sender ?id/i.test(message)) return "gone";
  if (["messaging/mismatched-credential", "messaging/third-party-auth-error", "messaging/authentication-error", "app/invalid-credential"].includes(code)) return "notAllowed";
  if (/PERMISSION_DENIED|cloudmessaging\.messages\.create/i.test(message)) return "notAllowed";
  return "other";
}

export interface SendResult {
  devices: number;
  sent: number;
  failed: number;
  /** Tokens forgotten as FCM no longer takes them. */
  removed: number;
  /** FCM refused the project: no message went, nothing was forgotten. */
  notAllowed: boolean;
}

/** firebase-admin's sending, high priority and data only; the emulator sends nothing and says all went. */
export async function realPushSender(): Promise<PushSender> {
  if (isDemoEmulator()) return async (messages) => messages.map(() => ({ success: true }));
  const { getMessaging } = await import("firebase-admin/messaging");
  return async (messages) => {
    const answer = await getMessaging().sendEach(messages.map((message) => ({ ...message, android: { priority: "high" as const, ttl: DAY_MS } })));
    return answer.responses.map((one) => ({ success: one.success, error: one.error ? { code: one.error.code, message: one.error.message } : undefined }));
  };
}

/**
 * Sends each device its message, five hundred at a time, and forgets the tokens FCM no longer takes.
 * Stops at the first sign that the project may not send at all, and logs it as an ERROR line
 * `PUSH_NOT_ALLOWED` for the owner to see.
 */
export async function sendEach(messages: readonly (OutgoingMessage & { id: string })[], send: PushSender): Promise<SendResult> {
  const result: SendResult = { devices: messages.length, sent: 0, failed: 0, removed: 0, notAllowed: false };
  const gone: string[] = [];
  for (let at = 0; at < messages.length; at += SEND_BATCH) {
    const part = messages.slice(at, at + SEND_BATCH);
    let outcomes: SendOutcome[];
    try {
      outcomes = await send(part.map(({ token, data }) => ({ token, data })));
    } catch (error) {
      if (failureOf({ code: (error as { code?: string }).code, message: (error as Error).message }) === "notAllowed") {
        result.notAllowed = true;
        break;
      }
      throw error;
    }
    const failures = outcomes.map((one) => (one.success ? null : failureOf(one.error)));
    if (failures.includes("notAllowed") && !outcomes.some((one) => one.success)) {
      result.notAllowed = true;
      break;
    }
    part.forEach((one, index) => {
      const failure = failures[index];
      if (failure === null) result.sent += 1;
      else {
        result.failed += 1;
        if (failure === "gone") gone.push(one.id);
      }
    });
  }
  if (result.notAllowed) {
    console.error(JSON.stringify({ severity: "ERROR", message: "PUSH_NOT_ALLOWED", hint: "the functions' service account needs cloudmessaging.messages.create" }));
  }
  if (gone.length > 0) {
    const db = getFirestore();
    for (let at = 0; at < gone.length; at += 400) {
      const batch = db.batch();
      gone.slice(at, at + 400).forEach((id) => batch.delete(db.collection(PUSH_TOKENS).doc(id)));
      await batch.commit();
    }
    result.removed = gone.length;
  }
  return result;
}
