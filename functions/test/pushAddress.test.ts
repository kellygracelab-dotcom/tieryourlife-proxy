import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { addressees, devicesFor, sameLanguage } from "../src/pushAddress";
import {
  failureOf,
  forgetPushToken,
  readRegistration,
  registerPushToken,
  sendEach,
  storedToken,
  tokenId,
  TOKENS_PER_ACCOUNT,
  PUSH_TOKENS,
  type Channels,
  type OutgoingMessage,
  type PushSender,
  type SendOutcome,
  type StoredToken,
} from "../src/pushTokens";
import { ADMIN_SUMMARY_STATE, decideSummary, GROWTH_GAP_MS, runAdminSummary, summaryData } from "../src/adminSummary";
import { OWNER_PUSH_STATE, PUSH_PREVIEWS, PUSH_SENDS, previewOwnerPush, readOwnerPush, sendOwnerPush } from "../src/ownerPush";
import { readSearchNotice, SEARCH_WAITS, sendSearchNotice, startWait, waitId, waitingBySearch } from "../src/searchWaits";
import { ownerUids } from "../src/staffParams";
import type { QueueCounts } from "../src/queueCounts";

/**
 * Who each push reaches (Danylo, 11.12.2026): the admin's only the owner's phones, a personal one only
 * its person's, "Lists you asked for" only the people who asked, news everybody with it on; and a phone
 * belongs to the account that registered it last.
 */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "log", () => undefined);
  mock.method(console, "error", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const NOW = 1_800_000_000_000;
const OWNER = "owner-uid";
const MODERATOR = "moderator-uid";
const READER = "reader-uid";
const OTHER = "other-uid";
const ALL_ON: Channels = { admin: true, askedFor: true, news: true };
const tokenFor = (name: string) => `${name}-token-`.padEnd(40, "x");

function device(uid: string, name: string, channels: Partial<Channels> = {}, lang = "en"): StoredToken {
  return { id: tokenId(tokenFor(name)), uid, token: tokenFor(name), lang, channels: { ...ALL_ON, ...channels } };
}

function seedDevice(one: StoredToken): void {
  fakes.db.seed(`${PUSH_TOKENS}/${one.id}`, { uid: one.uid, token: one.token, platform: "android", lang: one.lang, channels: one.channels, updatedAt: "serverTimestamp" });
}

/** Records every message it is given and says each went. */
function recorder(): { sender: PushSender; sent: OutgoingMessage[] } {
  const sent: OutgoingMessage[] = [];
  return {
    sent,
    sender: async (messages) => {
      sent.push(...messages);
      return messages.map(() => ({ success: true }));
    },
  };
}

const ownerPhone = device(OWNER, "owner");
const moderatorPhone = device(MODERATOR, "moderator");
const readerPhone = device(READER, "reader", {}, "uk-UA");
const otherPhone = device(OTHER, "other", {}, "de");
const everyPhone = [ownerPhone, moderatorPhone, readerPhone, otherPhone];

describe("adminSummaryReachesOnlyTheOwner", () => {
  it("chooses the owner's phones alone, never a moderator's or anybody else's", () => {
    const chosen = addressees({ type: "admin-summary", ownerUids: [OWNER] }, everyPhone);
    assert.deepEqual(chosen.map((one) => one.uid), [OWNER]);
  });

  it("chooses nobody when the owner is not known, even if every phone has Admin on", () => {
    assert.deepEqual(addressees({ type: "admin-summary", ownerUids: [] }, everyPhone), []);
    assert.deepEqual(addressees({ type: "admin-summary", ownerUids: [""] }, everyPhone), []);
  });

  it("leaves out the owner's phone with Admin turned off", () => {
    assert.deepEqual(addressees({ type: "admin-summary", ownerUids: [OWNER] }, [device(OWNER, "owner", { admin: false })]), []);
  });

  it("sends the queue numbers to the owner's phones only, reading them as they are now", async () => {
    everyPhone.forEach(seedDevice);
    const { sender, sent } = recorder();
    const counts: QueueCounts = { reports: 1, proposals: 0, awaitingApproval: 3, updatesAwaiting: 0, subjectReports: 1 };
    const run = await runAdminSummary(NOW, {
      counts: async () => counts,
      owners: async () => [OWNER],
      devices: (owners) => devicesFor({ type: "admin-summary", ownerUids: owners }),
      send: sender,
    });
    assert.equal(run.move, "show");
    assert.deepEqual(sent.map((one) => one.token), [ownerPhone.token]);
    assert.equal(sent[0]!.data.type, "admin-summary");
    assert.equal(sent[0]!.data.total, "5");
    assert.equal(sent[0]!.data.reports, "2");
  });

  it("stops reaching a phone the moment another account registers it", async () => {
    await registerPushToken(OWNER, { token: ownerPhone.token, lang: "en", channels: ALL_ON });
    assert.equal((await devicesFor({ type: "admin-summary", ownerUids: [OWNER] })).length, 1);
    // Somebody else signs in on the owner's phone.
    await registerPushToken(READER, { token: ownerPhone.token, lang: "en", channels: { ...ALL_ON, admin: false } });
    assert.deepEqual(await devicesFor({ type: "admin-summary", ownerUids: [OWNER] }), []);
    assert.deepEqual(await devicesFor({ type: "personal", uid: OWNER }), []);
    assert.deepEqual((await devicesFor({ type: "personal", uid: READER })).map((one) => one.token), [ownerPhone.token]);
  });

  it("stops reaching a phone its account signed out on", async () => {
    await registerPushToken(OWNER, { token: ownerPhone.token, lang: "en", channels: ALL_ON });
    assert.equal(await forgetPushToken(OWNER, ownerPhone.token), true);
    assert.deepEqual(await devicesFor({ type: "admin-summary", ownerUids: [OWNER] }), []);
  });

  it("does not let one account forget another's phone", async () => {
    await registerPushToken(OWNER, { token: ownerPhone.token, lang: "en", channels: ALL_ON });
    assert.equal(await forgetPushToken(READER, ownerPhone.token), false);
    assert.equal((await devicesFor({ type: "admin-summary", ownerUids: [OWNER] })).length, 1);
  });

  it("finds the owner by the configured uid and by the verified configured address, never by an unverified one", async () => {
    fakes.users.set("by-mail", { uid: "by-mail", email: "boss@example.com", emailVerified: true, providerData: [] });
    assert.deepEqual((await ownerUids("cfg", "Boss@Example.com")).sort(), ["by-mail", "cfg"]);
    fakes.users.set("by-mail", { uid: "by-mail", email: "boss@example.com", emailVerified: false, providerData: [] });
    assert.deepEqual(await ownerUids("cfg", "boss@example.com"), ["cfg"]);
    assert.deepEqual(await ownerUids("", ""), []);
  });
});

describe("adminSummaryRhythm", () => {
  const empty = { shown: false, lastTotal: 0, pendingGrowth: false, lastSentAtMs: 0 };

  it("shows at once when something waits, then at most hourly while the number grows", () => {
    const first = decideSummary(empty, 2, NOW);
    assert.equal(first.move, "show");
    const soon = decideSummary(first.next, 4, NOW + 10 * 60_000);
    assert.equal(soon.move, null);
    assert.equal(soon.next.pendingGrowth, true);
    const sameLater = decideSummary(soon.next, 4, NOW + GROWTH_GAP_MS);
    assert.equal(sameLater.move, "update");
    assert.equal(decideSummary(sameLater.next, 4, NOW + 3 * GROWTH_GAP_MS).move, null);
  });

  it("takes it down once nothing waits, and says nothing when none is shown", () => {
    const shown = decideSummary(empty, 1, NOW).next;
    const cleared = decideSummary(shown, 0, NOW + 60_000);
    assert.equal(cleared.move, "clear");
    assert.equal(decideSummary(cleared.next, 0, NOW + 120_000).move, null);
  });

  it("keeps the summary to numbers: no names, titles or text", () => {
    const data = summaryData({ reports: 1, proposals: 2, awaitingApproval: 3, updatesAwaiting: 4, subjectReports: 5 }, NOW);
    assert.deepEqual(Object.keys(data).sort(), ["approval", "at", "id", "proposals", "reports", "total", "type", "updates"]);
    assert.ok(Object.entries(data).every(([key, value]) => key === "type" || key === "id" || /^\d+$/.test(value)));
  });

  it("tries again an hour later when FCM refuses the project, forgetting nobody's phone", async () => {
    seedDevice(ownerPhone);
    const refused: PushSender = async (messages) => messages.map(() => ({ success: false, error: { code: "messaging/mismatched-credential", message: "Permission denied" } }));
    const tools = { counts: async () => ({ reports: 0, proposals: 0, awaitingApproval: 1, updatesAwaiting: 0, subjectReports: 0 }), owners: async () => [OWNER], devices: (owners: readonly string[]) => devicesFor({ type: "admin-summary", ownerUids: owners }) };
    const run = await runAdminSummary(NOW, { ...tools, send: refused });
    assert.equal(run.sent?.notAllowed, true);
    assert.equal(fakes.db.get(ADMIN_SUMMARY_STATE)?.shown, false);
    assert.ok(fakes.db.get(`${PUSH_TOKENS}/${ownerPhone.id}`));
    const { sender, sent } = recorder();
    await runAdminSummary(NOW + 10 * 60_000, { ...tools, send: sender });
    assert.equal(sent.length, 0, "not again within the hour");
    assert.equal((await runAdminSummary(NOW + GROWTH_GAP_MS, { ...tools, send: sender })).move, "show");
    assert.equal(sent.length, 1);
    assert.equal(fakes.db.get(ADMIN_SUMMARY_STATE)?.shown, true);
  });
});

describe("personalPushReachesOnlyItsPerson", () => {
  const listShown = async () => true;

  it("sends 'Me' to the calling owner's phones alone", async () => {
    everyPhone.forEach(seedDevice);
    const { sender, sent } = recorder();
    const asked = readOwnerPush({ to: "me", title: "Check", body: "How it looks", opens: "admin" });
    assert.ok(!("invalid" in asked));
    const answer = await sendOwnerPush(OWNER, asked, NOW, { send: sender, listShown });
    assert.equal(answer.status, 200);
    assert.deepEqual(sent.map((one) => one.token), [ownerPhone.token]);
    assert.equal(sent[0]!.data.type, "personal");
  });

  it("sends to one person's phones alone, and never with a way into the admin", async () => {
    everyPhone.forEach(seedDevice);
    seedDevice(device(READER, "reader-tablet"));
    assert.deepEqual(readOwnerPush({ to: "person", uid: READER, title: "Hi", body: "Made it", opens: "admin", confirm: true }), { invalid: "opens" });
    const asked = readOwnerPush({ to: "person", uid: READER, title: "Hi", body: "We made your list", opens: "list", listId: "a".repeat(20), confirm: true });
    assert.ok(!("invalid" in asked));
    const { sender, sent } = recorder();
    const answer = await sendOwnerPush(OWNER, asked, NOW, { send: sender, listShown });
    assert.equal(answer.status, 200);
    assert.deepEqual(new Set(sent.map((one) => one.token)), new Set([readerPhone.token, tokenFor("reader-tablet")]));
    assert.ok(sent.every((one) => one.data.opens === "list" && one.data.type === "personal"));
  });

  it("does not reach a person whose 'From TierYourLife' is off", async () => {
    seedDevice(device(READER, "reader", { news: false }));
    const asked = readOwnerPush({ to: "person", uid: READER, title: "Hi", body: "Text", confirm: true });
    assert.ok(!("invalid" in asked));
    const { sender, sent } = recorder();
    assert.equal((await sendOwnerPush(OWNER, asked, NOW, { send: sender, listShown })).status, 409);
    assert.equal(sent.length, 0);
  });

  it("asks the owner to confirm anybody but themselves, and keeps the lengths", () => {
    assert.deepEqual(readOwnerPush({ to: "person", uid: READER, title: "Hi", body: "Text" }), { invalid: "confirm" });
    assert.deepEqual(readOwnerPush({ to: "me", title: "x".repeat(41), body: "Text" }), { invalid: "title" });
    assert.deepEqual(readOwnerPush({ to: "me", title: "Hi", body: "x".repeat(121) }), { invalid: "body" });
    assert.deepEqual(readOwnerPush({ to: "staff", title: "Hi", body: "Text" }), { invalid: "to" });
    assert.deepEqual(readOwnerPush({ to: "everyone", title: "Hi", body: "Text", opens: "admin", confirm: true }), { invalid: "opens" });
    assert.equal((readOwnerPush({ to: "me", lang: "uk", title: "Hi", body: "Text" }) as { lang: unknown }).lang, null, "a language is for everybody only");
    assert.deepEqual(readOwnerPush({ to: "everyone", lang: "x y", title: "Hi", body: "Text", confirm: true }), { invalid: "lang" });
  });

  it("logs who sent what to whom and how many it reached", async () => {
    seedDevice(readerPhone);
    const asked = readOwnerPush({ to: "person", uid: READER, title: "Hi", body: "Text", confirm: true });
    assert.ok(!("invalid" in asked));
    const answer = await sendOwnerPush(OWNER, asked, NOW, { send: recorder().sender, listShown });
    const id = answer.body.id as string;
    assert.equal(fakes.db.get(`${PUSH_SENDS}/${id}`)?.toUid, READER);
    const audit = [...fakes.db.docs.entries()].find(([path]) => path.startsWith("auditLog/"))?.[1] as Record<string, unknown>;
    assert.equal(audit.who, OWNER);
    assert.equal(audit.what, "push.send");
    assert.deepEqual(audit.after, { type: "personal", to: "person", toUid: READER, lang: null, listId: null, devices: 1, sent: 1, failed: 0 });
  });
});

describe("newsReachesEverybodyWithItOn", () => {
  it("goes by 'From TierYourLife' and by language", () => {
    const phones = [readerPhone, otherPhone, device("x", "x", { news: false })];
    assert.deepEqual(addressees({ type: "news", lang: null }, phones).map((one) => one.uid), [READER, OTHER]);
    assert.deepEqual(addressees({ type: "news", lang: "uk" }, phones).map((one) => one.uid), [READER]);
    assert.equal(sameLanguage("pt", "pt-BR"), false);
    assert.equal(sameLanguage("pt-br", "pt-BR"), true);
  });

  it("needs a count of the phones first, once, and goes at most once a day", async () => {
    [readerPhone, otherPhone].forEach(seedDevice);
    assert.deepEqual(readOwnerPush({ to: "everyone", title: "Hi", body: "Text", confirm: true }), { invalid: "previewId" });
    const preview = await previewOwnerPush(OWNER, { to: "everyone", uid: null, lang: null }, NOW);
    assert.equal(preview.devices, 2);
    const asked = readOwnerPush({ to: "everyone", title: "Hi", body: "Text", previewId: preview.previewId, confirm: true });
    assert.ok(!("invalid" in asked));
    const { sender, sent } = recorder();
    assert.equal((await sendOwnerPush(OWNER, asked, NOW, { send: sender, listShown: async () => true })).status, 200);
    assert.equal(sent.length, 2);
    assert.equal((await sendOwnerPush(OWNER, asked, NOW + 1000, { send: sender, listShown: async () => true })).body.code, "PREVIEW_USED");
    const again = await previewOwnerPush(OWNER, { to: "everyone", uid: null, lang: null }, NOW + 60_000);
    const second = readOwnerPush({ to: "everyone", title: "Hi", body: "Text", previewId: again.previewId, confirm: true });
    assert.ok(!("invalid" in second));
    assert.equal((await sendOwnerPush(OWNER, second, NOW + 60_000, { send: sender, listShown: async () => true })).status, 429);
    assert.equal(sent.length, 2);
  });

  it("gives back the preview and the day when FCM refuses the project", async () => {
    seedDevice(readerPhone);
    const preview = await previewOwnerPush(OWNER, { to: "everyone", uid: null, lang: null }, NOW);
    const asked = readOwnerPush({ to: "everyone", title: "Hi", body: "Text", previewId: preview.previewId, confirm: true });
    assert.ok(!("invalid" in asked));
    const refused: PushSender = async (messages) => messages.map(() => ({ success: false, error: { code: "messaging/third-party-auth-error" } }));
    assert.equal((await sendOwnerPush(OWNER, asked, NOW, { send: refused, listShown: async () => true })).status, 503);
    assert.equal(fakes.db.get(`${PUSH_PREVIEWS}/${preview.previewId}`)?.used, false);
    assert.equal(fakes.db.get(OWNER_PUSH_STATE), undefined);
    assert.ok(fakes.db.get(`${PUSH_TOKENS}/${readerPhone.id}`));
  });
});

describe("searchReadyReachesOnlyThoseWhoAsked", () => {
  const list = { title: "GTA cars" };

  it("tells the people waiting for these searches on their own phones, and closes their waits", async () => {
    everyPhone.forEach(seedDevice);
    await startWait(READER, "gta cars", "uk", NOW);
    await startWait(OTHER, "gta 5 cars", "de", NOW);
    await startWait(MODERATOR, "best pizza", "en", NOW);
    assert.deepEqual([...(await waitingBySearch(NOW)).entries()].sort(), [["best pizza", 1], ["gta 5 cars", 1], ["gta cars", 1]]);
    const notice = readSearchNotice({ q: ["gta cars", "GTA 5 cars"], listId: "b".repeat(20), confirm: true });
    assert.ok(!("invalid" in notice));
    const { sender, sent } = recorder();
    const answer = await sendSearchNotice(OWNER, notice, NOW + 1000, { send: sender, shownList: async () => list });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.people, 2);
    assert.deepEqual(new Set(sent.map((one) => one.token)), new Set([readerPhone.token, otherPhone.token]));
    assert.deepEqual(sent.map((one) => one.data.type), ["search-ready", "search-ready"]);
    assert.equal(sent.find((one) => one.token === readerPhone.token)!.data.query, "gta cars");
    assert.equal(fakes.db.get(`${SEARCH_WAITS}/${waitId(READER, "gta cars")}`)?.state, "notified");
    assert.equal(fakes.db.get(`${SEARCH_WAITS}/${waitId(MODERATOR, "best pizza")}`)?.state, "waiting");
    assert.deepEqual([...(await waitingBySearch(NOW + 2000)).keys()], ["best pizza"]);
  });

  it("leaves out a phone with 'Lists you asked for' off but still closes the wait for the site to tell them", async () => {
    seedDevice(device(READER, "reader", { askedFor: false }));
    await startWait(READER, "gta cars", "en", NOW);
    const notice = readSearchNotice({ q: ["gta cars"], listId: "b".repeat(20), confirm: true });
    assert.ok(!("invalid" in notice));
    const { sender, sent } = recorder();
    const answer = await sendSearchNotice(OWNER, notice, NOW + 1000, { send: sender, shownList: async () => list });
    assert.equal(answer.status, 200);
    assert.equal(sent.length, 0);
    assert.equal(fakes.db.get(`${SEARCH_WAITS}/${waitId(READER, "gta cars")}`)?.listTitle, "GTA cars");
  });

  it("keeps no search that looks like an address or a phone number", async () => {
    assert.deepEqual(await startWait(READER, "me@example.com", "en", NOW), { refused: "q" });
  });
});

describe("pushTokens", () => {
  it("takes an Android phone's token with its channels, and nothing else", () => {
    const token = tokenFor("a");
    assert.deepEqual(readRegistration({ token, lang: "uk", channels: { admin: false, askedFor: true, news: true } }), { token, lang: "uk", channels: { admin: false, askedFor: true, news: true } });
    assert.deepEqual(readRegistration({ token, platform: "web", channels: {} }), { invalid: "platform" });
    assert.deepEqual(readRegistration({ token }), { invalid: "channels" });
    assert.deepEqual(readRegistration({ token: "short", channels: {} }), { invalid: "token" });
  });

  it("keeps an account's ten newest phones", async () => {
    for (let at = 0; at <= TOKENS_PER_ACCOUNT; at += 1) {
      fakes.db.seed(`${PUSH_TOKENS}/old${at}`, { uid: READER, token: tokenFor(`old${at}`), channels: ALL_ON, updatedAt: { toMillis: () => NOW - 1000 + at } });
    }
    await registerPushToken(READER, { token: tokenFor("new"), lang: "en", channels: ALL_ON });
    const kept = [...fakes.db.docs.entries()].filter(([path, data]) => path.startsWith(`${PUSH_TOKENS}/`) && (data as { uid?: string }).uid === READER);
    assert.equal(kept.length, TOKENS_PER_ACCOUNT);
    assert.ok(fakes.db.get(`${PUSH_TOKENS}/${tokenId(tokenFor("new"))}`));
    assert.equal(fakes.db.get(`${PUSH_TOKENS}/old0`), undefined);
    assert.equal(fakes.db.get(`${PUSH_TOKENS}/old1`), undefined);
  });

  it("forgets the tokens FCM no longer takes, and stops when the project may not send", async () => {
    seedDevice(readerPhone);
    seedDevice(otherPhone);
    const outcomes: SendOutcome[] = [{ success: false, error: { code: "messaging/registration-token-not-registered" } }, { success: true }];
    const result = await sendEach([readerPhone, otherPhone].map((one) => ({ id: one.id, token: one.token, data: { type: "news" } })), async () => outcomes);
    assert.deepEqual(result, { devices: 2, sent: 1, failed: 1, removed: 1, notAllowed: false });
    assert.equal(fakes.db.get(`${PUSH_TOKENS}/${readerPhone.id}`), undefined);
    assert.ok(fakes.db.get(`${PUSH_TOKENS}/${otherPhone.id}`));
  });

  it("tells a dead token from a refused project", () => {
    assert.equal(failureOf({ code: "messaging/registration-token-not-registered" }), "gone");
    assert.equal(failureOf({ code: "messaging/invalid-argument", message: "The registration token is not a valid FCM registration token" }), "gone");
    assert.equal(failureOf({ code: "messaging/mismatched-credential", message: "SenderId mismatch" }), "gone");
    assert.equal(failureOf({ code: "messaging/mismatched-credential", message: "Permission 'cloudmessaging.messages.create' denied" }), "notAllowed");
    assert.equal(failureOf({ code: "messaging/internal-error" }), "other");
  });

  it("reads a stored phone's channels as off unless they are on", () => {
    const stored = storedToken({ id: "x", get: (field: string) => ({ uid: "u", token: "t", lang: "en", channels: { news: true, admin: "yes" } })[field as "uid"] });
    assert.deepEqual(stored.channels, { admin: false, askedFor: false, news: true });
  });
});
