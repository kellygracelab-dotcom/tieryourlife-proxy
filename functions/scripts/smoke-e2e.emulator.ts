/**
 * The e2e mode end to end: `npm run test:e2e`. A guest signs up on the Auth
 * emulator and becomes an account, publishes twice from one board, keeps a
 * board, and reaches every proxied function with no App Check token and no
 * keys, by both the direct and the Hosting-style path.
 */
import assert from "node:assert/strict";
import { crc32, deflateSync } from "node:zlib";
import { before, describe, it } from "node:test";
import { getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { E2E_ERASE_DURING_WRITE_MARKS, E2E_ERASED_DURING_WRITE, E2E_HIDE_DURING_WRITE_MARKS, E2E_NOT_COPIED_PHOTO, STUB_PICTURE } from "../src/emulator";
import { decideStore, MAX_BOARD_BYTES, MAX_PLAY_HISTORY } from "../src/sync";
import { rewritePictures } from "../src/pictureCopyUpkeep";
import { outsideName } from "../src/pictureAttribution";
import { addressOf } from "../src/publishedPictures";
import { FUNCTIONS, PROJECT, assertEmulatorsOnly, call, identity, passwordAccount, ownerToken, seed } from "./seed-e2e";

const TIER = { label: "S", colorLight: "#FF7F7F", colorDark: "#7F3F3F" };

/** An account of its own: the smoke's main one is banned along the way. */
async function newAuthor(prefix: string): Promise<string> {
  const guest = (await identity("signUp", {})).idToken;
  return (await passwordAccount(guest, `${prefix}-${Date.now().toString(36)}@e2e.test`)).idToken;
}

describe("the proxy under the demo emulators", () => {
  let guest = "";
  let token = "";

  before(async () => {
    assertEmulatorsOnly();
    guest = (await identity("signUp", {})).idToken;
    // The account links a different guest; the guest-only assertions need a still-anonymous live session.
    const accountGuest = (await identity("signUp", {})).idToken;
    const suffix = Date.now().toString(36);
    token = (await passwordAccount(accountGuest, `e2e-${suffix}@e2e.test`)).idToken;
  });

  it("answers the public reads without a token as it answers a guest's, and nothing else (28.11.2026)", async () => {
    const bare = async (method: string, path: string, headers: Record<string, string> = {}) => {
      const reply = await fetch(`${FUNCTIONS}${path}`, { method, headers });
      const text = await reply.text();
      return { status: reply.status, body: text.length === 0 ? {} : (JSON.parse(text) as Record<string, unknown>) };
    };
    // The other smoke files run at the same time and publish, so counters (a section's listCount, lists30d,
    // newThisWeek) can move between two reads. The guest's answer is compared only with a token-less answer
    // read on both sides of it and unchanged (28.11.2026). Counters can also go up and back down between
    // them (a list published and withdrawn by another file), so a guest's answer unlike two equal ones is
    // read again too (03.12.2026); all three must agree on one try.
    const sameAsGuest = async (path: string, message: string, part = (body: Record<string, unknown>): unknown => body) => {
      for (let attempt = 1; ; attempt++) {
        const before = await bare("GET", path);
        const asGuest = await call(guest, "GET", path);
        const after = await bare("GET", path);
        assert.equal(before.status, 200, JSON.stringify(before.body));
        let still = true;
        try {
          assert.deepEqual(part(after.body), part(before.body));
          assert.deepEqual(part(before.body), part(asGuest.body));
        } catch { still = false; }
        if (still || attempt === 5) {
          assert.deepEqual(part(after.body), part(before.body), `${path}: the data kept moving for ${attempt} attempts`);
          assert.deepEqual(part(before.body), part(asGuest.body), message);
          return before;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    };
    const body = { title: "Guest read smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(token, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);

    const one = await sameAsGuest(`/lists/${id}`, "the same list a guest's token reads");
    assert.equal(one.body.mine, undefined);
    assert.equal((await bare("GET", `/lists/lists/${id}`)).status, 200, "by the Hosting-style path too");

    const feed = await bare("GET", "/lists?sort=popular");
    assert.equal(feed.status, 200, JSON.stringify(feed.body));
    // Not compared with a guest's page: the other smoke files publish meanwhile.
    assert.ok(Array.isArray(feed.body.lists) && (feed.body.lists as { mine?: true }[]).every((list) => list.mine === undefined));
    assert.equal((await bare("GET", "/lists?fresh=1")).status, 200);
    const sections = await sameAsGuest("/lists/sections", "the same sections a guest's token reads", (body) => body.sections);
    assert.equal(sections.body.role, null);
    const first = (sections.body.sections as { id: string }[])[0]?.id;
    if (first) assert.equal((await bare("GET", `/lists/sections/${first}`)).status, 200);
    await sameAsGuest(`/lists/${id}/rankings`, "the same rankings a guest's token reads");
    const author = String(((await call(token, "GET", "/lists/mine")).body.lists as { id: string; authorUid: string }[]).find((list) => list.id === id)?.authorUid);
    const followers = await bare("GET", `/lists/follow/${author}`);
    assert.equal(followers.status, 200, JSON.stringify(followers.body));
    assert.deepEqual(followers.body, { following: false, followers: 0 });
    const topics = await bare("GET", "/lists/topics?limit=5");
    assert.equal(topics.status, 200, JSON.stringify(topics.body));
    const topic = (topics.body.topics as { id: string }[])[0]?.id;
    if (topic) assert.equal((await bare("GET", `/lists/topics/${topic}`)).status, 200);

    for (const [method, path] of [
      ["GET", "/lists/mine"], ["GET", "/lists?following=1"], ["GET", "/lists/reports"],
      ["GET", "/lists/topics/mine"], ["GET", "/lists/sections/proposals"], ["GET", "/lists/pictures?q=cat"],
      ["PUT", `/lists/${id}/rankings/mine`], ["POST", `/lists/follow/${author}`], ["GET", "/lists/follow"], ["POST", "/lists"], ["POST", `/lists/${id}/taken`], ["DELETE", `/lists/${id}`],
    ] as const) {
      const refused = await bare(method, path);
      assert.equal(refused.status, 401, `${method} ${path}: ${JSON.stringify(refused.body)}`);
      assert.equal(refused.body.code, "UNAUTHENTICATED");
    }
    const badToken = await bare("GET", `/lists/${id}`, { Authorization: "Bearer not-a-token" });
    assert.equal(badToken.status, 401, "a token sent is checked, a bad one refused");
  });

  it("puts the owner's top first in the feed and keeps pushes and search waits to their people (11.12.2026)", async () => {
    const owner = await ownerToken();
    const author = await newAuthor("featured");
    const body = { title: "Featured smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    try {
      // The feed's top: the owner's alone, three at most, first in Community under either sort and in its own section.
      assert.equal((await call(author, "GET", "/lists/admin/feed-top")).status, 403);
      assert.equal((await call(author, "PUT", "/lists/admin/feed-top", { lists: [{ id }] })).status, 403);
      const tooMany = await call(owner, "PUT", "/lists/admin/feed-top", { lists: ["a", "b", "c", "d"].map((one) => ({ id: one.repeat(20) })) });
      assert.equal(tooMany.status, 409);
      assert.equal(tooMany.body.code, "FEED_TOP_FULL");
      assert.equal((await call(owner, "PUT", "/lists/admin/feed-top", { lists: [{ id: "n".repeat(20) }] })).body.code, "NOT_SHOWN");
      const pinned = await call(owner, "PUT", "/lists/admin/feed-top", { lists: [{ id, untilMs: Date.now() + 7 * 86_400_000 }] });
      assert.equal(pinned.status, 200, JSON.stringify(pinned.body));
      assert.equal((pinned.body.lists as { id: string; shown: boolean }[])[0]?.shown, true);
      for (const path of ["/lists", "/lists?sort=popular", "/lists?category=film_tv"]) {
        const first = ((await call(author, "GET", path)).body.lists as { id: string; featured?: boolean }[])[0];
        assert.deepEqual([first?.id, first?.featured], [id, true], path);
      }
      const elsewhere = (await call(author, "GET", "/lists?category=games")).body.lists as { id: string }[];
      assert.ok(!elsewhere.some((one) => one.id === id), "not in another section's feed");
      const counted = (await call(author, "GET", "/lists")).body.lists as { id: string }[];
      assert.equal(counted.filter((one) => one.id === id).length, 1, "once, on top");

      // The counter: one number, for staff only.
      assert.equal((await call(author, "GET", "/lists/admin/counts")).status, 403);
      const counts = (await call(owner, "GET", "/lists/admin/counts")).body;
      // The scheduled jobs' marks: the owner's alone, every job named before its first run.
      assert.equal((await call(author, "GET", "/lists/admin/jobs")).status, 403);
      const jobs = await call(owner, "GET", "/lists/admin/jobs");
      assert.equal(jobs.status, 200);
      assert.equal((jobs.body.jobs as unknown[]).length, 7);
      assert.equal(counts.role, "owner");
      assert.equal(counts.total, ["reports", "proposals", "awaitingApproval", "updatesAwaiting", "subjectReports"].reduce((sum, key) => sum + Number(counts[key]), 0));

      // A phone: the Admin channel only ever on for the owner's.
      const phone = `e2e-phone-${Date.now().toString(36)}`.padEnd(48, "z");
      const registered = await call(author, "PUT", "/lists/push/token", { token: phone, lang: "uk", channels: { admin: true, askedFor: true, news: true } });
      assert.equal(registered.status, 200, JSON.stringify(registered.body));
      assert.equal(registered.body.admin, false);
      assert.equal((await call(author, "PUT", "/lists/push/token", { token: phone, platform: "web", channels: {} })).status, 400);

      // The owner's sending: not for anybody else; one person by their uid, with a count of their phones first.
      assert.equal((await call(author, "POST", "/lists/admin/push", { to: "me", title: "Hi", body: "Text" })).status, 403);
      assert.equal((await call(author, "GET", "/lists/admin/push/history")).status, 403);
      const uid = String(((await call(author, "GET", "/lists/mine")).body.lists as { authorUid: string }[])[0]?.authorUid);
      const found = await call(owner, "GET", `/lists/admin/push/people?uid=${uid}`);
      assert.deepEqual((found.body.people as { uid: string; phones: number }[]).map((one) => [one.uid, one.phones]), [[uid, 1]]);
      const preview = await call(owner, "GET", `/lists/admin/push/preview?to=person&uid=${uid}`);
      assert.equal(preview.body.devices, 1);
      const toAdmin = await call(owner, "POST", "/lists/admin/push", { to: "person", uid, title: "Hi", body: "Text", opens: "admin", confirm: true });
      assert.equal(toAdmin.body.detail, "opens", "only a push to the owner opens the admin");
      const sent = await call(owner, "POST", "/lists/admin/push", { to: "person", uid, title: "We made it", body: "Your list is ready", opens: "list", listId: id, confirm: true });
      assert.equal(sent.status, 200, JSON.stringify(sent.body));
      assert.deepEqual([sent.body.type, sent.body.devices, sent.body.sent], ["personal", 1, 1]);
      const history = (await call(owner, "GET", "/lists/admin/push/history")).body.sends as { id: string; to: string; toUid?: string; sent: number }[];
      const line = history.find((one) => one.id === sent.body.id);
      assert.deepEqual([line?.to, line?.toUid, line?.sent], ["person", uid, 1]);

      // "Notify me when it's made": a signed-in person's wait, counted for the owner with nobody named, then told.
      const query = `smoke wait ${Date.now().toString(36)}`;
      assert.equal((await call(guest, "POST", "/lists/search/notify", { q: query })).body.code, "SIGN_IN_FIRST", "the website's guests sign in first");
      assert.equal((await call(author, "POST", "/lists/search/notify", { q: query, lang: "uk" })).status, 200);
      assert.deepEqual(((await call(author, "GET", "/lists/search/notify")).body.waiting as { q: string }[]).map((one) => one.q), [query]);
      const misses = (await call(owner, "GET", "/lists/search-misses")).body.misses as { q: string; waiting: number }[];
      assert.equal(misses.find((one) => one.q === query)?.waiting, 1);
      assert.equal((await call(owner, "GET", `/lists/admin/search-waits/preview?q=${encodeURIComponent(query)}`)).body.people, 1);
      const told = await call(owner, "POST", "/lists/admin/search-waits", { q: [query], listId: id, confirm: true });
      assert.equal(told.status, 200, JSON.stringify(told.body));
      assert.deepEqual([told.body.people, told.body.sent], [1, 1]);
      const ready = (await call(author, "GET", "/lists/search/notify")).body.ready as { id: string; listId: string }[];
      assert.deepEqual(ready.map((one) => one.listId), [id]);
      assert.equal((await call(author, "POST", `/lists/search/notify/${ready[0]!.id}/seen`)).status, 204);
      assert.deepEqual((await call(author, "GET", "/lists/search/notify")).body, { waiting: [], ready: [] });

      // Signing out of the phone: nothing reaches it any more.
      assert.equal((await call(author, "DELETE", "/lists/push/token", { token: phone })).status, 204);
      assert.equal((await call(owner, "GET", `/lists/admin/push/preview?to=person&uid=${uid}`)).body.devices, 0);

      // Withdrawn, it leaves the top by itself.
      assert.equal((await call(author, "DELETE", `/lists/${id}`)).status, 204);
      const after = ((await call(author, "GET", "/lists")).body.lists as { id: string }[]).map((one) => one.id);
      assert.ok(!after.includes(id));
    } finally {
      await call(owner, "PUT", "/lists/admin/feed-top", { lists: [] });
    }
  });

  it("keeps a person's new list out of the feed until staff approve it, its link open meanwhile (26.11.2026)", async () => {
    const config = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-approval")).doc("config/feedApproval");
    await config.set({ on: true });
    try {
      const author = await newAuthor("waiting");
      const body = { title: "Waiting smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
      const published = await call(author, "POST", "/lists", body);
      assert.equal(published.status, 201, JSON.stringify(published.body));
      assert.equal(published.body.awaitingApproval, true);
      const id = String(published.body.id);
      const mine = await call(author, "GET", "/lists/mine");
      const own = (mine.body.lists as { id: string; authorUid: string; awaitingApproval?: boolean }[]).find((one) => one.id === id);
      assert.equal(own?.awaitingApproval, true);
      const uid = String(own?.authorUid);
      const inFeed = async () => ((await call(guest, "GET", `/lists?author=${uid}`)).body.lists as { id: string }[]).some((one) => one.id === id);

      assert.equal(await inFeed(), false, "a waiting list is in no feed");
      const opened = await call(guest, "GET", `/lists/${id}`);
      assert.equal(opened.status, 200, "its link opens for anybody");
      assert.equal(opened.body.awaitingApproval, true);
      const again = await call(author, "POST", `/lists/${id}`, { ...body, baseRevision: 1, title: "Waiting smoke list, again" });
      assert.equal(again.status, 200, JSON.stringify(again.body));
      assert.equal(again.body.awaitingApproval, true, "an Update of a waiting list still waits");

      const owner = await ownerToken();
      assert.equal((await call(author, "GET", "/lists/admin/approvals")).status, 403);
      assert.equal((await call(author, "POST", `/lists/${id}/approve`, {})).status, 403);
      const queue = await call(owner, "GET", "/lists/admin/approvals");
      assert.equal(queue.status, 200);
      assert.ok((queue.body.lists as { id: string }[]).some((one) => one.id === id));
      const counts = await call(owner, "GET", "/lists/admin/counts");
      assert.ok(Number(counts.body.awaitingApproval) >= 1, JSON.stringify(counts.body));
      const ownList = await call(owner, "POST", "/lists", { ...body, title: "Owner's smoke list" });
      assert.equal(ownList.status, 201, JSON.stringify(ownList.body));
      assert.equal(ownList.body.awaitingApproval, undefined, "staff publish at once");

      assert.equal((await call(owner, "POST", `/lists/${id}/approve`, {})).status, 204);
      assert.equal((await call(owner, "POST", `/lists/${id}/approve`, {})).status, 204, "a second click does nothing");
      assert.equal(await inFeed(), true, "approved, it is in the feed");
      const after = ((await call(author, "GET", "/lists/mine")).body.lists as { id: string; awaitingApproval?: boolean }[]).find((one) => one.id === id);
      assert.equal(after?.awaitingApproval, undefined);
      assert.ok(!((await call(owner, "GET", "/lists/admin/approvals")).body.lists as { id: string }[]).some((one) => one.id === id));
      assert.equal((await call(owner, "POST", "/lists/no-such-list/approve", {})).status, 404);
      assert.equal((await call(owner, "DELETE", `/lists/${ownList.body.id}`)).status, 204);
    } finally {
      await config.delete();
    }
  });

  it("holds a suspicious Update of a list people see for staff, everybody seeing the approved one meanwhile (29.11.2026)", async () => {
    const config = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-update-review")).doc("config/feedApproval");
    await config.set({ on: true });
    try {
      const owner = await ownerToken();
      const author = await newAuthor("update-review");
      const body = { title: "Update review smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card one", tierIndex: 0 }, { title: "Card two", tierIndex: 0 }] };
      const published = await call(author, "POST", "/lists", body);
      assert.equal(published.status, 201, JSON.stringify(published.body));
      const id = String(published.body.id);
      assert.equal((await call(owner, "POST", `/lists/${id}/approve`, {})).status, 204);
      const uid = String(((await call(author, "GET", "/lists/mine")).body.lists as { id: string; authorUid: string }[]).find((one) => one.id === id)?.authorUid);
      const feedTitle = async () => ((await call(guest, "GET", `/lists?author=${uid}`)).body.lists as { id: string; title: string }[]).find((one) => one.id === id)?.title;
      const mine = async () => ((await call(author, "GET", "/lists/mine")).body.lists as Record<string, unknown>[]).find((one) => one.id === id);
      const queued = async () => ((await call(owner, "GET", "/lists/admin/updates")).body.updates as Record<string, unknown>[]).find((one) => one.id === id);

      const suspicious = { ...body, title: "Update review smoke e2e-worth-a-look", baseRevision: 1 };
      const held = await call(author, "POST", `/lists/${id}`, suspicious);
      assert.equal(held.status, 200, JSON.stringify(held.body));
      assert.equal(held.body.updateUnderReview, true);
      assert.equal(held.body.revision, 2);
      const asGuest = await call(guest, "GET", `/lists/${id}`);
      assert.equal(asGuest.body.title, body.title, "everybody reads the approved list");
      assert.equal(asGuest.body.revision, 1);
      assert.equal(asGuest.body.updateUnderReview, undefined);
      assert.equal(await feedTitle(), body.title, "and the feed shows it");
      const asAuthor = await call(author, "GET", `/lists/${id}`);
      assert.equal(asAuthor.body.title, suspicious.title, "its author reads the waiting Update");
      assert.equal(asAuthor.body.updateUnderReview, true);
      assert.equal(asAuthor.body.revision, 2);
      assert.equal((await mine())?.title, suspicious.title);
      assert.equal((await mine())?.updateUnderReview, true);
      const resent = await call(author, "POST", `/lists/${id}`, suspicious);
      assert.equal(resent.status, 200, JSON.stringify(resent.body));
      assert.equal(resent.body.updateUnderReview, true, "the same Update sent again is the one waiting");
      assert.equal(resent.body.revision, 2);

      assert.equal((await call(author, "GET", "/lists/admin/updates")).status, 403);
      assert.equal((await call(author, "POST", `/lists/admin/updates/${id}/approve`, {})).status, 403);
      const row = await queued();
      assert.equal((row?.before as { title?: string } | undefined)?.title, body.title);
      assert.equal((row?.after as { title?: string } | undefined)?.title, suspicious.title);
      assert.deepEqual((row?.why as { words?: unknown } | undefined)?.words, { sexual: 0.7 });
      assert.ok(Number((await call(owner, "GET", "/lists/admin/counts")).body.updatesAwaiting) >= 1);
      const both = await call(owner, "GET", `/lists/admin/updates/${id}`);
      assert.equal(both.status, 200, JSON.stringify(both.body));
      assert.equal((both.body.after as { items: unknown[] }).items.length, 2);
      assert.equal((both.body.before as { revision: number }).revision, 1);

      const second = await call(author, "POST", `/lists/${id}`, { ...suspicious, title: "Update review smoke again e2e-worth-a-look", baseRevision: 2 });
      assert.equal(second.status, 200, JSON.stringify(second.body));
      assert.equal(second.body.revision, 3, "a newer Update replaces the waiting one");
      assert.equal(((await queued())?.after as { title?: string } | undefined)?.title, "Update review smoke again e2e-worth-a-look");
      const stale = await call(owner, "POST", `/lists/admin/updates/${id}/refuse`, { reason: "Not this title", revision: 2 });
      assert.equal(stale.status, 409, JSON.stringify(stale.body));
      assert.equal(stale.body.code, "UPDATE_CHANGED");
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/refuse`, { reason: "  " })).status, 400);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/refuse`, { reason: "Not this title", revision: 3 })).status, 204);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/refuse`, { reason: "Not this title" })).status, 204, "a second click does nothing");
      assert.equal((await call(guest, "GET", `/lists/${id}`)).body.title, body.title);
      const refused = await call(author, "GET", `/lists/${id}`);
      assert.equal(refused.body.title, body.title, "refused, its author reads the approved list too");
      assert.equal((refused.body.updateRefused as { reason?: string } | undefined)?.reason, "Not this title");
      assert.equal(refused.body.updateUnderReview, undefined);
      assert.equal(await queued(), undefined);

      const clean = await call(author, "POST", `/lists/${id}`, { ...body, title: "Update review smoke, clean", baseRevision: 3 });
      assert.equal(clean.status, 200, JSON.stringify(clean.body));
      assert.equal(clean.body.updateUnderReview, undefined, "a clean Update read at the refused revision goes out at once");
      assert.equal(clean.body.revision, 4);
      assert.equal(await feedTitle(), "Update review smoke, clean");
      assert.equal((await call(author, "GET", `/lists/${id}`)).body.updateRefused, undefined);

      const third = await call(author, "POST", `/lists/${id}`, { ...suspicious, baseRevision: 4 });
      assert.equal(third.body.updateUnderReview, true, JSON.stringify(third.body));
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/approve`, { revision: third.body.revision })).status, 204);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/approve`, {})).status, 204, "a second click does nothing");
      const approved = await call(guest, "GET", `/lists/${id}`);
      assert.equal(approved.body.title, suspicious.title, "approved, everybody reads it");
      assert.equal(approved.body.revision, third.body.revision);
      assert.equal(await feedTitle(), suspicious.title);
      assert.equal((await mine())?.updateUnderReview, undefined);

      await config.set({ on: false });
      const off = await call(author, "POST", `/lists/${id}`, { ...suspicious, title: "Update review smoke off e2e-worth-a-look", baseRevision: approved.body.revision });
      assert.equal(off.status, 200, JSON.stringify(off.body));
      assert.equal(off.body.updateUnderReview, undefined, "with the switch off Updates go out at once");
      await config.set({ on: true });
      const staffList = await call(owner, "POST", "/lists", { ...body, title: "Owner's update review list" });
      assert.equal(staffList.status, 201, JSON.stringify(staffList.body));
      const staffUpdate = await call(owner, "POST", `/lists/${staffList.body.id}`, { ...suspicious, title: "Owner's e2e-worth-a-look", baseRevision: 1 });
      assert.equal(staffUpdate.status, 200, JSON.stringify(staffUpdate.body));
      assert.equal(staffUpdate.body.updateUnderReview, undefined, "staff are never held");

      assert.equal((await call(owner, "DELETE", `/lists/${staffList.body.id}`)).status, 204);
      assert.equal((await call(author, "DELETE", `/lists/${id}`)).status, 204);
    } finally {
      await config.delete();
    }
  });

  it("lets no cache keep an answer, a missing board and a refusal included (22.11.2026)", async () => {
    const guest = (await identity("signUp", {})).idToken;
    const asks: [string, string, string | null][] = [
      ["GET", `/boards/never-${Date.now().toString(36)}`, guest],
      ["GET", "/boards", guest],
      ["GET", "/boards", null],
      ["POST", "/lists", guest],
      ["GET", "/lists/sections", guest],
    ];
    for (const [method, path, token] of asks) {
      const reply = await fetch(`${FUNCTIONS}${path}`, { method, headers: token === null ? {} : { Authorization: `Bearer ${token}` } });
      await reply.arrayBuffer();
      assert.equal(reply.headers.get("cache-control"), "no-store", `${method} ${path} answered ${reply.status}`);
    }
  });

  it("shows a person's new list in the row above Popular, and leaves a thin one out (23.11.2026)", async () => {
    const author = await newAuthor("fresh");
    const poster = (n: number) => `https://image.tmdb.org/t/p/w500/fresh${n}.jpg`;
    const items = Array.from({ length: 8 }, (_, n) => ({ title: `Film ${n}`, imageUrl: poster(n), tierIndex: 0 }));
    const full = await call(author, "POST", "/lists", { title: "Fresh full list", category: "film_tv", tiers: [TIER], items, coverImageUrl: poster(0) });
    assert.equal(full.status, 201, JSON.stringify(full.body));
    const thin = await call(author, "POST", "/lists", { title: "Fresh thin list", category: "film_tv", tiers: [TIER], items: items.slice(0, 3), coverImageUrl: poster(0) });
    assert.equal(thin.status, 201, JSON.stringify(thin.body));
    const reply = await fetch(`${FUNCTIONS}/lists?fresh=1`, { headers: { Authorization: `Bearer ${guest}` } });
    const body = (await reply.json()) as { lists: { id: string }[]; nextCursor?: unknown };
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get("cache-control"), "no-store");
    const ids = body.lists.map((list) => list.id);
    assert.ok(ids.includes(full.body.id as string), JSON.stringify(ids));
    assert.ok(!ids.includes(thin.body.id as string));
    assert.equal("nextCursor" in body, false);
    // Popular still pages, now with ties newest first.
    const popular = await call(guest, "GET", "/lists?sort=popular");
    assert.equal(popular.status, 200);
  });

  it("answers a guest without App Check, and refuses it a publication", async () => {
    assert.deepEqual((await call(guest, "GET", "/boards")).body, { boards: [], next: null });
    const refused = await call(guest, "POST", "/lists", { title: "x" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, "NOT_SIGNED_IN");
  });

  it("publishes a board once, and answers its second publication with the first list", async () => {
    const kept = await call(token, "POST", "/lists/pictures/keep", { url: "https://example.invalid/a.png" });
    assert.equal(kept.status, 200);
    const board = `board-${Date.now().toString(36)}`;
    const body = {
      title: "End to end smoke list",
      category: "film_tv",
      tiers: [TIER],
      items: [{ title: "First card", tierIndex: 0 }, { title: "", pictureId: kept.body.pictureId, tierIndex: 0 }],
      boardUid: board,
    };
    const first = await call(token, "POST", "/lists", body);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const again = await call(token, "POST", "/lists/lists", body);
    assert.deepEqual(again, { status: 200, body: { id: first.body.id, topicId: null, existing: true, revision: 1 } });

    const list = await call(token, "GET", `/lists/${first.body.id}`);
    assert.equal(list.status, 200);
    assert.match(String((list.body.items as { imageUrl: string }[])[1].imageUrl), /published%2F/);
    const mine = await call(token, "GET", "/lists/lists/mine");
    assert.equal((mine.body.lists as { boardUid?: string }[])[0].boardUid, board);
  });

  it("takes an unchanged own photograph's copy again on an Update, and copies a replaced one anew (26.11.2026)", async () => {
    const author = await newAuthor("reuse");
    const uid = (JSON.parse(Buffer.from(author.split(".")[1], "base64url").toString("utf8")) as { user_id: string }).user_id;
    const bucket = getStorage(initializeApp({ projectId: PROJECT }, "smoke-reuse-own")).bucket(`${PROJECT}.appspot.com`);
    const pictureId = `own-${Date.now().toString(36)}`;
    const photo = bucket.file(`users/${uid}/pictures/${pictureId}`);
    await photo.save(blankPng(400, 400), { contentType: "image/png", resumable: false });
    const body = { title: "Own photograph, kept", category: "film_tv", tiers: [TIER], items: [{ title: "Mine", pictureId, tierIndex: 0 }] };
    const first = await call(author, "POST", "/lists", body);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const shown = async () => String(((await call(author, "GET", `/lists/${first.body.id}`)).body.items as { imageUrl: string }[])[0].imageUrl);
    const before = await shown();
    const updated = await call(author, "POST", `/lists/${first.body.id}`, { ...body, title: "Own photograph, kept again", baseRevision: 1 });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal(await shown(), before, "the same photograph keeps its copy");
    await photo.save(blankPng(500, 500), { contentType: "image/png", resumable: false });
    // Since 14.12.2026: the same board, its photo replaced in its folder, is not «unchanged».
    const replaced = await call(author, "POST", `/lists/${first.body.id}`, { ...body, title: "Own photograph, kept again", baseRevision: updated.body.revision });
    assert.deepEqual([replaced.status, replaced.body.outcome], [200, "updated"], JSON.stringify(replaced.body));
    assert.notEqual(await shown(), before, "a replaced photograph is copied again");
  });

  it("answers an Update before its credits and retiring, which the queue then does; the same Update sent again is answered as written (26.11.2026)", async () => {
    const author = await newAuthor("after");
    const uid = (JSON.parse(Buffer.from(author.split(".")[1], "base64url").toString("utf8")) as { user_id: string }).user_id;
    const app = initializeApp({ projectId: PROJECT }, "smoke-publish-after");
    const photo = getStorage(app).bucket(`${PROJECT}.appspot.com`).file(`users/${uid}/pictures/after-${Date.now().toString(36)}`);
    await photo.save(blankPng(400, 400), { contentType: "image/png", resumable: false });
    const pictureId = photo.name.split("/").pop()!;
    const body = { title: "Updated in the background", category: "film_tv", tiers: [TIER], items: [{ title: "Mine", pictureId, tierIndex: 0 }] };
    const first = await call(author, "POST", "/lists", body);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const update = { ...body, title: "Updated in the background, again", baseRevision: first.body.revision };
    const updated = await call(author, "POST", `/lists/${first.body.id}`, update);
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    const job = getFirestore(app).collection("publishAfterJobs").doc(`${first.body.id}_${updated.body.revision}`);
    const until = Date.now() + 20_000;
    while ((await job.get()).exists && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal((await job.get()).exists, false, "the queue did the job and removed it");
    const again = await call(author, "POST", `/lists/${first.body.id}`, update);
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.revision, updated.body.revision, "nothing written again");
    const other = await call(author, "POST", `/lists/${first.body.id}`, { ...update, title: "Something else" });
    assert.equal(other.status, 409, "a different Update read at the old revision is still refused");
  });

  it("writes nothing of an account erased after its sign-in was checked: a new list, an Update, a ranking, and their copies (Codex audit B01, 03.12.2026)", async () => {
    const app = initializeApp({ projectId: PROJECT }, "smoke-erased-during-write");
    const db = getFirestore(app);
    const bucket = getStorage(app).bucket(`${PROJECT}.appspot.com`);
    const uidOf = (token: string) => (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { user_id: string }).user_id;
    const copiesOf = async (pictureId: string) => (await bucket.getFiles({ prefix: "published/" }))[0].map((file) => file.name).filter((name) => name.includes(`/${pictureId}`));
    const keep = async (token: string, name: string) => {
      const kept = await call(token, "POST", "/lists/pictures/keep", { url: `https://example.invalid/${name}.png` });
      assert.equal(kept.status, 200, JSON.stringify(kept));
      return String(kept.body.pictureId);
    };
    const erased = (answer: { status: number; body: Record<string, unknown> }) => assert.deepEqual([answer.status, answer.body.code], [401, "ACCOUNT_ERASED"], JSON.stringify(answer));

    // A new list: refused in its write, nothing stored, its copy gone; asked again, refused at the door.
    const newcomer = await newAuthor("erased-new");
    const newPhoto = await keep(newcomer, "erased-new");
    const newBody = { title: `New list ${E2E_ERASED_DURING_WRITE}`, category: "film_tv", tiers: [TIER], items: [{ title: "Photo", pictureId: newPhoto, tierIndex: 0 }] };
    erased(await call(newcomer, "POST", "/lists", newBody));
    assert.equal((await db.collection("publishedLists").where("authorUid", "==", uidOf(newcomer)).get()).size, 0);
    assert.deepEqual(await copiesOf(newPhoto), []);
    erased(await call(newcomer, "POST", "/lists", { ...newBody, title: "New list, again" }));
    assert.equal((await db.collection("publishedLists").where("authorUid", "==", uidOf(newcomer)).get()).size, 0);

    // An Update of a list already there: the list stays as it was, the Update's copy is gone.
    const updater = await newAuthor("erased-update");
    const listBody = { title: "Listed before the erasure", category: "film_tv", tiers: [TIER], items: [{ title: "Typed", tierIndex: 0 }] };
    const listed = await call(updater, "POST", "/lists", listBody);
    assert.equal(listed.status, 201, JSON.stringify(listed));
    const updatePhoto = await keep(updater, "erased-update");
    erased(await call(updater, "POST", `/lists/${listed.body.id}`, { ...listBody, title: `Updated ${E2E_ERASED_DURING_WRITE}`, items: [{ title: "Photo", pictureId: updatePhoto, tierIndex: 0 }], baseRevision: listed.body.revision }));
    const after = (await db.collection("publishedLists").doc(String(listed.body.id)).get()).data() ?? {};
    assert.deepEqual([after.title, after.revision], [listBody.title, listed.body.revision]);
    assert.equal((await db.collection("pendingUpdates").doc(String(listed.body.id)).get()).exists, false);
    assert.deepEqual(await copiesOf(updatePhoto), []);

    // A ranking with a card of the reader's own: no ranking, no count, no folder.
    const source = await call(await newAuthor("erased-source"), "POST", "/lists", { title: "Somebody else's list", category: "film_tv", tiers: [TIER], items: [{ title: "One", tierIndex: 0 }] });
    assert.equal(source.status, 201, JSON.stringify(source));
    const reader = await newAuthor("erased-reader");
    const addedPhoto = await keep(reader, "erased-ranking");
    erased(await call(reader, "PUT", `/lists/${source.body.id}/rankings/mine`, { tierLabels: ["S"], rows: [[0, 1]], addedCards: [{ title: `Added ${E2E_ERASED_DURING_WRITE}`, pictureId: addedPhoto }] }));
    assert.equal((await db.collection("rankings").doc(`${source.body.id}_${uidOf(reader)}`).get()).exists, false);
    assert.equal(((await db.collection("publishedLists").doc(String(source.body.id)).get()).data() ?? {}).rankingCount, 0);
    assert.deepEqual((await bucket.getFiles({ prefix: `published/ranking-${source.body.id}_${uidOf(reader)}/` }))[0].map((file) => file.name), []);

    // An unchanged copy published as a ranking (QA Д1, 03.12.2026): no ranking, no count, no face.
    const copied = { title: "Copied as it is", category: "film_tv", tiers: [TIER], items: [{ title: "One", tierIndex: null }] };
    const copiedSource = await call(await newAuthor("erased-copied"), "POST", "/lists", copied);
    assert.equal(copiedSource.status, 201, JSON.stringify(copiedSource));
    const copier = await newAuthor("erased-copier");
    const sourceVersion = Number((await call(copier, "GET", `/lists/${copiedSource.body.id}`)).body.updatedAt);
    await db.collection(E2E_ERASE_DURING_WRITE_MARKS).doc(uidOf(copier)).set({ at: FieldValue.serverTimestamp() });
    erased(await call(copier, "POST", "/lists", { ...copied, items: [{ title: "One", tierIndex: 0 }], takenFrom: copiedSource.body.id, sourceVersion }));
    assert.equal((await db.collection("rankings").doc(`${copiedSource.body.id}_${uidOf(copier)}`).get()).exists, false);
    assert.equal(((await db.collection("publishedLists").doc(String(copiedSource.body.id)).get()).data() ?? {}).rankingCount, 0);
    assert.deepEqual((await bucket.getFiles({ prefix: `avatars/${uidOf(copier)}/` }))[0].map((file) => file.name), []);
  });

  it("counts a publication and its removal in its section at once, not after the counts' ten minutes", async () => {
    // Books: no other e2e file publishes there, and they run beside this one.
    const author = await newAuthor("counted");
    const books = async () => ((await call(author, "GET", "/lists/sections")).body.sections as { id: string; listCount: number }[]).find((one) => one.id === "books")!.listCount;
    const before = await books();
    const published = await call(author, "POST", "/lists", { title: "Counted at once", category: "books", tiers: [TIER], items: [{ title: "A book", tierIndex: 0 }] });
    assert.equal(published.status, 201, JSON.stringify(published.body));
    assert.equal(await books(), before + 1);
    assert.equal((await call(author, "DELETE", `/lists/${published.body.id}`)).status, 204);
    assert.equal(await books(), before);
  });

  it("keeps a smart game through an older client's syncs, and every other board's game with it", async () => {
    const author = await newAuthor("smart");
    const stamp = Date.now().toString(36);
    const cards = ["c1", "c2", "c3", "c4"].map((uid, position) => ({ uid, tierUid: "t1", position, title: `Card ${uid}` }));
    const base = { title: "Smart board", tiers: [{ ...TIER, uid: "t1", position: 0 }], items: cards };
    const game = (kind: string) => ({ kind, count: 4, seed: 7, refine: false, ids: ["c1", "c2", "c3", "c4"], history: [[0, 1, 0], [2, 3, null]], round: 1, startedAt: Date.now() - 1000 });
    const smart = { ...game("smart"), tiers: 2 };
    const hill = game("hill");
    assert.equal((await call(author, "PUT", `/boards/smart-${stamp}`, { ...base, fingerprint: "smart-1", play: smart })).status, 200);
    assert.equal((await call(author, "PUT", `/boards/hill-${stamp}`, { ...base, fingerprint: "hill-1", play: hill })).status, 200);
    assert.deepEqual((await call(author, "GET", `/boards/smart-${stamp}`)).body.play, smart);
    // Android 521 and 530 keep a game they cannot play as raw JSON and send it back with their next edit unchanged.
    const edited = await call(author, "PUT", `/boards/smart-${stamp}`, { ...base, title: "Renamed on an old phone", fingerprint: "smart-2", basedOn: 1, play: smart });
    assert.equal(edited.body.revision, 2, JSON.stringify(edited.body));
    const after = await call(author, "GET", "/boards");
    assert.equal(after.status, 200);
    assert.deepEqual((await call(author, "GET", `/boards/smart-${stamp}`)).body.play, smart);
    assert.deepEqual((await call(author, "GET", `/boards/hill-${stamp}`)).body.play, hill);
    // A smart game without its tiers, and a kind nobody knows, are refused, not stored for clients to choke on.
    assert.equal((await call(author, "PUT", `/boards/smart-${stamp}`, { ...base, fingerprint: "smart-3", basedOn: 2, play: game("smart") })).status, 400);
    const unknown = await call(author, "PUT", `/boards/smart-${stamp}`, { ...base, fingerprint: "smart-3", basedOn: 2, play: game("elo") });
    assert.equal(unknown.status, 400, JSON.stringify(unknown.body));
  });

  it("keeps Place into and Quick sort with the board, through an older client that leaves the game out (23.12.2026)", async () => {
    const author = await newAuthor("play-into");
    const path = `/boards/into-${Date.now().toString(36)}`;
    const cards = ["c1", "c2", "c3", "c4"].map((uid, position) => ({ uid, tierUid: "t1", position, title: `Card ${uid}` }));
    const base = { title: "Placed board", tiers: ["t1", "t2"].map((uid, position) => ({ ...TIER, uid, position })), items: cards };
    const game = { count: 4, seed: 7, refine: false, ids: ["c1", "c2", "c3", "c4"], round: 0, startedAt: Date.now() - 1000 };
    const smart = { ...game, kind: "smart", history: [[0, 1, 0]], tiers: 3, into: ["t1", "t2"], leaveRest: true };
    const quick = { ...game, kind: "quick", history: [], sorted: [0, -1, 1], tiers: 2, into: ["t1", "t2"] };
    assert.equal((await call(author, "PUT", path, { ...base, fingerprint: "into-1", play: smart })).status, 200);
    assert.deepEqual((await call(author, "GET", path)).body.play, smart);
    assert.equal((await call(author, "PUT", path, { ...base, fingerprint: "into-2", basedOn: 1, play: quick })).status, 200);
    assert.equal((await call(author, "PUT", path, { ...base, title: "Renamed on an old phone", fingerprint: "into-3", basedOn: 2 })).status, 200);
    const kept = await call(author, "GET", path);
    assert.deepEqual([kept.body.title, kept.body.play], ["Renamed on an old phone", quick]);
    assert.equal((await call(author, "PUT", path, { ...base, fingerprint: "into-4", basedOn: 3, play: { ...quick, into: undefined } })).status, 400);
    assert.equal((await call(author, "PUT", path, { ...base, fingerprint: "into-5", basedOn: 3, play: null })).status, 200);
    assert.equal((await call(author, "GET", path)).body.play, undefined);
  });

  it("takes a picture by its link with the page it was found on, for an account and never a guest, and the house must name the page", async () => {
    const url = `https://example.invalid/linked-${Date.now().toString(36)}.png`;
    const page = "https://example.com/found-here";
    const author = await newAuthor("linked");
    assert.deepEqual((await call(guest, "POST", "/lists/pictures/link", { url })).status, 403);
    assert.equal((await call(author, "POST", "/lists/pictures/link", { url, link: "http://example.com/page" })).body.code, "BAD_LINK");
    assert.equal((await call(author, "POST", "/lists/pictures/link", {})).status, 400);

    const linked = await call(author, "POST", "/lists/pictures/link", { url, link: page, credit: " Jane  Doe " });
    assert.equal(linked.status, 200, JSON.stringify(linked.body));
    assert.deepEqual(linked.body.attribution, { source: "web", link: page });
    assert.equal(linked.body.credit, "Jane Doe");
    const resetsAt = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`) + 86_400_000;
    assert.deepEqual(linked.body.quota, { left: 399, limit: 400, resetsAt });
    const again = await call(author, "POST", "/lists/pictures/link", { url });
    assert.equal(again.body.pictureId, linked.body.pictureId);
    assert.equal((again.body.quota as { left: number }).left, 399);
    const poster = "https://image.tmdb.org/t/p/w500/linked.jpg";
    assert.deepEqual((await call(author, "POST", "/lists/pictures/link", { url: poster })).body, { imageUrl: poster, attribution: { source: "tmdb" }, quota: { left: 399, limit: 400, resetsAt } });
    assert.deepEqual((await call(author, "GET", "/lists/pictures/link")).body, { quota: { left: 399, limit: 400, resetsAt } });
    assert.equal((await call(guest, "GET", "/lists/pictures/link")).status, 403);

    const card = { title: "Found", pictureId: linked.body.pictureId, tierIndex: 0, credit: "Jane Doe", attribution: { source: "web", link: page } };
    const published = await call(author, "POST", "/lists", { title: "Linked picture smoke", category: "film_tv", tiers: [TIER], items: [card] });
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const item = ((await call(author, "GET", `/lists/${published.body.id}`)).body.items as { imageUrl: string; attribution?: unknown; credit?: string }[])[0];
    assert.match(item.imageUrl, /published%2F/);
    assert.deepEqual(item.attribution, { source: "web", link: page });
    assert.equal(item.credit, "Jane Doe");

    const owner = await ownerToken();
    const houseLinked = await call(owner, "POST", "/lists/pictures/link", { url: `${url}?house` });
    assert.equal(houseLinked.status, 200, JSON.stringify(houseLinked.body));
    const house = (link?: string) => call(owner, "POST", "/lists/editorial", {
      title: "Linked picture house smoke", category: "film_tv", tiers: [TIER],
      items: [{ title: "Poster", imageUrl: poster, tierIndex: 0 }, { title: "Found", pictureId: houseLinked.body.pictureId, tierIndex: 0, attribution: { source: "web", ...(link ? { link } : {}) } }],
    });
    assert.deepEqual((await house()).body.code, "PICTURE_LINK_NEEDED");
    assert.equal((await house()).body.itemIndex, 1);
    const named = await house(page);
    assert.equal(named.status, 201, JSON.stringify(named.body));

    // The house's editor may credit a picture and the cover themself; a credit needs a licence we know.
    const credit = { source: "web", manual: true, author: "Jane Doe", license: "cc by-sa 4.0", link: page };
    const credited = (items: unknown[], coverAttribution?: unknown) => call(owner, "POST", "/lists/editorial", {
      title: "Credited house smoke", category: "film_tv", tiers: [TIER], coverImageUrl: poster, ...(coverAttribution ? { coverAttribution } : {}), items,
    });
    const refused = await credited([{ title: "Found", pictureId: houseLinked.body.pictureId, tierIndex: 0, attribution: { ...credit, license: undefined } }]);
    assert.equal(refused.status, 400, JSON.stringify(refused.body));
    assert.deepEqual([refused.body.code, refused.body.reason, refused.body.itemIndex], ["BAD_ATTRIBUTION", "NO_LICENSE", 0]);
    const badCover = await credited([{ title: "Poster", imageUrl: poster, tierIndex: 0 }], { manual: true, license: "All Rights Reserved", link: page });
    assert.deepEqual([badCover.body.code, badCover.body.reason, badCover.body.cover], ["BAD_ATTRIBUTION", "UNKNOWN_LICENSE", true]);
    const kept = await credited(
      [{ title: "Found", pictureId: houseLinked.body.pictureId, tierIndex: 0, attribution: credit }, { title: "Poster", imageUrl: poster, tierIndex: 0 }],
      { manual: true, license: "Used with permission", link: "https://www.themoviedb.org/movie/603" },
    );
    assert.equal(kept.status, 201, JSON.stringify(kept.body));
    const shown = (await call(owner, "GET", `/lists/${kept.body.id}`)).body;
    const [found, plain] = shown.items as { imageUrl: string; attribution?: unknown }[];
    assert.match(found!.imageUrl, /published%2F/);
    assert.deepEqual(found!.attribution, { source: "web", author: "Jane Doe", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", link: page, manual: true });
    assert.deepEqual(plain!.attribution, { source: "tmdb" });
    assert.deepEqual(shown.coverAttribution, { license: "Used with permission", link: "https://www.themoviedb.org/movie/603", manual: true });

    // Anybody else's credit is not read: their picture carries only the page it was found on.
    const ordinary = await call(author, "POST", "/lists", { title: "Credited by a person", category: "film_tv", tiers: [TIER], items: [{ ...card, attribution: credit }], coverAttribution: credit });
    assert.equal(ordinary.status, 201, JSON.stringify(ordinary.body));
    const theirs = (await call(author, "GET", `/lists/${ordinary.body.id}`)).body;
    assert.deepEqual((theirs.items as { attribution?: unknown }[])[0]!.attribution, { source: "web", link: page });
    assert.equal(theirs.coverAttribution, undefined);
  });

  it("credits each card's picture, copies an open photo and keeps its catalogue address, and leaves a poster where it is", async () => {
    const photo = "https://inaturalist-open-data.s3.amazonaws.com/photos/82354387/large.jpeg";
    const poster = "https://image.tmdb.org/t/p/w500/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg";
    const body = {
      title: "End to end attribution",
      category: "film_tv",
      tiers: [TIER],
      items: [
        { title: "Lion", imageUrl: photo, credit: "(c) Douglas Goldman, some rights reserved (CC BY-SA)", tierIndex: 0 },
        { title: "The Matrix", imageUrl: poster, attribution: { source: "tmdb", link: "https://www.themoviedb.org/movie/603", author: "ignored" }, tierIndex: 0 },
      ],
    };
    const published = await call(token, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const list = await call(token, "GET", `/lists/${published.body.id}`);
    const [lion, matrix] = list.body.items as { imageUrl: string; credit?: string; attribution?: Record<string, string> }[];
    assert.match(lion.imageUrl, new RegExp(`published%2F${published.body.id}%2Fw-[0-9a-f]{32}`));
    assert.equal(lion.credit, "(c) Douglas Goldman, some rights reserved (CC BY-SA)");
    assert.deepEqual(lion.attribution, {
      source: "inaturalist",
      author: "Douglas Goldman",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      link: "https://www.inaturalist.org/photos/82354387",
      originalUrl: photo,
    });
    assert.equal(matrix.imageUrl, poster);
    assert.deepEqual(matrix.attribution, { source: "tmdb", link: "https://www.themoviedb.org/movie/603", id: "tmdb:movie:603" });

    // Published again as the client got it back, the copy and its attribution stay; nothing is copied anew.
    const again = await call(token, "POST", `/lists/${published.body.id}`, { ...body, items: list.body.items });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    const after = (await call(token, "GET", `/lists/${published.body.id}`)).body.items as { imageUrl: string; attribution?: Record<string, string> }[];
    assert.equal(after[0].attribution?.originalUrl, photo);
    assert.equal(after[0].attribution?.author, "Douglas Goldman");
    assert.match(after[0].imageUrl, /w-[0-9a-f]{32}/);
  });

  it("publishes a house list only once every licensed catalogue picture is our copy, and anybody else's as before", async () => {
    const owner = await ownerToken();
    const card = { title: "Uncopied", imageUrl: E2E_NOT_COPIED_PHOTO, credit: "(c) Jane Doe, some rights reserved (CC BY)", tierIndex: 0 };
    const body = { title: "House picture not copied", category: "film_tv", tiers: [TIER], items: [card] };
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-not-copied")).collection("publishedLists");
    const before = (await lists.where("authorUid", "==", "tyl-editorial").count().get()).data().count;
    const refused = await call(owner, "POST", "/lists/editorial", body);
    assert.equal(refused.status, 503, JSON.stringify(refused.body));
    assert.equal(refused.body.code, "PICTURES_NOT_COPIED");
    assert.deepEqual(refused.body.imageUrls, [E2E_NOT_COPIED_PHOTO]);
    assert.ok(Number(refused.body.retryAt) > Date.now());
    assert.equal((await lists.where("authorUid", "==", "tyl-editorial").count().get()).data().count, before);

    const theirs = await call(token, "POST", "/lists", { ...body, title: "Person's picture not copied" });
    assert.equal(theirs.status, 201, JSON.stringify(theirs.body));
    assert.equal(((await call(token, "GET", `/lists/${theirs.body.id}`)).body.items as { imageUrl: string }[])[0]!.imageUrl, E2E_NOT_COPIED_PHOTO);
  });

  it("copies the catalogues switched on in config/pictureCopies: a house list's cards and cover", async () => {
    const owner = await ownerToken();
    const poster = "https://image.tmdb.org/t/p/w500/copySwitchSmoke.jpg";
    const switches = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-copy-switch")).doc("config/pictureCopies");
    await switches.set({ sources: { tmdb: true } });
    try {
      const published = await call(owner, "POST", "/lists/editorial", {
        title: "Copied poster house smoke", category: "film_tv", tiers: [TIER], coverImageUrl: poster,
        items: [{ title: "Poster", imageUrl: poster, attribution: { source: "tmdb", link: "https://www.themoviedb.org/movie/603" }, tierIndex: 0 }],
      });
      assert.equal(published.status, 201, JSON.stringify(published.body));
      const shown = (await call(owner, "GET", `/lists/${published.body.id}`)).body;
      const card = (shown.items as { imageUrl: string; attribution?: Record<string, string> }[])[0]!;
      assert.match(card.imageUrl, new RegExp(`published%2F${published.body.id}%2Fw-[0-9a-f]{32}`));
      assert.equal(card.attribution?.originalUrl, poster);
      assert.equal(card.attribution?.source, "tmdb");
      assert.equal(shown.coverImageUrl, card.imageUrl);
      // The copy's file says what it was copied from, and when: how a catalogue's copies are fetched again or undone.
      const path = decodeURIComponent(card.imageUrl.split("/o/")[1]!.split("?")[0]!);
      const bucketName = card.imageUrl.split("/v0/b/")[1]!.split("/")[0]!;
      const [meta] = await getStorage(initializeApp({ projectId: PROJECT }, "smoke-copy-meta")).bucket(bucketName).file(path).getMetadata();
      const custom = meta.metadata as Record<string, string>;
      assert.deepEqual([custom.originalUrl, custom.source], [poster, "tmdb"]);
      assert.ok(Math.abs(Number(custom.copiedAt) - Date.now()) < 120_000);
    } finally {
      await switches.delete();
    }
  });

  it("makes a topic with its translations in one call, found by any of them", async () => {
    const owner = await ownerToken();
    const name = `Hand-drawn films ${Date.now().toString(36)}`;
    const made = await call(owner, "POST", "/lists/topics", { name, section: "anime", names: { uk: "Мальовані фільми", de: "Handgezeichnete Filme", fr: "" } });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.deepEqual(made.body.names, { uk: "Мальовані фільми", de: "Handgezeichnete Filme" });
    const found = await call(owner, "GET", `/lists/topics?q=${encodeURIComponent("Handgezeichnete")}`);
    assert.ok((found.body.topics as { id: string }[]).some((topic) => topic.id === made.body.id), JSON.stringify(found.body));
    const refused = await call(owner, "POST", "/lists/topics", { name: `${name} 2`, section: "anime", names: { xx: "Nope" } });
    assert.deepEqual([refused.status, refused.body.code, refused.body.detail], [400, "INVALID", "names"]);
    // An edit of one language keeps the others; an empty one takes its language away.
    const german = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { names: { de: "Gezeichnete Filme" } });
    assert.deepEqual([german.status, german.body.names], [200, { uk: "Мальовані фільми", de: "Gezeichnete Filme" }]);
    const noGerman = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { names: { de: "" } });
    assert.deepEqual(noGerman.body.names, { uk: "Мальовані фільми" });
  });

  it("finds a list by its topic's name, after the lists titled so, and by the topic's new name (31.12.2026)", async () => {
    const owner = await ownerToken();
    const stamp = Date.now().toString(36);
    const word = `Quux${stamp}`;
    const topic = await call(owner, "POST", "/lists/topics", { name: word, section: "anime", names: { uk: `Ю${stamp}` } });
    assert.equal(topic.status, 201, JSON.stringify(topic.body));
    const publish = async (title: string, more: Record<string, unknown>) => {
      const imageUrl = "https://image.tmdb.org/t/p/w500/topicSearchSmoke.jpg";
      const made = await call(owner, "POST", "/lists/editorial", {
        title, category: "anime", tiers: [TIER], coverImageUrl: imageUrl,
        items: [{ title: "Card", imageUrl, attribution: { source: "tmdb", link: "https://www.themoviedb.org/movie/603" }, tierIndex: 0 }], ...more,
      });
      assert.equal(made.status, 201, JSON.stringify(made.body));
      return made.body.id as string;
    };
    const inTopic = await publish("Every film there is", { topicId: topic.body.id });
    const titled = await publish(`${word} and others`, {});
    const found = async (q: string, more = "") => {
      const answer = await call(owner, "GET", `/lists?q=${encodeURIComponent(q)}${more}`);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      return (answer.body.lists as { id: string }[]).map((list) => list.id);
    };
    assert.deepEqual(await found(word), [titled, inTopic]);
    assert.deepEqual(await found(`${word} film`), [inTopic]);
    assert.deepEqual(await found(`Ю${stamp}`), [inTopic]);
    assert.deepEqual(await found(word, `&after=${titled}`), [inTopic]);
    assert.deepEqual(await found(word, `&after=${inTopic}`), []);
    assert.deepEqual(await found(word, "&category=anime"), [titled, inTopic]);
    assert.deepEqual(await found(word, "&category=food"), []);
    const renamed = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { name: `Renamed ${stamp}` });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    assert.deepEqual(await found(word), [titled]);
    assert.deepEqual(await found(stamp), [inTopic]);
  });

  it("keeps a topic picture's credit while the picture stays", async () => {
    const owner = await ownerToken();
    const { owner: { uid } } = await seed();
    // A topic picture is at least 960 x 600, any shape since 17.12.2026: a black 960 x 600 PNG in the owner's own folder.
    const pictureId = `topic-${Date.now().toString(36)}`;
    await getStorage(initializeApp({ projectId: PROJECT }, "smoke-topic-picture")).bucket(`${PROJECT}.appspot.com`)
      .file(`users/${uid}/pictures/${pictureId}`).save(blankPng(960, 600), { contentType: "image/png", resumable: false });
    const kept = { body: { pictureId } };
    const credit = { author: "Jane Doe", license: "cc by-sa 4.0", link: "https://example.com/photos/1" };
    const name = `Credited topic ${Date.now().toString(36)}`;
    const bad = await call(owner, "POST", "/lists/topics", { name, section: "anime", pictureId: kept.body.pictureId, pictureAttribution: { ...credit, license: "All rights reserved" } });
    assert.deepEqual([bad.status, bad.body.code, bad.body.reason], [400, "BAD_ATTRIBUTION", "UNKNOWN_LICENSE"]);
    const made = await call(owner, "POST", "/lists/topics", { name, section: "anime", pictureId: kept.body.pictureId, pictureAttribution: credit });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.deepEqual(made.body.pictureAttribution, { author: "Jane Doe", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", link: "https://example.com/photos/1", manual: true });
    const renamed = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { names: { de: "Bewertetes Thema" } });
    assert.deepEqual(renamed.body.pictureAttribution, made.body.pictureAttribution);
    // A franchise's poster names no licence: credited to its title's catalogue page, kept as the catalogue's.
    const titled = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { pictureAttribution: { manual: true, author: "", license: "", link: "https://www.themoviedb.org/collection/10-star-wars-collection?language=ru" } });
    assert.equal(titled.status, 200, JSON.stringify(titled.body));
    assert.deepEqual(titled.body.pictureAttribution, { source: "tmdb", link: "https://www.themoviedb.org/collection/10" });
    const unlicensed = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { pictureAttribution: { link: "https://example.com/photos/2" } });
    assert.deepEqual([unlicensed.status, unlicensed.body.code, unlicensed.body.reason], [400, "BAD_ATTRIBUTION", "NO_LICENSE"]);
    const sentBack = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { names: { de: "Bewertetes Thema 2" }, pictureAttribution: titled.body.pictureAttribution });
    assert.deepEqual(sentBack.body.pictureAttribution, titled.body.pictureAttribution);
    const bare = await call(owner, "PATCH", `/lists/topics/${made.body.id}`, { pictureId: null });
    assert.deepEqual([bare.status, bare.body.pictureUrl, bare.body.pictureAttribution], [200, null, undefined]);
  });

  it("takes a proposed section's picture in any shape at least 960 x 600, with the part that shows (17.12.2026)", async () => {
    const author = await newAuthor("proposal-shape");
    const uid = String(JSON.parse(Buffer.from(author.split(".")[1]!, "base64url").toString()).user_id);
    const bucket = getStorage(initializeApp({ projectId: PROJECT }, "smoke-proposal-shape")).bucket(`${PROJECT}.appspot.com`);
    const upload = async (width: number, height: number) => {
      const pictureId = `proposal-${width}x${height}-${Date.now().toString(36)}`;
      await bucket.file(`users/${uid}/pictures/${pictureId}`).save(blankPng(width, height), { contentType: "image/png", resumable: false });
      return pictureId;
    };
    const name = `Square bites ${Date.now().toString(36)}`;
    const focus = { x: 0.3, y: 0.7, zoom: 1.5 };
    const low = await call(author, "POST", "/lists/sections/proposals", { name, fileUnder: "food", pictureId: await upload(1200, 599) });
    assert.deepEqual([low.status, low.body.code, low.body.detail], [400, "BAD_PICTURE", "too_small"], JSON.stringify(low.body));
    const outOfRange = await call(author, "POST", "/lists/sections/proposals", { name, fileUnder: "food", pictureId: await upload(1200, 1200), pictureFocus: { x: 2, y: 0.5 } });
    assert.deepEqual([outOfRange.status, outOfRange.body.code, outOfRange.body.detail], [400, "INVALID", "pictureFocus"], JSON.stringify(outOfRange.body));
    const square = await call(author, "POST", "/lists/sections/proposals", { name, fileUnder: "food", pictureId: await upload(1200, 1200), pictureFocus: focus });
    assert.equal(square.status, 201, JSON.stringify(square.body));
    assert.deepEqual(square.body.pictureFocus, focus);
  });

  it("keeps a board's star for every device, an old writer and a device behind included (23.11.2026)", async () => {
    const author = await newAuthor("star");
    const board = { title: "Starred board", fingerprint: "star-1", tiers: [{ ...TIER, uid: "tier-1", position: 0 }], items: [] };
    assert.equal((await call(author, "PUT", "/boards/starred", board)).status, 200);
    assert.equal("favouritedAt" in (await call(author, "GET", "/boards/starred")).body, false);
    const star = { favouritedAt: 1795500000000, favouriteChangedAt: 1795500000000 };
    const starred = await call(author, "PUT", "/boards/starred", { ...board, ...star, basedOn: 1 });
    assert.deepEqual(starred.body, { uid: "starred", revision: 2 });
    const full = (await call(author, "GET", "/boards/starred")).body;
    assert.deepEqual([full.favouritedAt, full.favouriteChangedAt, full.fingerprint], [star.favouritedAt, star.favouriteChangedAt, "star-1"]);
    const listed = ((await call(author, "GET", "/boards")).body.boards as Record<string, unknown>[]).find((one) => one.uid === "starred");
    assert.equal(listed?.favouritedAt, star.favouritedAt);
    // A client from before the star leaves it out and keeps it.
    assert.equal((await call(author, "PUT", "/boards/starred", { ...board, title: "Renamed by an old phone", fingerprint: "star-2", basedOn: 2 })).status, 200);
    assert.equal((await call(author, "GET", "/boards/starred")).body.favouritedAt, star.favouritedAt);
    // A device behind that unstars with the same content is told what is stored, not "already".
    const behind = await call(author, "PUT", "/boards/starred", { ...board, title: "Renamed by an old phone", fingerprint: "star-2", basedOn: 2, favouritedAt: null, favouriteChangedAt: 1795500100000 });
    assert.equal(behind.status, 409);
    assert.equal((behind.body.board as Record<string, unknown>).favouritedAt, star.favouritedAt);
    const unstarred = await call(author, "PUT", "/boards/starred", { ...board, title: "Renamed by an old phone", fingerprint: "star-2", basedOn: 3, favouritedAt: null, favouriteChangedAt: 1795500100000 });
    assert.equal(unstarred.status, 200);
    assert.equal((await call(author, "GET", "/boards/starred")).body.favouritedAt, null);
    const wrong = await call(author, "PUT", "/boards/starred", { ...board, basedOn: 4, favouritedAt: "today", favouriteChangedAt: 1 });
    assert.deepEqual([wrong.status, wrong.body.code], [400, "INVALID"]);
  });

  it("keeps which part of a cover shows on boards, lists, topics and sections, the centre when none", async () => {
    const focus = { x: 0.5, y: 0.2, zoom: 1.5 };
    const RANGE = "A focus is {x, y, zoom}: x and y from 0 to 1, zoom from 1 to 4";
    const author = await newAuthor("focus");
    const poster = "https://image.tmdb.org/t/p/w500/focusSmoke.jpg";
    const board = { title: "Focused board", fingerprint: "focus-1", coverImageUrl: poster, tiers: [{ ...TIER, uid: "tier-1", position: 0 }], items: [] };
    // Boards: kept as sent, refused out of range, kept for a writer from before that leaves it out, gone on null.
    assert.equal((await call(author, "PUT", "/boards/focused", { ...board, coverFocus: focus })).status, 200);
    assert.deepEqual((await call(author, "GET", "/boards/focused")).body.coverFocus, focus);
    const wide = await call(author, "PUT", "/boards/focused", { ...board, fingerprint: "focus-2", basedOn: 1, coverFocus: { x: 0.5, y: 0.5, zoom: 4.5 } });
    assert.deepEqual([wide.status, wide.body.code, wide.body.error], [400, "INVALID", `coverFocus: ${RANGE}`]);
    assert.equal((await call(author, "PUT", "/boards/focused", { ...board, title: "Renamed by an old phone", fingerprint: "focus-3", basedOn: 1 })).status, 200);
    assert.deepEqual((await call(author, "GET", "/boards/focused")).body.coverFocus, focus);
    assert.equal((await call(author, "PUT", "/boards/focused", { ...board, fingerprint: "focus-4", basedOn: 2, coverFocus: null })).status, 200);
    assert.equal("coverFocus" in (await call(author, "GET", "/boards/focused")).body, false);
    // Lists: told on the card and the page with the cover.
    const published = await call(author, "POST", "/lists", {
      title: "Focused list", category: "film_tv", tiers: [TIER], items: [{ title: "Arrival", imageUrl: poster }], coverImageUrl: poster, coverFocus: focus,
    });
    assert.equal(published.status, 201, JSON.stringify(published.body));
    assert.deepEqual((await call(author, "GET", `/lists/${published.body.id}`)).body.coverFocus, focus);
    const plain = await call(author, "POST", "/lists", { title: "Unfocused list", category: "film_tv", tiers: [TIER], items: [{ title: "Arrival", imageUrl: poster }], coverImageUrl: poster });
    assert.equal("coverFocus" in (await call(author, "GET", `/lists/${plain.body.id}`)).body, false);
    const badList = await call(author, "POST", "/lists", { title: "Bad focus", category: "film_tv", tiers: [TIER], items: [{ title: "Arrival" }], coverFocus: { x: -1, y: 0, zoom: 1 } });
    assert.deepEqual([badList.status, badList.body.code], [400, "INVALID"]);

    // Cards: the same field on a card's picture, kept for a writer that leaves it out.
    const cards = { title: "Focused cards", fingerprint: "cards-1", tiers: [{ ...TIER, uid: "tier-1", position: 0 }],
      items: [{ uid: "c1", tierUid: "tier-1", position: 0, title: "Arrival", imageUrl: poster, pictureFocus: focus }] };
    assert.equal((await call(author, "PUT", "/boards/focused-cards", cards)).status, 200);
    assert.deepEqual(((await call(author, "GET", "/boards/focused-cards")).body.items as { pictureFocus?: unknown }[])[0]?.pictureFocus, focus);
    const { pictureFocus: _left, ...oldCard } = cards.items[0]!;
    assert.equal((await call(author, "PUT", "/boards/focused-cards", { ...cards, fingerprint: "cards-2", basedOn: 1, items: [{ ...oldCard, title: "Arrival (2016)" }] })).status, 200);
    assert.deepEqual(((await call(author, "GET", "/boards/focused-cards")).body.items as { pictureFocus?: unknown }[])[0]?.pictureFocus, focus);
    const badCard = await call(author, "PUT", "/boards/focused-cards", { ...cards, fingerprint: "cards-3", basedOn: 2, items: [{ ...oldCard, pictureFocus: { x: 2, y: 0, zoom: 1 } }] });
    assert.deepEqual([badCard.status, badCard.body.code], [400, "INVALID"]);
    const cardList = await call(author, "POST", "/lists", { title: "Focused card list", category: "film_tv", tiers: [TIER], items: [{ title: "Arrival", imageUrl: poster, pictureFocus: focus }] });
    assert.equal(cardList.status, 201, JSON.stringify(cardList.body));
    assert.deepEqual(((await call(author, "GET", `/lists/${cardList.body.id}`)).body.items as { pictureFocus?: unknown }[])[0]?.pictureFocus, focus);
    // The feed's collage cells carry their cards' focus, one for one.
    assert.deepEqual((await call(author, "GET", `/lists/${cardList.body.id}`)).body.previewFocus, [focus]);

    // Topics and sections: staff set it with the picture; a new picture without one goes back to the centre.
    const owner = await ownerToken();
    const { owner: { uid } } = await seed();
    const bucket = getStorage(initializeApp({ projectId: PROJECT }, "smoke-focus-pictures")).bucket(`${PROJECT}.appspot.com`);
    const stamp = Date.now().toString(36);
    const [first, second, third, fourth] = ["a", "b", "c", "d"].map((letter) => `focus-${letter}-${stamp}`);
    for (const id of [first, second, third, fourth]) {
      await bucket.file(`users/${uid}/pictures/${id}`).save(blankPng(960, 600), { contentType: "image/png", resumable: false });
    }
    const badTopic = await call(owner, "POST", "/lists/topics", { name: `Bad focus ${stamp}`, section: "anime", pictureId: first, pictureFocus: { x: 0.5, y: 0.5 } });
    assert.deepEqual([badTopic.status, badTopic.body.code, badTopic.body.detail, badTopic.body.error], [400, "INVALID", "pictureFocus", RANGE]);
    const topic = await call(owner, "POST", "/lists/topics", { name: `Focused topic ${stamp}`, section: "anime", pictureId: first, pictureFocus: focus });
    assert.equal(topic.status, 201, JSON.stringify(topic.body));
    assert.deepEqual(topic.body.pictureFocus, focus);
    const moved = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { pictureFocus: { x: 0.3, y: 0.3, zoom: 1 } });
    assert.deepEqual([moved.status, moved.body.pictureFocus], [200, { x: 0.3, y: 0.3, zoom: 1 }]);
    const renamed = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { names: { de: "Fokussiert" } });
    assert.deepEqual(renamed.body.pictureFocus, { x: 0.3, y: 0.3, zoom: 1 });
    const repictured = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { pictureId: second });
    assert.deepEqual([repictured.status, repictured.body.pictureFocus], [200, undefined]);
    const together = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { pictureId: first, pictureFocus: focus });
    assert.deepEqual(together.body.pictureFocus, focus);
    const centred = await call(owner, "PATCH", `/lists/topics/${topic.body.id}`, { pictureFocus: null });
    assert.deepEqual([centred.status, centred.body.pictureFocus], [200, undefined]);

    const section = await call(owner, "POST", "/lists/sections", { name: `Focus ${stamp}`.slice(0, 24), icon: "movie", pictureId: third, pictureFocus: focus });
    assert.equal(section.status, 201, JSON.stringify(section.body));
    assert.deepEqual(section.body.pictureFocus, focus);
    const badSection = await call(owner, "PATCH", `/lists/sections/${section.body.id}`, { pictureFocus: { x: 0.5, y: 0.5, zoom: 0.5 } });
    assert.deepEqual([badSection.status, badSection.body.code, badSection.body.detail, badSection.body.error], [400, "INVALID", "pictureFocus", RANGE]);
    const sectionMoved = await call(owner, "PATCH", `/lists/sections/${section.body.id}`, { pictureFocus: { x: 0.7, y: 0.4, zoom: 2 } });
    assert.deepEqual([sectionMoved.status, sectionMoved.body.pictureFocus], [200, { x: 0.7, y: 0.4, zoom: 2 }]);
    const sectionRepictured = await call(owner, "PATCH", `/lists/sections/${section.body.id}`, { pictureId: fourth });
    assert.deepEqual([sectionRepictured.status, sectionRepictured.body.pictureFocus], [200, undefined]);
    // A section's translations are laid over the stored ones too.
    assert.equal((await call(owner, "PATCH", `/lists/sections/${section.body.id}`, { names: { uk: `Фокус ${stamp}` } })).status, 200);
    const sectionGerman = await call(owner, "PATCH", `/lists/sections/${section.body.id}`, { names: { de: `Fokus ${stamp}` } });
    assert.deepEqual([sectionGerman.status, sectionGerman.body.names], [200, { uk: `Фокус ${stamp}`, de: `Fokus ${stamp}` }]);
  });

  it("shows a board's catalogue pictures from one shared copy, the device's fingerprint and revision kept", async () => {
    const poster = "https://image.tmdb.org/t/p/w500/boardCopySmoke.jpg";
    const switches = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-board-copy")).doc("config/pictureCopies");
    await switches.set({ sources: { tmdb: true } });
    try {
      const id = `bc${Date.now().toString(36)}`;
      const board = {
        title: "Board with a poster", fingerprint: "fp-poster", tiers: [{ uid: "t1", position: 0, ...TIER }], coverImageUrl: poster,
        items: [{ uid: "i1", tierUid: "t1", position: 0, title: "Poster", imageUrl: poster, source: "TMDB", attribution: { source: "tmdb", id: "tmdb:movie:603" } }],
      };
      const written = await call(token, "PUT", `/boards/${id}`, board);
      assert.equal(written.status, 200, JSON.stringify(written.body));
      assert.equal(written.body.revision, 1);
      const shared = (written.body.copies as Record<string, string>)[poster]!;
      assert.match(shared, /published%2Fcatalogue%2Fw-[0-9a-f]{32}/);
      const stored = (await call(token, "GET", `/boards/${id}`)).body;
      const card = (stored.items as { imageUrl: string; attribution: Record<string, string> }[])[0]!;
      assert.deepEqual([card.imageUrl, card.attribution.originalUrl, card.attribution.id, stored.coverImageUrl], [shared, poster, "tmdb:movie:603", shared]);
      assert.equal(stored.fingerprint, "fp-poster");
      // The same board sent again is the same board; another board with the poster shows the same file.
      assert.deepEqual((await call(token, "PUT", `/boards/${id}`, { ...board, basedOn: 0 })).body, { uid: id, revision: 1 });
      const again = await call(token, "PUT", `/boards/${id}`, { ...board, title: "Renamed", fingerprint: "fp-renamed", basedOn: 1 });
      assert.deepEqual([again.body.revision, (again.body.copies as Record<string, string>)[poster]], [2, shared]);
      // A legacy writer's retry is the same board whether or not this write's copies came out as the first's
      // (the switch, the window, the allowance): the state it is judged by is what the device sent.
      const kept = `${id}k`;
      assert.equal((await call(token, "PUT", `/boards/${kept}`, { ...board, fingerprint: "fp-kept", coverFocus: { x: 0.2, y: 0.3, zoom: 1 } })).body.revision, 1);
      const legacy = { ...board, title: "Legacy rename", fingerprint: "fp-kept-renamed", basedOn: 1 };
      const renamed = await call(token, "PUT", `/boards/${kept}`, legacy);
      assert.equal(renamed.body.revision, 2, JSON.stringify(renamed.body));
      assert.match(String((await call(token, "GET", `/boards/${kept}`)).body.fingerprint), /^state-v1:/);
      await switches.set({ sources: { tmdb: false } });
      assert.deepEqual((await call(token, "PUT", `/boards/${kept}`, legacy)).body, { uid: kept, revision: 2 });
      await switches.set({ sources: { tmdb: true } });
      await call(token, "DELETE", `/boards/${kept}`);
      const other = await call(token, "PUT", `/boards/${id}x`, { ...board, fingerprint: "fp-other" });
      assert.equal((other.body.copies as Record<string, string>)[poster], shared);
      // A board too large to show longer addresses keeps the catalogue's: about 673 KB of the 700 KB, over the 650 KB a move allows.
      const filler = Array.from({ length: 1990 }, (_, at) => ({ uid: `f${at}`, tierUid: "t1", position: at + 1, title: "x".repeat(80), imageUrl: `https://example.com/${"a".repeat(115)}` }));
      const heavy = await call(token, "PUT", `/boards/${id}h`, { ...board, fingerprint: "fp-heavy", items: [...board.items, ...filler] });
      assert.equal(heavy.status, 200, JSON.stringify(heavy.body).slice(0, 300));
      assert.equal(heavy.body.copies, undefined);
      await call(token, "DELETE", `/boards/${id}h`);
    } finally {
      await switches.delete();
    }
  });

  it("keeps a board and hands it back", async () => {
    const id = `b${Date.now().toString(36)}`;
    const board = {
      title: "Kept board",
      displayMode: "FLAT_RANKED",
      fingerprint: "fp-1",
      tiers: [{ uid: "t1", position: 0, ...TIER }],
      items: [{ uid: "i1", tierUid: "t1", position: 0, title: "Card" }],
    };
    assert.deepEqual(await call(token, "PUT", `/boards/${id}`, board), { status: 200, body: { uid: id, revision: 1 } });
    assert.deepEqual(await call(token, "PUT", `/boards/boards/${id}`, board), { status: 200, body: { uid: id, revision: 1 } });
    const stored = await call(token, "GET", `/boards/boards/${id}`);
    assert.equal(stored.body.displayMode, "FLAT_RANKED");
    assert.equal(stored.body.revision, 1);
    const index = await call(token, "GET", "/boards");
    assert.ok((index.body.boards as { uid: string }[]).some((one) => one.uid === id));
  });

  it("removes a file in someone's own folder that is not a picture, and leaves one that is", async () => {
    const bucket = getStorage(initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` }, "smoke-upload")).bucket();
    const { localId } = await identity("signUp", {});
    const fake = bucket.file(`users/${localId}/pictures/fake`);
    const real = bucket.file(`users/${localId}/pictures/real`);
    await fake.save(Buffer.from("%PDF-1.7 not a picture"), { contentType: "image/jpeg", resumable: false });
    await real.save(STUB_PICTURE, { contentType: "image/png", resumable: false });

    let gone = false;
    for (let tries = 0; tries < 40 && !gone; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      gone = !(await fake.exists())[0];
    }
    assert.ok(gone, "the fake picture is still there");
    assert.ok((await real.exists())[0]);
  });

  it("publishes nobody anonymously any more, keeps an old anonymous list so, and bans its author on a takedown with a ban", async () => {
    const body = { title: "Anonymous smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    // Since 16.11.2026: refused, not published with the name of somebody who asked for none.
    const refused = await call(token, "POST", "/lists", { ...body, anonymous: true });
    assert.deepEqual([refused.status, refused.body.code], [400, "ANONYMOUS_GONE"]);
    const published = await call(token, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    assert.equal((await call(token, "POST", `/lists/${published.body.id}`, { ...body, anonymous: true })).body.code, "ANONYMOUS_GONE", "a named list does not turn anonymous");
    // One published anonymously before stays anonymous on a republish, an old phone's switch still on.
    await getFirestore(initializeApp({ projectId: PROJECT }, "smoke-old-anonymous")).collection("publishedLists").doc(String(published.body.id)).update({ anonymous: true });
    const again = await call(token, "POST", `/lists/${published.body.id}`, { ...body, title: "Anonymous smoke list, again", anonymous: true, baseRevision: published.body.revision });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal((await call(guest, "GET", `/lists/${published.body.id}`)).body.anonymous, true);
    const reporter = (await identity("signUp", {})).idToken;
    assert.equal((await call(reporter, "POST", `/lists/${published.body.id}/report`, { reason: "spam" })).status, 204);

    const owner = await ownerToken();
    // The owner's listing of anonymous lists went with anonymous publishing (16.11.2026); the reports queue still names the author to the owner.
    assert.equal((await call(owner, "GET", "/lists/anonymous")).status, 404);
    const queue = await call(owner, "GET", "/lists/reports");
    const row = (queue.body.reports as { listId: string; anonymous: boolean; authorUid: string | null }[]).find((one) => one.listId === published.body.id);
    assert.equal(row?.anonymous, true);
    assert.ok(row?.authorUid);

    assert.equal((await call(owner, "POST", `/lists/${published.body.id}/takedown`, { ban: "week" })).status, 204);
    const ban = await getFirestore(initializeApp({ projectId: PROJECT }, "smoke-ban")).collection("bans").doc(row.authorUid).get();
    assert.ok(ban.exists, "the anonymous author was not banned");

    assert.equal((await call(owner, "DELETE", `/lists/bans/${row.authorUid}`)).status, 204);
    assert.equal((await ban.ref.get()).exists, false, "the owner could not lift the ban");
  });

  it("keeps a hidden list hidden when its author publishes it again", async () => {
    // Its own author: the one above was banned with its anonymous list.
    const guest = (await identity("signUp", {})).idToken;
    const author = (await passwordAccount(guest, `hold-${Date.now().toString(36)}@e2e.test`)).idToken;
    const body = { title: "Hidden smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-hold")).collection("publishedLists");
    await lists.doc(id).set({ underReview: true }, { merge: true });

    const again = await call(author, "POST", `/lists/${id}`, { ...body, title: "Hidden smoke list, again", baseRevision: published.body.revision });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal((await lists.doc(id).get()).get("underReview"), true);
  });

  it("keeps the committed shared catalogue posters on a layout Update and copies just the added or refreshed poster", async () => {
    const author = await newAuthor("shared-posters");
    const bucket = getStorage(initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` }, "shared-posters")).bucket();
    const posters = ["a", "b", "c"].map((name) => {
      const original = `https://image.tmdb.org/t/p/w500/shared-update-${name}.jpg`;
      const file = bucket.file(`published/catalogue/${outsideName(original)}`);
      const metadata = { contentType: "image/png", metadata: { originalUrl: original, source: "tmdb" } };
      return { file, metadata, card: { title: name, imageUrl: addressOf(bucket.name, file.name), attribution: { originalUrl: original }, tierIndex: 0 } };
    });
    await Promise.all(posters.map(({ file, metadata }) => file.save(STUB_PICTURE, { metadata, resumable: false })));
    const [a, b, c] = posters.map((poster) => poster.card);
    const body = { title: "Shared posters", category: "film_tv", tiers: [TIER], items: [a, b], coverImageUrl: a.imageUrl };
    const first = await call(author, "POST", "/lists", body);
    assert.equal(first.status, 201);
    const path = `/lists/${first.body.id}`;
    const snapshot = async () => (await call(author, "GET", path)).body.items as { title: string; imageUrl: string }[];
    const files = async () => (await bucket.getFiles({ prefix: `published/${first.body.id}/catalogue-w-` }))[0].length;
    const before = await snapshot();
    const layout = await call(author, "POST", path, { ...body, items: [b, a], baseRevision: first.body.revision });
    assert.equal(layout.status, 200);
    assert.deepEqual((await snapshot()).map((item) => item.imageUrl), [before[1].imageUrl, before[0].imageUrl]);
    assert.equal(await files(), 2);
    const more = { ...body, items: [b, a, c], baseRevision: layout.body.revision };
    const other = await newAuthor("another-poster-reader");
    const forbidden = await call(other, "POST", path, more);
    assert.deepEqual([forbidden.status, forbidden.body.code], [403, "NOT_YOURS"]);
    const added = await call(author, "POST", path, more);
    assert.equal(added.status, 200);
    assert.equal(await files(), 3);
    const stale = await call(author, "POST", path, { ...body, baseRevision: first.body.revision });
    assert.equal(stale.status, 409);
    const previous = await snapshot();
    await posters[0].file.save(Buffer.concat([STUB_PICTURE, Buffer.from("refreshed")]), { metadata: posters[0].metadata, resumable: false });
    const refreshed = await call(author, "POST", path, { ...more, title: "Refreshed poster", baseRevision: added.body.revision });
    assert.equal(refreshed.status, 200);
    const current = await snapshot();
    assert.equal(current[0].imageUrl, previous[0].imageUrl);
    assert.notEqual(current[1].imageUrl, previous[1].imageUrl);
    assert.equal(current[2].imageUrl, previous[2].imageUrl);
    assert.equal(await files(), 4);
  });

  it("takes the author's next Update after a late catalogue copy moved the list's revision, from the site's and the app's copy (Web, 04.12.2026)", async () => {
    // The real write a late copy makes (copyQueuedPictures → rewritePictures), here against the emulator.
    if (!getApps().some((app) => app.name === "[DEFAULT]")) initializeApp({ projectId: PROJECT });
    const db = getFirestore();
    const author = await newAuthor("late-copy");
    const FILM = "https://image.tmdb.org/t/p/w500/late-copy.jpg";
    const COPY = `https://firebasestorage.googleapis.com/v0/b/${PROJECT}.appspot.com/o/published%2Flate%2Fw-0123456789abcdef0123456789abcdef?alt=media`;
    const body = { title: "New films, copied late", category: "film_tv", tiers: [TIER], items: [{ title: "A new film", imageUrl: FILM, tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const saved = Number(published.body.revision);
    const late = () => rewritePictures(db.collection("publishedLists").doc(id), (shown) => ({
      ...shown,
      items: shown.items.map((item) => ({ ...item, imageUrl: item.imageUrl === FILM ? COPY : item.imageUrl })),
      previewImages: shown.previewImages.map((url) => (url === FILM ? COPY : url)),
      coverImageUrl: shown.coverImageUrl === FILM ? COPY : shown.coverImageUrl,
    }), async () => undefined);
    assert.equal(await late(), true);
    assert.equal(Number((await call(author, "GET", `/lists/${id}`)).body.revision), saved + 1, "the copy moved the revision");

    // The site: the revision its last save answered.
    const site = await call(author, "POST", `/lists/${id}`, { ...body, title: "New films, updated on the site", baseRevision: saved });
    assert.equal(site.status, 200, JSON.stringify(site.body));
    // The app: the revision read back after the copy; another late copy in between changes nothing.
    const read = Number((await call(author, "GET", `/lists/${id}`)).body.revision);
    assert.equal(await late(), true);
    const app = await call(author, "POST", `/lists/${id}`, { ...body, title: "New films, updated in the app", baseRevision: read });
    assert.equal(app.status, 200, JSON.stringify(app.body));
    // Still refused: a copy read before somebody's content write.
    const stale = await call(author, "POST", `/lists/${id}`, { ...body, title: "From an old copy", baseRevision: saved });
    assert.deepEqual([stale.status, stale.body.code], [409, "LIST_CHANGED"], JSON.stringify(stale.body));
  });

  it("answers an Update by its content: unchanged, updated once per press, or the list shown back to compare (Danylo, 14.12.2026)", async () => {
    if (!getApps().some((app) => app.name === "[DEFAULT]")) initializeApp({ projectId: PROJECT });
    const lists = getFirestore().collection("publishedLists");
    const author = await newAuthor("outcome");
    const OLD = "https://image.tmdb.org/t/p/w500/outcome-old.jpg";
    const NEW = "https://image.tmdb.org/t/p/w500/outcome-new.jpg";
    const body = { title: "Outcome films", category: "film_tv", tiers: [TIER], items: [{ title: "Alien", imageUrl: OLD, tierIndex: 0 }, { title: "Heat", tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const stamp = async () => ((await lists.doc(id).get()).get("updatedAt") as { toMillis(): number }).toMillis();
    const before = await stamp();

    // The same list sent again, with its base, an old one or none: «Up to date», nothing written.
    for (const base of [{ baseRevision: 1 }, {}, { baseRevision: null }]) {
      const same = await call(author, "POST", `/lists/${id}`, { ...body, ...base, updateKey: `same-${Object.keys(base).length}-press` });
      assert.deepEqual([same.status, same.body.outcome, same.body.revision], [200, "unchanged", 1], JSON.stringify(same.body));
    }
    assert.deepEqual([(await lists.doc(id).get()).get("revision"), await stamp()], [1, before]);

    // The picture refresh moves a poster: the revision moves, the content's does not, and the old address comes back as the new one.
    await lists.doc(id).update({
      items: [{ title: "Alien", imageUrl: NEW, tierIndex: 0, attribution: { source: "tmdb", formerUrls: [OLD] } }, { title: "Heat", imageUrl: null, tierIndex: 0 }],
      previewImages: [NEW], revision: FieldValue.increment(1), contentRevision: 1,
    });
    const afterRefresh = await call(author, "POST", `/lists/${id}`, { ...body, baseRevision: 1, updateKey: "refresh-same-press" });
    assert.deepEqual([afterRefresh.status, afterRefresh.body.outcome, afterRefresh.body.revision], [200, "unchanged", 2]);

    // One press: added a card. Its answer lost, the press is sent again: the same answer, nothing written twice.
    const added = { ...body, items: [...body.items, { title: "Ran", tierIndex: 0 }], baseRevision: 1, updateKey: "add-ran-press-1" };
    const first = await call(author, "POST", `/lists/${id}`, added);
    assert.deepEqual([first.status, first.body.outcome, first.body.revision], [200, "updated", 3], JSON.stringify(first.body));
    assert.equal(((await lists.doc(id).get()).get("items") as { imageUrl: string | null }[])[0]!.imageUrl, NEW, "the old address was taken as the new one");
    const retried = await call(author, "POST", `/lists/${id}`, added);
    assert.deepEqual([retried.status, retried.body.outcome, retried.body.revision], [200, "updated", 3]);
    assert.equal((await lists.doc(id).get()).get("revision"), 3);

    // Another device edited the version before it: the list is shown back, and nothing is written.
    const other = await call(author, "POST", `/lists/${id}`, { ...body, title: "Outcome films, from the phone", baseRevision: 1, updateKey: "phone-press-1" });
    assert.deepEqual([other.status, other.body.code, other.body.outcome, other.body.revision], [409, "LIST_CHANGED", "conflict", 3], JSON.stringify(other.body));
    const shown = other.body.published as { revision: number; title: string; items: unknown[] };
    assert.deepEqual([shown.revision, shown.title, shown.items.length], [3, "Outcome films", 3]);
    const blind = await call(author, "POST", `/lists/${id}`, { ...body, title: "Outcome films, base unknown", updateKey: "blind-press-1" });
    assert.deepEqual([blind.status, blind.body.code, blind.body.outcome, (blind.body.published as { revision: number }).revision], [409, "LIST_CHANGED", "baseUnknown", 3]);
    assert.equal((await lists.doc(id).get()).get("title"), "Outcome films");

    // «Replace published version» with the version seen; once the list moved on again, a new comparison instead.
    const replaced = await call(author, "POST", `/lists/${id}`, { ...body, title: "Outcome films, from the phone", baseRevision: shown.revision, updateKey: "phone-replace-1" });
    assert.deepEqual([replaced.status, replaced.body.outcome, replaced.body.revision], [200, "updated", 4]);
    const late = await call(author, "POST", `/lists/${id}`, { ...body, title: "Outcome films, too late", baseRevision: shown.revision, updateKey: "tab-replace-1" });
    assert.deepEqual([late.status, late.body.outcome, (late.body.published as { title: string; revision: number }).revision], [409, "conflict", 4]);
    assert.equal((late.body.published as { title: string }).title, "Outcome films, from the phone");
    const bad = await call(author, "POST", `/lists/${id}`, { ...body, baseRevision: 4, updateKey: "no" });
    assert.deepEqual([bad.status, bad.body.code, bad.body.detail], [400, "INVALID", "updateKey"]);

    // A board keeps what it knows of its list, also through a writer that does not know the fields.
    const board = { title: "Outcome films", fingerprint: "outcome", publishedId: id, publishedRevision: 4, topicId: "outcome_topic", tiers: [{ uid: "s", position: 0, ...TIER }], items: [{ uid: "a", tierUid: "s", position: 0, title: "Alien", imageUrl: null }] };
    assert.equal((await call(author, "PUT", "/boards/outcome-board", board)).status, 200);
    const { publishedRevision: _revision, topicId: _topic, ...unaware } = board;
    const kept = await call(author, "PUT", "/boards/outcome-board", { ...unaware, title: "Outcome films, renamed", basedOn: 1 });
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    const read = (await call(author, "GET", "/boards/outcome-board")).body;
    assert.deepEqual([read.publishedRevision, read.topicId, read.title], [4, "outcome_topic", "Outcome films, renamed"]);
  });

  it("updates a list of 2000 cards in one press, and answers it unchanged quickly (Danylo, 14.12.2026)", async () => {
    const author = await newAuthor("big");
    const items = Array.from({ length: 2000 }, (_unused, at) => ({ title: `Card ${at}`, tierIndex: at % 2 }));
    const body = { title: "Two thousand cards", category: "film_tv", tiers: [TIER, { ...TIER, label: "A" }], items };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const timed = async (sent: object) => {
      const started = Date.now();
      const answer = await call(author, "POST", `/lists/${id}`, sent);
      return { ...answer, ms: Date.now() - started };
    };
    const same = await timed({ ...body, baseRevision: 1, updateKey: "big-same-press" });
    assert.deepEqual([same.status, same.body.outcome], [200, "unchanged"]);
    const changed = await timed({ ...body, items: items.map((item, at) => (at === 1999 ? { ...item, title: "Card last" } : item)), baseRevision: 1, updateKey: "big-change-press" });
    assert.deepEqual([changed.status, changed.body.outcome, changed.body.revision], [200, "updated", 2]);
    const old = await timed({ ...body, baseRevision: 1, updateKey: "big-old-press" });
    assert.deepEqual([old.status, old.body.outcome, (old.body.published as { items: unknown[] }).items.length], [409, "conflict", 2000]);
    console.log(`2000 cards: unchanged ${same.ms} ms, updated ${changed.ms} ms, conflict ${old.ms} ms`);
    assert.ok(same.ms < 5000 && changed.ms < 15000 && old.ms < 5000, `unchanged ${same.ms}, updated ${changed.ms}, conflict ${old.ms} ms`);
  });

  it("keeps a list hidden by a report that came while its author's Update was on its way (QA Д2, 03.12.2026)", async () => {
    const author = (await passwordAccount((await identity("signUp", {})).idToken, `hide-race-${Date.now().toString(36)}@e2e.test`)).idToken;
    const body = { title: "Hidden during the Update", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const db = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-hide-race"));
    await db.collection(E2E_HIDE_DURING_WRITE_MARKS).doc(id).set({ at: FieldValue.serverTimestamp() });

    const updated = await call(author, "POST", `/lists/${id}`, { ...body, title: "Hidden during the Update, changed", baseRevision: published.body.revision });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal((await db.collection("publishedLists").doc(id).get()).get("underReview"), true);
    assert.equal((await call(await (async () => (await identity("signUp", {})).idToken)(), "GET", `/lists/${id}`)).status, 404);
  });

  it("leaves a list its author removed removed when staff dismiss its reports", async () => {
    const published = await call(token, "POST", "/lists", {
      title: "Removed smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }],
    });
    const reporter = (await identity("signUp", {})).idToken;
    assert.equal((await call(reporter, "POST", `/lists/${published.body.id}/report`, { reason: "spam" })).status, 204);
    assert.equal((await call(token, "DELETE", `/lists/${published.body.id}`)).status, 204);

    assert.equal((await call(await ownerToken(), "POST", `/lists/${published.body.id}/dismiss`, {})).status, 204);
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-husk")).collection("publishedLists");
    assert.equal((await lists.doc(String(published.body.id)).get()).exists, false);
  });

  it("keeps a hidden list hidden when its author withdraws it and publishes it again from another board", async () => {
    const guest = (await identity("signUp", {})).idToken;
    const author = (await passwordAccount(guest, `again-${Date.now().toString(36)}@e2e.test`)).idToken;
    const body = { title: "Withdrawn smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }], boardUid: `held-${Date.now().toString(36)}` };
    const visible = await call(author, "POST", "/lists", { ...body, title: "Visible smoke list", boardUid: `visible-${Date.now().toString(36)}` });
    const first = await call(author, "POST", "/lists", body);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-again")).collection("publishedLists");
    await lists.doc(String(first.body.id)).set({ underReview: true }, { merge: true });
    assert.equal((await call(author, "DELETE", `/lists/${first.body.id}`)).status, 204);
    const marker = await getFirestore(initializeApp({ projectId: PROJECT }, "smoke-marker")).collection("auditLog")
      .where("target", "==", `publishedLists/${first.body.id}`).where("what", "==", "list.withdrawn_hidden").get();
    assert.equal(marker.size, 1);
    assert.deepEqual(
      (({ role, before, after }) => ({ role, before, after }))(marker.docs[0].data()),
      { role: "author", before: { underReview: true }, after: null },
    );

    const again = await call(author, "POST", "/lists", { ...body, boardUid: `copy-${Date.now().toString(36)}` });
    assert.equal(again.status, 201, JSON.stringify(again.body));
    assert.equal((await lists.doc(String(again.body.id)).get()).get("underReview"), true);
    const owner = await ownerToken();
    const queue = await call(owner, "GET", "/lists/reports");
    assert.ok((queue.body.reports as { listId: string }[]).some((one) => one.listId === again.body.id));

    // A decoy does not spend the hold: the next one is held too, until staff decide.
    const third = await call(author, "POST", "/lists", { ...body, boardUid: `third-${Date.now().toString(36)}` });
    assert.equal((await lists.doc(String(third.body.id)).get()).get("underReview"), true);
    assert.equal((await call(author, "POST", `/lists/${visible.body.id}`, { ...body, baseRevision: visible.body.revision })).status, 200);
    assert.equal((await lists.doc(String(visible.body.id)).get()).get("underReview"), true);
    assert.equal((await call(owner, "POST", `/lists/${first.body.id}/dismiss`, {})).status, 204);
    const fourth = await call(author, "POST", "/lists", { ...body, boardUid: `fourth-${Date.now().toString(36)}` });
    assert.equal((await lists.doc(String(fourth.body.id)).get()).get("underReview"), false);
  });

  it("takes nineteen ranked tiers on a new list, and lets a list of twenty keep its twenty", async () => {
    const author = await newAuthor("tiers");
    const tiers = (count: number) => Array.from({ length: count }, (_unused, index) => ({ ...TIER, label: `T${index}` }));
    const body = { title: "Tiers smoke list", category: "film_tv", tiers: tiers(19), items: [{ title: "Card", tierIndex: 0 }] };
    const refused = await call(author, "POST", "/lists", { ...body, tiers: tiers(20) });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.code, "TOO_MANY_TIERS");
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);

    assert.equal((await call(author, "POST", `/lists/${id}`, { ...body, tiers: tiers(20) })).body.code, "TOO_MANY_TIERS");
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-tiers")).collection("publishedLists");
    await lists.doc(id).set({ tiers: tiers(20) }, { merge: true });
    assert.equal((await call(author, "POST", `/lists/${id}`, { ...body, tiers: tiers(20) })).status, 200);
    assert.equal((await call(author, "POST", `/lists/${id}`, { ...body, tiers: tiers(21) })).body.code, "TOO_MANY_TIERS");
  });

  it("keeps a list where staff moved it when its author republishes the same board, until the author says otherwise", async () => {
    const { topic } = await seed();
    const author = await newAuthor("moved");
    const body = { title: "Moved smoke list", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(author, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    assert.equal((await call(await ownerToken(), "POST", `/lists/${id}/move`, { topicId: topic.id })).status, 204);
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-move")).collection("publishedLists");
    assert.deepEqual((await lists.doc(id).get()).get("movedByStaff"), {
      category: { from: "film_tv", to: topic.section },
      topicId: { from: null, to: topic.id },
    });

    // Their board from before the move, with the place it had, is the list as it is now (14.12.2026): base 1 or 2,
    // «unchanged», nothing written, the move holds.
    for (const baseRevision of [1, 2]) {
      assert.deepEqual(await call(author, "POST", `/lists/${id}`, { ...body, baseRevision }), { status: 200, body: { id, topicId: topic.id, underReview: false, revision: 2, outcome: "unchanged" } });
    }
    const kept = await lists.doc(id).get();
    assert.equal(kept.get("category"), topic.section);
    assert.equal(kept.get("topicId"), topic.id);
    // A card added on the board from before the move: the list is shown back (the move is content); from after it, written, the move kept.
    const twoCards = { ...body, items: [...body.items, { title: "Card 2", tierIndex: 0 }] };
    const old = await call(author, "POST", `/lists/${id}`, { ...twoCards, baseRevision: 1 });
    assert.deepEqual([old.status, old.body.outcome], [409, "conflict"]);
    const added = await call(author, "POST", `/lists/${id}`, { ...twoCards, baseRevision: 2 });
    assert.deepEqual([added.status, added.body.outcome, added.body.topicId, added.body.revision], [200, "updated", topic.id, 3]);

    assert.deepEqual(await call(author, "POST", `/lists/${id}`, { ...body, category: "games", baseRevision: 3 }), { status: 200, body: { id, topicId: null, underReview: false, revision: 4, outcome: "updated" } });
    const chosen = await lists.doc(id).get();
    assert.equal(chosen.get("category"), "games");
    assert.equal(chosen.get("topicId"), null);
    assert.equal(chosen.get("movedByStaff"), undefined);
  });

  it("says where a house list comes from, on its page and in the feed, and nobody else's", async () => {
    const owner = await ownerToken();
    const listSource = { label: "Nix's fruit stream", url: "https://www.twitch.tv/videos/123456789" };
    const body = { title: "Fruit ranked on a stream", category: "food", tiers: [TIER], items: [{ title: "Mango", tierIndex: 0 }] };
    const bad = await call(owner, "POST", "/lists/editorial", { ...body, listSource: { label: "Stream", url: "http://www.twitch.tv/x" } });
    assert.deepEqual([bad.status, bad.body.code, bad.body.detail], [400, "INVALID", "listSource"]);
    const published = await call(owner, "POST", "/lists/editorial", { ...body, listSource: { ...listSource, label: "  Nix's   fruit stream " } });
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    assert.deepEqual((await call(owner, "GET", `/lists/${id}`)).body.listSource, listSource);
    const feed = (await call(owner, "GET", "/lists/editorial")).body.lists as { id: string; listSource?: unknown }[];
    assert.deepEqual(feed.find((one) => one.id === id)?.listSource, listSource);
    // An edit that leaves it out keeps it; null takes it away.
    assert.equal((await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, title: "Fruit ranked on a stream, again", baseRevision: 1 })).status, 200);
    assert.deepEqual((await call(owner, "GET", `/lists/${id}`)).body.listSource, listSource);
    assert.equal((await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, listSource: null, baseRevision: 2 })).status, 200);
    assert.equal("listSource" in (await call(owner, "GET", `/lists/${id}`)).body, false);
    // A house cover credited to its title's catalogue page, as a topic's picture can be.
    const credited = await call(owner, "POST", "/lists/editorial", {
      ...body, title: "Matrix ranked", coverImageUrl: "https://image.tmdb.org/t/p/w500/matrixCover.jpg",
      coverAttribution: { manual: true, author: "", license: "", link: "https://www.themoviedb.org/movie/603-the-matrix?language=de" },
    });
    assert.equal(credited.status, 201, JSON.stringify(credited.body));
    assert.deepEqual((await call(owner, "GET", `/lists/${credited.body.id}`)).body.coverAttribution, { source: "tmdb", link: "https://www.themoviedb.org/movie/603", id: "tmdb:movie:603" });
    // A person's own list does not carry one.
    const author = await newAuthor("source");
    const own = await call(author, "POST", "/lists", { ...body, title: "My fruit", listSource });
    assert.equal(own.status, 201, JSON.stringify(own.body));
    assert.equal("listSource" in (await call(author, "GET", `/lists/${own.body.id}`)).body, false);
  });

  it("refuses a house edit read at an older revision than the list now has, and writes nothing", async () => {
    const owner = await ownerToken();
    const lists = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-revision")).collection("publishedLists");
    const body = { title: "Revision house smoke", category: "film_tv", tiers: [TIER], items: [{ title: "Card", tierIndex: 0 }] };
    const published = await call(owner, "POST", "/lists/editorial", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    assert.equal(published.body.revision, 1);
    const id = String(published.body.id);
    assert.equal((await call(owner, "GET", `/lists/${id}`)).body.revision, 1);

    // A maintenance script fixes the cards: the revision moves, updatedAt (the feed's order) does not.
    const updatedAt = ((await lists.doc(id).get()).get("updatedAt") as { toMillis(): number }).toMillis();
    await lists.doc(id).update({ items: [{ title: "Card", tierIndex: 0, credit: "Fixed" }], revision: FieldValue.increment(1) });
    const opened = (await call(owner, "GET", `/lists/${id}`)).body;
    assert.deepEqual([opened.revision, opened.updatedAt], [2, updatedAt]);

    const stale = await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, title: "Revision house smoke, old copy", baseRevision: 1 });
    assert.deepEqual([stale.status, stale.body.code, stale.body.revision], [409, "LIST_CHANGED", 2]);
    const untouched = await lists.doc(id).get();
    assert.deepEqual([untouched.get("title"), (untouched.get("items") as { credit?: string }[])[0]!.credit, untouched.get("revision")], ["Revision house smoke", "Fixed", 2]);
    const wrong = await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, baseRevision: "2" });
    assert.deepEqual([wrong.status, wrong.body.code, wrong.body.detail], [400, "INVALID", "baseRevision"]);

    const saved = await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, title: "Revision house smoke, edited", baseRevision: 2 });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.revision, 3);
    // New translations move it as well; since 14.12.2026 a client that does not say what it read is shown the list.
    assert.equal((await call(owner, "PUT", `/lists/editorial/${id}/translations`, { translations: { ru: { Card: "Карточка" } } })).status, 200);
    assert.equal((await call(owner, "GET", `/lists/${id}`)).body.revision, 4);
    assert.equal((await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, baseRevision: 3 })).body.code, "LIST_CHANGED");
    const legacy = await call(owner, "PUT", `/lists/editorial/${id}`, body);
    assert.deepEqual([legacy.status, legacy.body.outcome, legacy.body.revision], [409, "baseUnknown", 4]);
    const replaced = await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, baseRevision: legacy.body.revision });
    assert.deepEqual([replaced.status, replaced.body.revision], [200, 5]);
  });

  it("sets a house list's levels alone: begun rankings, published ones, the cards and updatedAt stay", async () => {
    const owner = await ownerToken();
    const db = getFirestore(initializeApp({ projectId: PROJECT }, "smoke-tiers"));
    const tiers = [TIER, { ...TIER, label: "A" }];
    const items = ["Apple", "Pear", "Plum", "Fig"].map((title) => ({ title, tierIndex: null }));
    const body = { title: "Levels house smoke", category: "film_tv", tiers, items };
    const published = await call(owner, "POST", "/lists/editorial", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const id = String(published.body.id);
    const ref = db.collection("publishedLists").doc(id);
    const jobs = async () => (await db.collection("pictureWarmJobs").where("listId", "==", id).get()).size;
    const listed = async () => (await call(owner, "GET", `/lists/${id}`)).body as Record<string, unknown> & { updatedAt: number; items: { title: string; tierIndex: number | null }[] };
    const before = await listed();
    const [stored, warmed] = [(await ref.get()).data()!, await jobs()];
    const levels = (body: unknown, who = owner, list = id) => call(who, "PUT", `/lists/editorial/${list}/tiers`, body);
    const asked = { updatedAt: before.updatedAt, itemCount: 4, tiers: [1, null, 0, 1] };

    // One reader has begun the list with a game, another has published a ranking of it.
    const [begun, ranked] = [await newAuthor("tiers-begun"), await newAuthor("tiers-ranked")];
    const play = { kind: "smart", count: 2, seed: 5, refine: false, ids: ["1", "3"], history: [[0, 1, 0]], round: 1, startedAt: Date.now() - 1000, tiers: 2, scope: ["pool"] };
    const work = { listVersion: before.updatedAt, itemCount: 4, tierCount: 2, title: body.title, picture: null, pictures: [], category: "film_tv", rows: [[2], [0]], basedOn: null, changedAt: Date.now(), play };
    assert.equal((await call(begun, "PUT", `/boards/started/${id}`, work)).status, 200);
    const mine = { version: before.updatedAt, tierLabels: ["S", "A"], rows: [[3, 0], [1]] };
    assert.equal((await call(ranked, "PUT", `/lists/${id}/rankings/mine`, mine)).status, 200);
    const theirs = async () => JSON.stringify([
      (await call(begun, "GET", `/boards/started/${id}`)).body,
      ((await call(ranked, "GET", `/lists/${id}/rankings`)).body.rankings as unknown[]),
    ]);
    const work0 = await theirs();

    // Staff only, a house list only, and only as the list now is.
    assert.equal((await levels(asked, ranked)).status, 403);
    const own = await call(ranked, "POST", "/lists", { ...body, title: "Levels of a person" });
    assert.equal(own.status, 201, JSON.stringify(own.body));
    assert.deepEqual((await levels(asked, owner, String(own.body.id))).body.code, "NOT_HOUSE_LIST");
    assert.equal((await levels(asked, owner, "no-such-list")).status, 404);
    assert.deepEqual((await levels({ ...asked, tiers: [0, 1] })).body.detail, "tiers: one per card");
    assert.deepEqual((await levels({ ...asked, tiers: [0, 1, 2, null] })).body.detail, "tiers[2]: the list has 2");
    const stale = await levels({ ...asked, updatedAt: before.updatedAt - 1 });
    assert.deepEqual([stale.status, stale.body.code, stale.body.updatedAt], [409, "LIST_CHANGED", before.updatedAt]);
    const tried = await levels({ ...asked, dryRun: true });
    assert.deepEqual([tried.status, tried.body.written, tried.body.changed, tried.body.tierCounts], [200, false, 3, [1, 2, 1]]);
    assert.deepEqual((await ref.get()).data(), { ...stored, rankingCount: 1 });

    const done = await levels(asked);
    assert.deepEqual(done, { status: 200, body: { id, written: true, changed: 3, updatedAt: before.updatedAt, itemCount: 4, revision: 2, tierCounts: [1, 2, 1], previous: [null, null, null, null] } });
    const after = await listed();
    assert.deepEqual(after.items.map((item) => item.tierIndex), asked.tiers);
    // The whole list as stored is the same but for the levels, their counts and the revision.
    const unlevelled = (await ref.get()).data()!;
    assert.deepEqual(
      { ...unlevelled, items: (unlevelled.items as object[]).map((item) => ({ ...item, tierIndex: null })) },
      { ...stored, rankingCount: 1, revision: 2, tierCounts: [1, 2, 1] },
    );
    assert.deepEqual([after.updatedAt, after.collageUrl, await jobs()], [before.updatedAt, before.collageUrl, warmed]);

    // What readers had begun or published is as it was, and still fits the list: its version is the list's.
    assert.equal(await theirs(), work0);
    assert.equal((await call(ranked, "PUT", `/lists/${id}/rankings/mine`, { ...mine, rows: [[0], [1, 3]] })).status, 200);
    // The house's board from before the levels does not write over them.
    assert.equal((await call(owner, "PUT", `/lists/editorial/${id}`, { ...body, title: "Levels, old copy", baseRevision: 1 })).body.code, "LIST_CHANGED");

    // The same again writes nothing; the answer sent back restores the list; null takes every level off.
    assert.deepEqual([(await levels(asked)).body.written, (await listed()).revision], [false, 2]);
    assert.deepEqual((await levels({ ...asked, tiers: done.body.previous })).body.previous, asked.tiers);
    assert.deepEqual((await listed()).items.map((item) => item.tierIndex), [null, null, null, null]);
    assert.equal((await levels(asked)).body.written, true);
    const cleared = await levels({ ...asked, tiers: null });
    assert.deepEqual([cleared.body.changed, cleared.body.tierCounts, cleared.body.previous], [3, [0, 0, 4], asked.tiers]);
  });

  it("answers every catalogue empty, with no keys", async () => {
    for (const path of ["/tmdb/3/search/multi?query=alien", "/tmdb/tmdb/3/search/multi?query=alien"]) {
      assert.deepEqual(await call(token, "GET", path), { status: 200, body: { page: 1, results: [], total_pages: 0, total_results: 0 } });
    }
    assert.deepEqual((await call(token, "GET", "/lists/pictures?q=alien&part=quick")).body, { items: [], hasMore: false, notices: [], rest: false });
    assert.deepEqual((await call(token, "GET", "/lists/lists/pictures?q=alien")).body, { items: [], hasMore: false, notices: [] });
  });

  it("carries a guest's credits and reads them", async () => {
    const carried = await call(token, "POST", "/adoptGuestCredits", { guestToken: (await identity("signUp", {})).idToken });
    assert.equal(carried.status, 200);
    assert.equal((await call(token, "GET", "/credits")).status, 200);
  });

  it("seeds the owner and a topic, twice over", async () => {
    const first = await seed();
    const second = await seed();
    assert.deepEqual(second, first);
    assert.ok(first.sections.includes("other"));
  });

  it("says on a board's marker why it is gone: deleted for good, or only the account's copy", async () => {
    const author = await newAuthor("removal");
    const uid = JSON.parse(Buffer.from(author.split(".")[1], "base64url").toString()).user_id as string;
    const db = getFirestore(initializeApp({ projectId: PROJECT }, "removal-smoke"));
    const board = { title: "Gone board", fingerprint: "gone-1", tiers: [{ ...TIER, uid: "tier-1", position: 0 }], items: [] };
    const markerOf = async (id: string) => ((await call(author, "GET", "/boards")).body.boards as { uid: string; deleted: boolean; removal?: string; revision: number }[]).find((x) => x.uid === id);
    for (const id of ["gone-forever", "gone-cloud", "gone-old", "gone-upgraded"]) assert.equal((await call(author, "PUT", `/boards/${id}`, board)).status, 200);
    // A live board says nothing about removal.
    assert.equal((await markerOf("gone-forever"))?.removal, undefined);
    assert.deepEqual([(await call(author, "DELETE", "/boards/gone-forever?removal=sideways")).status, (await markerOf("gone-forever"))?.deleted], [400, false]);
    assert.equal((await call(author, "DELETE", "/boards/gone-forever?removal=forever")).status, 204);
    const forever = await markerOf("gone-forever");
    assert.deepEqual([forever?.deleted, forever?.removal, forever?.revision], [true, "forever", 2]);
    assert.equal((await call(author, "GET", "/boards/gone-forever")).body.removal, "forever");
    // "cloud" asked or nothing asked (every client before): only the account's copy.
    assert.equal((await call(author, "DELETE", "/boards/gone-cloud?removal=cloud")).status, 204);
    assert.equal((await markerOf("gone-cloud"))?.removal, "cloud");
    assert.equal((await call(author, "DELETE", "/boards/gone-old")).status, 204);
    assert.equal((await markerOf("gone-old"))?.removal, "cloud");
    // "forever" is never taken back; "cloud" turns into it.
    assert.equal((await call(author, "DELETE", "/boards/gone-forever?removal=cloud")).status, 204);
    assert.deepEqual([(await markerOf("gone-forever"))?.removal, (await markerOf("gone-forever"))?.revision], ["forever", 3]);
    assert.equal((await call(author, "DELETE", "/boards/gone-upgraded")).status, 204);
    assert.equal((await call(author, "DELETE", "/boards/gone-upgraded?removal=forever")).status, 204);
    assert.deepEqual([(await markerOf("gone-upgraded"))?.removal, (await markerOf("gone-upgraded"))?.revision], ["forever", 3]);
    // A marker from before says "cloud".
    await db.collection("accounts").doc(uid).collection("boards").doc("gone-legacy").set({ revision: 4, deviceName: null, deleted: true, updatedAt: new Date() });
    assert.equal((await markerOf("gone-legacy"))?.removal, "cloud");
    // A board changed on a device still goes back up over the marker, as before.
    const back = await call(author, "PUT", "/boards/gone-forever", { ...board, fingerprint: "gone-2", basedOn: 3 });
    assert.deepEqual([back.status, (await markerOf("gone-forever"))?.deleted, (await markerOf("gone-forever"))?.removal], [200, false, undefined]);
  });

  it("keeps a near-limit board and long game atomically, including legacy edit, explicit clear and account erasure", async () => {
    const author = await newAuthor("large-play");
    const uid = JSON.parse(Buffer.from(author.split(".")[1], "base64url").toString()).user_id as string;
    const db = getFirestore(initializeApp({ projectId: PROJECT }, "large-play-smoke"));
    const ref = db.collection("accounts").doc(uid).collection("boards").doc("large-play");
    const gameRef = db.collection("accounts").doc(uid).collection("plays").doc("large-play");
    const items = Array.from({ length: 2000 }, (_, i) => ({ uid: `card-${i}`, tierUid: "tier-1", position: i, title: "Card", imageUrl: "" }));
    const base = { title: "Large board", fingerprint: "large-1", tiers: [{ ...TIER, uid: "tier-1", position: 0 }], items };
    let bytes = 0;
    for (const item of items) {
      const decision = decideStore({ body: base, isAnonymous: false, boardsAlreadyKept: 0, nowMs: Date.now() });
      assert.ok(decision.ok);
      bytes = Buffer.byteLength(JSON.stringify(decision.board), "utf8");
      if (bytes > MAX_BOARD_BYTES - 3000) break;
      item.imageUrl = `https://img.test/${"x".repeat(1800)}`;
    }
    assert.ok(bytes > MAX_BOARD_BYTES - 3000 && bytes < MAX_BOARD_BYTES);
    const play = { kind: "swiss", count: 2000, seed: 42, refine: true, ids: items.map((x) => x.uid),
      history: Array.from({ length: MAX_PLAY_HISTORY }, (_, i) => [i % 2000, (i + 1) % 2000, i % 3 === 0 ? null : i % 2000]),
      round: 12, startedAt: Date.now() - 1000 };
    const created = await call(author, "PUT", "/boards/large-play", { ...base, play });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal((await ref.get()).get("separatePlay"), true);
    assert.equal((await ref.get()).get("play"), undefined);
    assert.equal((await gameRef.get()).get("play.historyEncoding"), "u16le-v1");
    assert.deepEqual((await call(author, "GET", "/boards/large-play")).body.play, play);

    const renamed = { ...base, title: "Legacy rename", fingerprint: "large-2", basedOn: 1 };
    assert.equal((await call(author, "PUT", "/boards/large-play", renamed)).status, 200);
    const recovered = (await call(author, "GET", "/boards/large-play")).body;
    assert.deepEqual(recovered.play, play);
    assert.match(recovered.fingerprint as string, /^game-v1:[a-f0-9]{64}$/);
    const index = await call(author, "GET", "/boards");
    assert.equal((index.body.boards as { uid: string; fingerprint: string }[]).find((x) => x.uid === "large-play")?.fingerprint, recovered.fingerprint);
    // A repeated legacy request whose acknowledgement was lost remains idempotent.
    assert.equal((await call(author, "PUT", "/boards/large-play", renamed)).body.revision, 2);
    const stale = await call(author, "PUT", "/boards/large-play", { ...renamed, play: null });
    assert.equal(stale.status, 409);
    assert.deepEqual((stale.body.board as { play: unknown }).play, play);

    // The opaque board fingerprint may not have changed; explicit clear must still be applied.
    assert.equal((await call(author, "PUT", "/boards/large-play", { ...renamed, fingerprint: recovered.fingerprint, basedOn: 2, play: null })).status, 200);
    assert.equal((await gameRef.get()).exists, false);
    assert.equal((await call(author, "GET", "/boards/large-play")).body.play, undefined);
    assert.equal((await call(author, "PUT", "/boards/large-play", { ...renamed, basedOn: 3, fingerprint: "large-3" })).status, 200);
    assert.equal((await call(author, "GET", "/boards/large-play")).body.play, undefined);

    const withGame = await call(author, "PUT", "/boards/large-play", { ...base, fingerprint: "large-4", basedOn: 4, play });
    assert.equal(withGame.status, 200);
    const concurrent = await Promise.all([
      call(author, "PUT", "/boards/large-play", { ...base, fingerprint: "concurrent-edit", basedOn: 5 }),
      call(author, "PUT", "/boards/large-play", { ...base, fingerprint: "concurrent-clear", basedOn: 5, play: null }),
    ]);
    assert.deepEqual(concurrent.map((x) => x.status).sort(), [200, 409]);
    const current = await call(author, "GET", "/boards/large-play");
    assert.equal(current.status, 200);
    const reset = await call(author, "PUT", "/boards/large-play", { ...base, fingerprint: "large-5", basedOn: current.body.revision, play });
    assert.equal(reset.status, 200);
    assert.equal((await call(author, "DELETE", "/boards/large-play")).status, 204);
    assert.equal((await gameRef.get()).exists, false);
    assert.equal((await call(author, "PUT", "/boards/erase-play", { ...base, fingerprint: "erase", play })).status, 200);
    assert.equal((await db.collection("accounts").doc(uid).collection("plays").doc("erase-play").get()).exists, true);
    // Race writes already entering the handler against the erasure marker and cleanup.
    const inflight = [0, 1, 2].map((i) => call(author, "PUT", "/boards/erase-play", { ...base, fingerprint: `inflight-${i}`, basedOn: 1, play }));
    const erasure = call(author, "DELETE", "/boards/account");
    const replies = await Promise.all(inflight);
    assert.ok(replies.every((x) => [200, 401, 409].includes(x.status)), JSON.stringify(replies.map((x) => x.status)));
    assert.equal((await erasure).status, 204);
    assert.equal((await db.collection("accounts").doc(uid).collection("plays").get()).size, 0);
    assert.equal((await db.collection("accounts").doc(uid).collection("boards").get()).size, 0);
    assert.equal((await db.collection("accounts").doc(uid).get()).exists, false);
    assert.equal((await call(author, "PUT", "/boards/resurrect", { ...base, play })).status, 401);
  });

  it("keeps an account's begun lists for its devices only: conflicts, Discard and Undo, the fifty, erasure", async () => {
    const author = await newAuthor("started");
    const other = await newAuthor("started-other");
    const uid = JSON.parse(Buffer.from(author.split(".")[1], "base64url").toString()).user_id as string;
    const db = getFirestore(initializeApp({ projectId: PROJECT }, "started-smoke"));
    const started = db.collection("accounts").doc(uid).collection("started");
    const now = Date.now();
    const list = "GameOfThronesList01";
    const content = {
      listVersion: now - 100_000, itemCount: 45, tierCount: 5, title: "Game of Thrones characters",
      picture: "https://example.test/cover.jpg", pictures: ["https://example.test/1.jpg"], category: "film_tv",
      rows: [[3, 7], [1], [], [12], []], poolOrder: [0, 2, 4],
    };
    const play = { kind: "smart", count: 3, seed: 5, refine: false, ids: ["0", "2", "4"], history: [[0, 1, 0]], round: 1, startedAt: now - 1000, tiers: 2, scope: ["pool"] };

    // A guest keeps begun lists on the device, as before.
    const guestNow = (await identity("signUp", {})).idToken;
    assert.equal((await call(guestNow, "GET", "/boards/started")).status, 403);
    assert.equal((await call(guestNow, "PUT", `/boards/started/${list}`, { ...content, basedOn: null, changedAt: now })).body.code, "NOT_SIGNED_IN");

    // The phone begins the list with a game; the site reads it whole.
    const first = await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: null, changedAt: now - 50, play });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.placed, 4);
    const v1 = first.body.updatedAt as number;
    const read = await call(author, "GET", `/boards/started/${list}`);
    assert.equal(read.status, 200);
    assert.deepEqual(read.body.rows, content.rows);
    assert.deepEqual(read.body.play, play);
    assert.deepEqual((await started.doc(list).get()).get("rows"), content.rows.map((c) => ({ c })));

    // Nobody else can address it: another account has no such list, and cannot see it in its own.
    assert.equal((await call(other, "GET", `/boards/started/${list}`)).status, 404);
    assert.deepEqual((await call(other, "GET", "/boards/started")).body.started, []);
    assert.equal((await call(other, "DELETE", `/boards/started/${list}?reason=discard`)).status, 200);
    assert.equal((await call(author, "GET", `/boards/started/${list}`)).body.updatedAt, v1);

    // Refused shapes say which field.
    const invalid = await call(author, "PUT", `/boards/started/${list}`, { ...content, rows: [[1], [1], [], [], []], basedOn: v1, changedAt: now });
    assert.deepEqual([invalid.status, invalid.body.code, invalid.body.detail], [400, "INVALID", "rows"]);
    assert.equal((await call(author, "GET", "/boards/started?since=yesterday")).status, 400);
    assert.equal((await call(author, "DELETE", `/boards/started/${list}`)).body.detail, "reason");

    // Two devices from the same version: the later change wins, the earlier is handed what is kept.
    const site = await call(author, "PUT", `/boards/started/${list}`, { ...content, rows: [[3, 7, 9], [1], [], [12], []], basedOn: v1, changedAt: now - 10, play: null });
    assert.equal(site.status, 200);
    const phone = await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: v1, changedAt: now - 20, play });
    assert.equal(phone.status, 409);
    assert.equal(phone.body.code, "CONFLICT");
    const kept = phone.body.started as { rows: number[][]; play: unknown; updatedAt: number };
    assert.deepEqual([kept.rows[0], kept.play, kept.updatedAt], [[3, 7, 9], null, site.body.updatedAt]);
    // A change made later on a device lands even from an older version, and the other device learns it from since.
    const later = await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: v1, changedAt: now - 5, play });
    assert.equal(later.status, 200);
    const fresh = await call(author, "GET", `/boards/started?since=${site.body.updatedAt}`);
    assert.deepEqual((fresh.body.started as { listId: string }[]).map((x) => x.listId), [list]);
    assert.deepEqual((await call(author, "GET", `/boards/started?since=${later.body.updatedAt}`)).body.started, []);

    // Discard leaves a mark every device sees; Undo from that mark brings the list back with its game.
    const discard = await call(author, "DELETE", `/boards/started/${list}?reason=discard&basedOn=${later.body.updatedAt}&changedAt=${now}`);
    assert.deepEqual([discard.status, discard.body.removed], [200, "discard"]);
    const all = await call(author, "GET", "/boards/started");
    assert.deepEqual(all.body.started, []);
    assert.deepEqual(all.body.removed, [{ listId: list, updatedAt: discard.body.updatedAt, changedAt: now, removed: "discard" }]);
    assert.equal(typeof all.body.now, "number");
    assert.equal((await call(author, "GET", `/boards/started/${list}`)).body.removed, "discard");
    const stale = await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: later.body.updatedAt, changedAt: now - 1, play });
    assert.equal(stale.status, 409);
    assert.equal((stale.body.started as { removed: string }).removed, "discard");
    const undo = await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: discard.body.updatedAt, changedAt: now - 5, play });
    assert.equal(undo.status, 200);
    assert.deepEqual((await call(author, "GET", `/boards/started/${list}`)).body.play, play);
    // Continued on another device after an old Discard was sent: the Discard is the one refused.
    const lateDiscard = await call(author, "DELETE", `/boards/started/${list}?reason=discard&basedOn=${discard.body.updatedAt}&changedAt=${now - 100}`);
    assert.equal(lateDiscard.status, 409);
    assert.equal((lateDiscard.body.started as { listId: string }).listId, list);

    // Fifty live lists at most: the fifty-first pushes out the oldest, which every device takes out too.
    for (let i = 0; i < 51; i++) {
      const one = await call(author, "PUT", `/boards/started/fill-${String(i).padStart(2, "0")}`, { ...content, basedOn: null, changedAt: now - 10_000 + i });
      assert.equal(one.status, 200, JSON.stringify(one.body));
    }
    const listed = await call(author, "GET", "/boards/started");
    const live = (listed.body.started as { listId: string }[]).map((x) => x.listId);
    assert.equal(live.length, 50);
    assert.equal(live[0], list);
    assert.ok(!live.includes("fill-00") && !live.includes("fill-01"));
    const pushed = (listed.body.removed as { listId: string; removed: string }[]).filter((x) => x.removed === "evicted").map((x) => x.listId).sort();
    assert.deepEqual(pushed, ["fill-00", "fill-01"]);

    // Erasing the account erases its begun lists and their marks.
    assert.equal((await call(author, "DELETE", "/boards/account")).status, 204);
    assert.equal((await started.get()).size, 0);
    assert.equal((await call(author, "PUT", `/boards/started/${list}`, { ...content, basedOn: null, changedAt: Date.now() })).status, 401);
  });
});

/** A black PNG of [width] x [height]: a picture big enough to be a section's or a topic's. */
function blankPng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc(height * (1 + width * 3));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
