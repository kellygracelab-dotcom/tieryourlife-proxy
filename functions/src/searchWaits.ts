/**
 * "Notify me when it's made" (Danylo, 11.12.2026): a person whose search found nothing may ask to be
 * told when the house makes that list. Only on their own word: who searched for what is otherwise
 * never kept, the empty searches themselves being counted without anybody (`searchMisses`).
 *
 * `searchWaits/{sha256(uid, q)}`: `{uid, q, lang, state: "waiting" | "notified", createdAtMs,
 * expiresAtMs, listId?, listTitle?, notifiedAtMs?}`, `q` the search as `searchMisses` folds it. A wait
 * lives [WAIT_DAYS] days. The owner sees only how many wait for each search, picks a list and tells
 * them (`search-ready`, src/pushAddress.ts): the push goes to each waiting account's Android devices
 * with "Lists you asked for" on, and the waits are closed as notified; the site shows a signed-in
 * person a notified wait once, then forgets it. A notified wait is kept [NOTIFIED_KEEP_DAYS] days for
 * that. Waits go with their account (erasure, the guest sweep). Clients cannot read or write the collection.
 */

import { createHash, randomUUID } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { missOf } from "./search";
import { countableSearch } from "./statsKeys";
import { SEARCH_MISSES } from "./dailyCounters";
import { devicesFor } from "./pushAddress";
import { sendEach, type PushSender, type StoredToken } from "./pushTokens";
import { cleanText, recordSend, TITLE_MAX, BODY_MAX, type Answer } from "./ownerPush";

export const SEARCH_WAITS = "searchWaits";
export const WAIT_DAYS = 60;
export const NOTIFIED_KEEP_DAYS = 30;
/** Searches one account may wait for at once. */
export const WAITS_PER_ACCOUNT = 20;
/** Searches the owner may answer with one list at once. */
export const NOTIFY_SEARCHES_MAX = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const LIST_ID = /^[A-Za-z0-9]{20}$/;

export function waitId(uid: string, q: string): string {
  return createHash("sha256").update(`${uid}\n${q}`).digest("hex");
}

const missId = (q: string) => createHash("sha256").update(q).digest("hex");

/** The search as it is kept, or null: nothing that looks like an address or a phone number (PX12). */
export function waitKeyOf(raw: unknown): string | null {
  return countableSearch(raw) === null ? null : missOf(raw);
}

export type WaitAnswer = { q: string; expiresAtMs: number } | { refused: "q" | "too_many" };

/** Starts, or renews, [uid]'s wait for a search; the search's empty-search row is kept alive with it. */
export async function startWait(uid: string, raw: unknown, lang: string, nowMs: number): Promise<WaitAnswer> {
  const q = waitKeyOf(raw);
  if (q === null) return { refused: "q" };
  const db = getFirestore();
  const ref = db.collection(SEARCH_WAITS).doc(waitId(uid, q));
  const own = (await db.collection(SEARCH_WAITS).where("uid", "==", uid).get()).docs;
  const waiting = own.filter((doc) => doc.id !== ref.id && doc.get("state") === "waiting" && Number(doc.get("expiresAtMs")) > nowMs);
  if (waiting.length >= WAITS_PER_ACCOUNT) return { refused: "too_many" };
  const before = own.find((doc) => doc.id === ref.id);
  const expiresAtMs = nowMs + WAIT_DAYS * DAY_MS;
  const batch = db.batch();
  batch.set(ref, {
    uid,
    q,
    lang,
    state: "waiting",
    createdAtMs: before !== undefined && before.get("state") === "waiting" ? before.get("createdAtMs") : nowMs,
    expiresAtMs,
  });
  batch.set(db.collection(SEARCH_MISSES).doc(missId(q)), { q, lastAt: FieldValue.serverTimestamp() }, { merge: true });
  await batch.commit();
  return { q, expiresAtMs };
}

export async function cancelWait(uid: string, raw: unknown): Promise<boolean> {
  const q = waitKeyOf(raw);
  if (q === null) return false;
  const ref = getFirestore().collection(SEARCH_WAITS).doc(waitId(uid, q));
  const stored = await ref.get();
  if (!stored.exists || stored.get("uid") !== uid) return false;
  await ref.delete();
  return true;
}

/** [uid]'s own waits, and the notified ones the site has not shown yet. */
export async function ownWaits(uid: string, nowMs: number) {
  const docs = (await getFirestore().collection(SEARCH_WAITS).where("uid", "==", uid).get()).docs.filter((doc) => Number(doc.get("expiresAtMs")) > nowMs);
  return {
    waiting: docs
      .filter((doc) => doc.get("state") === "waiting")
      .map((doc) => ({ q: doc.get("q"), createdAtMs: doc.get("createdAtMs"), expiresAtMs: doc.get("expiresAtMs") })),
    ready: docs
      .filter((doc) => doc.get("state") === "notified")
      .map((doc) => ({ id: doc.id, q: doc.get("q"), listId: doc.get("listId"), listTitle: doc.get("listTitle"), notifiedAtMs: doc.get("notifiedAtMs") })),
  };
}

/** The site showed a notified wait: it goes. */
export async function seenWait(uid: string, id: unknown): Promise<boolean> {
  if (typeof id !== "string" || !/^[0-9a-f]{64}$/.test(id)) return false;
  const ref = getFirestore().collection(SEARCH_WAITS).doc(id);
  const stored = await ref.get();
  if (!stored.exists || stored.get("uid") !== uid || stored.get("state") !== "notified") return false;
  await ref.delete();
  return true;
}

/** How many accounts wait for each search, now; nobody named. */
export async function waitingBySearch(nowMs: number): Promise<Map<string, number>> {
  const docs = (await getFirestore().collection(SEARCH_WAITS).where("state", "==", "waiting").get()).docs;
  const counts = new Map<string, number>();
  for (const doc of docs) {
    if (Number(doc.get("expiresAtMs")) <= nowMs) continue;
    const q = String(doc.get("q"));
    counts.set(q, (counts.get(q) ?? 0) + 1);
  }
  return counts;
}

/** The waits for these searches, still waiting. */
export async function waitsFor(searches: readonly string[], nowMs: number): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  if (searches.length === 0) return [];
  const docs = (await getFirestore().collection(SEARCH_WAITS).where("q", "in", [...searches]).get()).docs;
  return docs.filter((doc) => doc.get("state") === "waiting" && Number(doc.get("expiresAtMs")) > nowMs);
}

export interface SearchNotice {
  searches: string[];
  listId: string;
  /** The owner's own words; both null to let each app say it in the person's language. */
  title: string | null;
  body: string | null;
}

export function readSearchNotice(raw: unknown): SearchNotice | { invalid: "q" | "listId" | "title" | "body" | "confirm" } {
  const body = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const asked = Array.isArray(body.q) ? body.q : [];
  const searches = [...new Set(asked.map((one) => waitKeyOf(one)))];
  if (asked.length === 0 || asked.length > NOTIFY_SEARCHES_MAX || searches.includes(null)) return { invalid: "q" };
  if (typeof body.listId !== "string" || !LIST_ID.test(body.listId)) return { invalid: "listId" };
  const given = (value: unknown) => value !== undefined && value !== null && value !== "";
  const title = given(body.title) ? cleanText(body.title, TITLE_MAX, false) : null;
  if (given(body.title) && title === null) return { invalid: "title" };
  const text = given(body.body) ? cleanText(body.body, BODY_MAX, true) : null;
  if (given(body.body) && text === null) return { invalid: "body" };
  if (body.confirm !== true) return { invalid: "confirm" };
  return { searches: searches as string[], listId: body.listId, title, body: text };
}

/** How many people wait for these searches, and how many of their devices would be told. */
export async function previewSearchNotice(searches: readonly string[], nowMs: number): Promise<{ people: number; devices: number }> {
  const uids = [...new Set((await waitsFor(searches, nowMs)).map((doc) => String(doc.get("uid"))))];
  return { people: uids.length, devices: (await devicesFor({ type: "search-ready", uids })).length };
}

export interface NoticeTools {
  send: PushSender;
  /** The list's title when it is published and in the feed; null otherwise. */
  shownList(listId: string): Promise<{ title: string } | null>;
  devices?: (uids: readonly string[]) => Promise<StoredToken[]>;
}

/**
 * Tells everybody waiting for these searches that [listId] is made, each on their own devices with
 * the search they asked, and closes their waits; with no device, the site tells them. FCM refusing
 * the project leaves every wait open.
 */
export async function sendSearchNotice(ownerUid: string, notice: SearchNotice, nowMs: number, tools: NoticeTools): Promise<Answer> {
  const list = await tools.shownList(notice.listId);
  if (list === null) return { status: 400, body: { error: "Pick a list everybody can see", code: "INVALID", detail: "listId" } };
  const waits = await waitsFor(notice.searches, nowMs);
  if (waits.length === 0) return { status: 409, body: { error: "Nobody waits for these searches", code: "NOBODY_WAITS" } };
  const searchOf = new Map<string, string>();
  for (const wait of waits) if (!searchOf.has(String(wait.get("uid")))) searchOf.set(String(wait.get("uid")), String(wait.get("q")));
  const uids = [...searchOf.keys()];
  const devices = await (tools.devices ?? ((asked) => devicesFor({ type: "search-ready", uids: asked })))(uids);
  const id = randomUUID();
  const messages = devices
    .filter((device) => searchOf.has(device.uid))
    .map((device) => ({
      id: device.id,
      token: device.token,
      data: {
        type: "search-ready",
        id,
        listId: notice.listId,
        listTitle: list.title,
        query: searchOf.get(device.uid)!,
        ...(notice.title === null ? {} : { title: notice.title }),
        ...(notice.body === null ? {} : { body: notice.body }),
      },
    }));
  const result = await sendEach(messages, tools.send);
  if (result.notAllowed) return { status: 503, body: { error: "The project may not send pushes yet", code: "PUSH_NOT_ALLOWED" } };
  const db = getFirestore();
  for (let at = 0; at < waits.length; at += 400) {
    const batch = db.batch();
    waits.slice(at, at + 400).forEach((wait) =>
      batch.update(wait.ref, { state: "notified", listId: notice.listId, listTitle: list.title, notifiedAtMs: nowMs, expiresAtMs: nowMs + NOTIFIED_KEEP_DAYS * DAY_MS }),
    );
    await batch.commit();
  }
  const misses = db.batch();
  notice.searches.forEach((q) => misses.set(db.collection(SEARCH_MISSES).doc(missId(q)), { q, notifiedAtMs: nowMs, notifiedListId: notice.listId, notifiedListTitle: list.title }, { merge: true }));
  await misses.commit();
  await recordSend(ownerUid, id, nowMs, {
    type: "search-ready",
    to: "searchers",
    searches: notice.searches,
    listId: notice.listId,
    title: notice.title ?? list.title,
    people: uids.length,
    devices: result.devices,
    sent: result.sent,
    failed: result.failed,
    removed: result.removed,
  });
  return { status: 200, body: { id, people: uids.length, devices: result.devices, sent: result.sent, failed: result.failed, removed: result.removed } };
}

/** Waits past their days, for the daily sweep. */
export async function sweepSearchWaits(nowMs: number): Promise<number> {
  const db = getFirestore();
  let removed = 0;
  for (;;) {
    const old = await db.collection(SEARCH_WAITS).where("expiresAtMs", "<", nowMs).limit(400).get();
    if (old.empty) return removed;
    const batch = db.batch();
    old.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += old.size;
    if (old.size < 400) return removed;
  }
}

/** The waits of accounts that are gone: swept guests (src/sweep.ts). */
export async function forgetWaitsOf(uids: readonly string[]): Promise<number> {
  const db = getFirestore();
  let removed = 0;
  for (let at = 0; at < uids.length; at += 30) {
    const docs = (await db.collection(SEARCH_WAITS).where("uid", "in", uids.slice(at, at + 30)).get()).docs;
    if (docs.length === 0) continue;
    const batch = db.batch();
    docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += docs.length;
  }
  return removed;
}
