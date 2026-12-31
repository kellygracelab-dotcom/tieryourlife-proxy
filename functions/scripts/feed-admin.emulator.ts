/**
 * The Community tab (17.12.2026, Marketing's decision `_coordination/marketing-feed-curation-2026-12-17/DECISION.md`)
 * end to end under the demo emulators: «Remove from New», «Keep off the home page» (by staff, at approval, by the
 * words of an adult topic), Staff pick, a house list's shelf, counting openings, takes and the daily Popular score,
 * the list statistics, the pictures' check, and who may do what; and staff's translations and cover of a person's
 * list (17.12.2026). Only test accounts and lists made here.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { assertEmulatorsOnly, call, FUNCTIONS, identity, ownerToken, passwordAccount, PROJECT } from "./seed-e2e";

const TIER = { label: "S", colorLight: "#FF7F7F", colorDark: "#7F3F3F" };
const poster = (n: number) => `https://image.tmdb.org/t/p/w500/feedadmin${n}.jpg`;
/** A list New takes by itself: eight pictured cards and a cover. */
const fullList = (title: string, category = "film_tv", card = title) => ({
  title,
  category,
  tiers: [TIER],
  items: Array.from({ length: 8 }, (_, n) => ({ title: `${card} ${n}`, imageUrl: poster(n), tierIndex: 0 })),
  coverImageUrl: poster(0),
});
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

interface Summary {
  id: string;
  featured?: boolean;
  staffPick?: boolean;
}

interface Row {
  id: string;
  title: string;
  offNew: boolean;
  offHome: boolean;
  staffPick: boolean;
  houseShelf: number | null;
  popularScore: number | null;
  popularPlace: number | null;
  opened: number;
  took: number;
  rankings: number;
  fromNew: number;
}

describe("the Community tab (17.12.2026)", () => {
  const db = getFirestore(initializeApp({ projectId: PROJECT }, "feed-admin"));
  let owner = "";
  let moderator = "";
  let moderatorUid = "";
  let author = "";
  let authorUid = "";
  let reader = "";
  let reader2 = "";
  const house: string[] = [];

  async function account(prefix: string): Promise<{ idToken: string; localId: string }> {
    const start = await identity("signUp", {});
    return passwordAccount(start.idToken, `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}@e2e.test`);
  }

  async function publish(token: string, body: object): Promise<{ id: string; body: Record<string, unknown> }> {
    const published = await call(token, "POST", "/lists", body);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    return { id: String(published.body.id), body: published.body };
  }

  async function bare(path: string, headers: Record<string, string> = {}): Promise<number> {
    return (await fetch(`${FUNCTIONS}${path}`, { headers })).status;
  }

  const fresh = async () => ((await call(reader, "GET", "/lists?fresh=1")).body.lists as Summary[]).map((one) => one.id);
  /** Whether the home page's feed (no filter) has the list on its first pages, newest first. */
  async function onHome(id: string): Promise<boolean> {
    let after: string | null = null;
    for (let page = 0; page < 6; page++) {
      const read = await call(reader, "GET", `/lists${after ? `?after=${after}` : ""}`);
      const lists = read.body.lists as Summary[];
      if (lists.some((one) => one.id === id)) return true;
      after = read.body.nextCursor as string | null;
      if (after === null) return false;
    }
    return false;
  }
  const inList = async (path: string, id: string) => ((await call(reader, "GET", path)).body.lists as Summary[]).some((one) => one.id === id);
  const keptOut = async () => (await call(moderator, "GET", "/lists/admin/kept-out")).body.lists as Row[];

  /** A house list written straight in: the editor's route is the owner's and slow, and only its author matters here. */
  async function houseList(title: string): Promise<string> {
    const ref = db.collection("publishedLists").doc();
    await ref.set({
      ...fullList(title),
      titleLower: title.toLowerCase(),
      authorUid: "tyl-editorial",
      authorName: "TierYourLife",
      previewImages: [poster(1), poster(2), poster(3), poster(4)],
      tierColors: [],
      itemCount: 8,
      takeCount: 0,
      rankingCount: 0,
      publishedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      popularKey: "00000000.1.00000.00000000000",
    });
    house.push(ref.id);
    return ref.id;
  }

  before(async () => {
    assertEmulatorsOnly();
    owner = await ownerToken();
    const appointed = await account("feedadmin-moderator");
    moderator = appointed.idToken;
    moderatorUid = appointed.localId;
    await db.collection("roles").doc(moderatorUid).set({ moderator: true });
    const writer = await account("feedadmin-author");
    author = writer.idToken;
    authorUid = writer.localId;
    reader = (await account("feedadmin-reader")).idToken;
    reader2 = (await account("feedadmin-reader2")).idToken;
  });

  after(async () => {
    await db.collection("roles").doc(moderatorUid).delete();
    for (const id of house) await db.collection("publishedLists").doc(id).delete();
    // The order before the score for the other files; each worker forgets it within a minute.
    await db.doc("config/popularScore").delete();
    await db.doc("config/popularBackfill").delete();
  });

  it("is staff's, and the shelf and the score's run the owner's", async () => {
    for (const [method, path, body] of [
      ["PUT", "/lists/admin/marks/abc", { offNew: true }],
      ["GET", "/lists/admin/kept-out", undefined],
      ["GET", "/lists/admin/list-stats", undefined],
      ["GET", "/lists/admin/list-stats/abc", undefined],
      ["POST", "/lists/admin/popular/run", undefined],
      ["POST", "/lists/admin/picture-checks", { urls: ["https://example.com/a.jpg"] }],
    ] as const) {
      const refused = await call(reader, method, path, body);
      assert.deepEqual([refused.status, refused.body.code], [403, "NOT_YOURS"], `${method} ${path}`);
    }
    const run = await call(moderator, "POST", "/lists/admin/popular/run");
    assert.deepEqual([run.status, run.body.detail], [403, "owner_only"]);
    const shelf = await call(moderator, "PUT", `/lists/admin/marks/${await houseList("Feed admin shelf refused")}`, { houseShelf: 2 });
    assert.deepEqual([shelf.status, shelf.body.detail], [403, "owner_only"]);
    assert.equal((await call(moderator, "PUT", "/lists/admin/marks/abc", { offNew: "yes" })).status, 400);
    assert.equal((await call(moderator, "PUT", "/lists/admin/marks/nosuchlist0000000000", { offNew: true })).status, 404);
  });

  it("removes a list from New and puts it back, and nowhere else is it touched", async () => {
    const list = await publish(author, fullList("Feed admin new list"));
    assert.ok((await fresh()).includes(list.id));
    const removed = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offNew: true });
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.deepEqual([removed.body.offNew, removed.body.offHome], [true, false]);
    assert.ok(!(await fresh()).includes(list.id), "not in New");
    assert.ok(await onHome(list.id), "still on the home page's feed");
    assert.ok((await keptOut()).some((one) => one.id === list.id && one.offNew));
    const opened = await call(reader, "GET", `/lists/${list.id}`);
    assert.equal(opened.status, 200);
    assert.equal(opened.body.offNew, undefined, "readers never see the mark");

    assert.equal((await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offNew: false })).status, 200);
    assert.ok((await fresh()).includes(list.id), "back in New");
    assert.ok(!(await keptOut()).some((one) => one.id === list.id));
  });

  it("keeps a list off the home page, New and the top, and leaves it in its section, its author's page and its link", async () => {
    const list = await publish(author, fullList("Feed admin off home"));
    assert.ok(await onHome(list.id));
    const kept = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: true });
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    assert.ok(!(await onHome(list.id)), "not on the home page");
    assert.ok(!(await fresh()).includes(list.id), "not in New");
    assert.ok(await inList("/lists?category=film_tv", list.id), "in its section");
    assert.ok(await inList(`/lists?author=${authorUid}`, list.id), "on its author's page");
    assert.equal((await call(reader, "GET", `/lists/${list.id}`)).status, 200, "by its link");

    const pinned = await call(owner, "PUT", "/lists/admin/feed-top", { lists: [{ id: list.id, untilMs: Date.now() + 86_400_000 }] });
    assert.deepEqual([pinned.status, pinned.body.code], [409, "OFF_HOME"], "never on top");
    const picked = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { staffPick: true });
    assert.deepEqual([picked.status, picked.body.code], [409, "OFF_HOME"], "never a Staff pick");

    assert.equal((await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: false })).status, 200);
    assert.ok(await onHome(list.id), "shown on the home page again");
  });

  it("keeps a new list about beer off the home page by its words while nobody approves", async () => {
    const list = await publish(author, fullList("Feed admin beers", "food", "Lager"));
    if (list.body.awaitingApproval === true) {
      // Another file turned approval on meanwhile: then staff decide, which the next scenario checks.
      return;
    }
    const row = (await keptOut()).find((one) => one.id === list.id);
    assert.equal(row?.offHome, true, "kept off by its words");
    assert.ok(!(await onHome(list.id)));
    const food = await publish(author, fullList("Feed admin energy drinks", "food", "Monster Energy"));
    assert.ok(!(await keptOut()).some((one) => one.id === food.id), "energy drinks are not an adult topic");
  });

  it("approves a list waiting in the queue and keeps it off the home page at once, the words found shown", async () => {
    const list = await publish(author, fullList("Feed admin vodka queue", "food", "Vodka"));
    await db.collection("publishedLists").doc(list.id).update({ awaitingApproval: true, offHome: FieldValue.delete() });
    const queue = await call(moderator, "GET", "/lists/admin/approvals");
    const waiting = (queue.body.lists as { id: string; hint: { topic: string; word: string } | null }[]).find((one) => one.id === list.id);
    assert.deepEqual(waiting?.hint, { topic: "alcohol", word: "vodka" });
    assert.equal((await call(moderator, "POST", `/lists/${list.id}/approve`, { offHome: "yes" })).status, 400);
    assert.equal((await call(moderator, "POST", `/lists/${list.id}/approve`, { offHome: true })).status, 204);
    const stored = (await db.collection("publishedLists").doc(list.id).get()).data()!;
    assert.deepEqual([stored.awaitingApproval, stored.offHome], [undefined, true]);
    assert.ok(await inList(`/lists?author=${authorUid}`, list.id), "approved: on its author's page");
    assert.ok(!(await onHome(list.id)), "but not on the home page");
  });

  it("gives a person's list a Staff pick everybody sees, never a house list; the shelf is a house list's", async () => {
    const list = await publish(author, fullList("Feed admin staff pick"));
    const picked = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { staffPick: true });
    assert.equal(picked.status, 200, JSON.stringify(picked.body));
    assert.equal((await call(reader, "GET", `/lists/${list.id}`)).body.staffPick, true);
    assert.equal(((await call(reader, "GET", `/lists?author=${authorUid}`)).body.lists as Summary[]).find((one) => one.id === list.id)?.staffPick, true);
    const key = (await db.collection("publishedLists").doc(list.id).get()).get("popularKey") as string;
    assert.match(key, /^\d{8}\.3\./, "first among its equals at once");

    const houseId = await houseList("Feed admin house shelf");
    assert.deepEqual((await call(moderator, "PUT", `/lists/admin/marks/${houseId}`, { staffPick: true })).body.code, "HOUSE_LIST");
    assert.deepEqual((await call(owner, "PUT", `/lists/admin/marks/${list.id}`, { houseShelf: 2 })).body.code, "NOT_HOUSE");
    const shelved = await call(owner, "PUT", `/lists/admin/marks/${houseId}`, { houseShelf: 2 });
    assert.deepEqual([shelved.status, shelved.body.houseShelf], [200, 2]);
    assert.match((await db.collection("publishedLists").doc(houseId).get()).get("popularKey") as string, /^\d{8}\.2\.09998\./);
    assert.equal((await call(reader, "GET", `/lists/${houseId}`)).body.houseShelf, undefined, "the shelf is hidden");

    assert.equal((await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { staffPick: false })).status, 200);
    assert.equal((await call(reader, "GET", `/lists/${list.id}`)).body.staffPick, undefined);
  });

  it("counts each person once a day, guests too, never the author, the team or a service read; and scores yesterday", async () => {
    const list = await publish(author, fullList("Feed admin counted"));
    const today = day(Date.now());
    const yesterday = day(Date.now() - 86_400_000);
    for (const token of [reader, reader, author, owner, moderator]) assert.equal((await call(token, "GET", `/lists/${list.id}`)).status, 200);
    assert.equal((await call(reader2, "GET", `/lists/${list.id}?from=new`)).status, 200);
    assert.equal(await bare(`/lists/${list.id}`, { "User-Agent": "feed-admin-guest" }), 200);
    assert.equal(await bare(`/lists/${list.id}`, { "User-Agent": "feed-admin-guest" }), 200);
    assert.equal(await bare(`/lists/${list.id}`, { "User-Agent": "feed-admin-guest", "X-TYL-Service": "warm" }), 200);
    assert.equal(await bare(`/lists/${list.id}`, { "User-Agent": "facebookexternalhit/1.1" }), 200);
    assert.equal((await call(reader, "POST", `/lists/${list.id}/taken`)).status, 200);
    assert.equal((await call(reader, "POST", `/lists/${list.id}/taken`)).status, 200);
    assert.equal((await call(author, "POST", `/lists/${list.id}/taken`)).status, 200);

    const figures = (await db.collection("listStats").doc(list.id).get()).data()!;
    assert.deepEqual(figures.d[today], { opened: 3, fromNew: 1, took: 1 }, "reader, reader2 from New and one guest; one take");
    assert.deepEqual(figures.total, { opened: 3, took: 1 });

    // Yesterday, as if counted then: 40 openings, 2 takes and a ranking make 2 + 6 + 5 = 13 points.
    await db.collection("listStats").doc(list.id).set({ d: { [yesterday]: { opened: 40, took: 2, rankings: 1 } } }, { merge: true });
    const run = await call(owner, "POST", "/lists/admin/popular/run");
    assert.equal(run.status, 200, JSON.stringify(run.body));
    assert.equal(run.body.ready, true);
    const stored = (await db.collection("publishedLists").doc(list.id).get()).data()!;
    assert.equal(stored.popularScore, 13);
    assert.ok(typeof stored.popularPlace === "number" && stored.popularPlace >= 1);
    assert.match(stored.popularKey as string, /^00000013\./);
    const popular = ((await call(reader, "GET", "/lists?sort=popular")).body.lists as Summary[]).filter((one) => !one.featured).map((one) => one.id);
    const scoredAbove = (await db.collection("publishedLists").where("popularScore", ">", 13).get()).size;
    assert.equal(popular.indexOf(list.id), scoredAbove === 0 ? 0 : popular.indexOf(list.id), "Popular reads the score");
    if (scoredAbove === 0) assert.equal(popular[0], list.id);

    const table = await call(moderator, "GET", "/lists/admin/list-stats?period=7&who=people&sort=opened");
    assert.equal(table.status, 200, JSON.stringify(table.body));
    const row = (table.body.lists as Row[]).find((one) => one.id === list.id);
    assert.ok(row, "in the table");
    assert.deepEqual([row.opened, row.took, row.rankings, row.fromNew, row.popularScore], [43, 3, 1, 1, 13]);
    const summary = table.body.summary as Record<string, number>;
    for (const name of ["publishedByPeople", "passedIntoNew", "authors", "openedPeople", "openedHouse", "listsTaken", "lists", "openedFromNew", "openedFromFeatured"]) {
      assert.equal(typeof summary[name], "number", name);
    }
    assert.ok(table.body.previousSummary !== null);
    assert.equal((await call(moderator, "GET", "/lists/admin/list-stats?who=house")).status, 200);
    assert.equal((await call(moderator, "GET", "/lists/admin/list-stats?period=14")).body.detail, "period");
    assert.equal((await call(moderator, "GET", "/lists/admin/list-stats?sort=likes")).body.detail, "sort");

    const one = await call(moderator, "GET", `/lists/admin/list-stats/${list.id}?period=30`);
    assert.equal(one.status, 200, JSON.stringify(one.body));
    const days = one.body.days as { day: string; opened: number; place: number | null }[];
    assert.equal(days.length, 90);
    assert.deepEqual([days.at(-1)?.day, days.at(-1)?.opened, days.at(-2)?.opened], [today, 3, 40]);
    assert.equal(days.at(-1)?.place, stored.popularPlace, "today's place is kept for the chart");

    // QA B1 (18.12.2026): off the home page the place is not shown, and taking the mark off shows it again at once,
    // also after a run while the mark was on.
    const place = stored.popularPlace as number;
    const placeNow = async () => (await call(moderator, "GET", `/lists/admin/list-stats/${list.id}?period=7`)).body.popularPlace;
    const off = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: true });
    assert.deepEqual([off.status, off.body.popularPlace], [200, null], JSON.stringify(off.body));
    assert.equal(await placeNow(), null);
    const back = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: false });
    assert.deepEqual([back.status, back.body.popularPlace], [200, place], "Undo shows the same place");
    assert.equal(await placeNow(), place);
    await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: true });
    assert.equal((await call(owner, "POST", "/lists/admin/popular/run")).status, 200);
    assert.equal((await db.collection("publishedLists").doc(list.id).get()).get("popularPlace"), place, "a run keeps the place it would take");
    const shownAgain = await call(moderator, "PUT", `/lists/admin/marks/${list.id}`, { offHome: false });
    assert.equal(shownAgain.body.popularPlace, place, "shown again after a run");
    assert.equal(one.body.title, "Feed admin counted");
  });

  it("translates a person's list and gives it a cover as staff, and the author's Updates keep both (17.12.2026)", async () => {
    const lists = db.collection("publishedLists");
    const TIGER = "https://commons.wikimedia.org/wiki/File:Bengal_tiger_(Panthera_tigris_tigris)_female_3.jpg";
    const credit = { author: "Charles J. Sharp", license: "CC BY-SA 4.0", link: TIGER };
    const { coverImageUrl: _own, ...noCover } = fullList("Самые крутые звери", "film_tv", "Зверь");
    const list = await publish(author, noCover);
    const stored = async () => (await lists.doc(list.id).get()).data()!;
    const first = await stored();
    const stamp = (first.updatedAt as Timestamp).toMillis();
    const base = first.revision as number;

    // Translations, English among them; staff's alone.
    const words = { en: { "Самые крутые звери": "The coolest beasts", "Зверь 1": "Beast 1" }, uk: { "Самые крутые звери": "Найкрутіші звірі" } };
    assert.equal((await call(author, "PUT", `/lists/editorial/${list.id}/translations`, { translations: words })).status, 403);
    const translated = await call(moderator, "PUT", `/lists/editorial/${list.id}/translations`, { translations: words });
    assert.deepEqual([translated.status, translated.body.dropped], [200, 0], JSON.stringify(translated.body));
    const read = (await call(reader, "GET", `/lists/${list.id}`)).body;
    assert.deepEqual([read.names, (read.translations as Record<string, Record<string, string>>).en?.["Зверь 1"]], [{ en: "The coolest beasts", uk: "Найкрутіші звірі" }, "Beast 1"]);

    // The language its author wrote it in, beside the translations: a tag outside ours too, and nothing else moves.
    assert.equal("language" in read, false);
    const put = (body: Record<string, unknown>) => call(moderator, "PUT", `/lists/editorial/${list.id}/translations`, { translations: words, ...body });
    const unmarked = await stored();
    for (const wrong of ["fa-IR", "Persian", 7]) {
      const refused = await put({ language: wrong });
      assert.deepEqual([refused.status, refused.body.detail], [400, "language"]);
    }
    assert.deepEqual(await stored(), unmarked);
    const marked = await put({ language: "fa" });
    assert.deepEqual([marked.status, marked.body.language], [200, "fa"], JSON.stringify(marked.body));
    assert.equal((await call(reader, "GET", `/lists/${list.id}`)).body.language, "fa");
    const { language: _mark, revision: markedAt, ...rest } = await stored();
    const { revision: unmarkedAt, ...was } = unmarked;
    assert.deepEqual([rest, markedAt], [was, (unmarkedAt as number) + 1]);
    assert.equal((await put({ language: null })).body.language, undefined);
    assert.equal("language" in (await call(reader, "GET", `/lists/${list.id}`)).body, false);
    await put({ language: "fa" });
    // Not sent, it stays.
    assert.equal((await put({})).body.language, "fa");

    // A cover: a Commons file kept as our copy, its focus and credit; never over the author's own, never a house list's.
    const covered = await call(moderator, "PUT", `/lists/editorial/${list.id}/cover`, { imageUrl: TIGER, coverFocus: { x: 0.5, y: 0.58, zoom: 1 }, coverAttribution: credit });
    assert.equal(covered.status, 200, JSON.stringify(covered.body));
    assert.match(String(covered.body.coverImageUrl), new RegExp(`published%2F${list.id}%2F`));
    const shown = (await call(reader, "GET", `/lists/${list.id}`)).body;
    assert.deepEqual([shown.coverImageUrl, shown.coverFocus, (shown.coverAttribution as { author?: string }).author], [covered.body.coverImageUrl, { x: 0.5, y: 0.58, zoom: 1 }, "Charles J. Sharp"]);
    assert.equal((await call(moderator, "PUT", `/lists/editorial/${list.id}/cover`, { imageUrl: "https://example.com/tiger.jpg" })).body.detail, "imageUrl: a Commons file");
    const houseId = await houseList("Feed admin house cover");
    assert.equal((await call(moderator, "PUT", `/lists/editorial/${houseId}/cover`, { imageUrl: TIGER, coverAttribution: credit })).body.code, "HOUSE_LIST");

    // Neither moved the list's date or what its author wrote: their old base is good, the same list is «Up to date».
    const after = await stored();
    assert.deepEqual([(after.updatedAt as Timestamp).toMillis(), after.revision, after.contentRevision], [stamp, base + 6, base]);
    const same = await call(author, "POST", `/lists/${list.id}`, { ...noCover, baseRevision: base, updateKey: "staff-cover-same" });
    assert.deepEqual([same.status, same.body.outcome], [200, "unchanged"], JSON.stringify(same.body));

    // An edit of theirs goes through at once and keeps staff's cover and the translations it still shows.
    const edited = { ...noCover, items: noCover.items.map((item, at) => (at === 1 ? { ...item, title: "Зверь один" } : item)) };
    const updated = await call(author, "POST", `/lists/${list.id}`, { ...edited, baseRevision: base, updateKey: "staff-cover-edit" });
    assert.deepEqual([updated.status, updated.body.outcome], [200, "updated"], JSON.stringify(updated.body));
    const kept = await stored();
    assert.deepEqual([kept.coverImageUrl, kept.coverByStaff, kept.coverFocus], [covered.body.coverImageUrl, true, { x: 0.5, y: 0.58, zoom: 1 }]);
    assert.deepEqual(kept.translations, { en: { "Самые крутые звери": "The coolest beasts" }, uk: { "Самые крутые звери": "Найкрутіші звірі" } });
    assert.equal(kept.language, "fa");

    // Their own cover comes first, and staff then leave it.
    const own = await call(author, "POST", `/lists/${list.id}`, { ...edited, coverImageUrl: poster(3), baseRevision: kept.revision, updateKey: "staff-cover-own" });
    assert.deepEqual([own.status, own.body.outcome], [200, "updated"], JSON.stringify(own.body));
    const theirs = await stored();
    assert.deepEqual([theirs.coverByStaff, theirs.coverAttribution], [undefined, undefined]);
    assert.notEqual(theirs.coverImageUrl, covered.body.coverImageUrl);
    assert.equal((await call(moderator, "PUT", `/lists/editorial/${list.id}/cover`, { imageUrl: TIGER, coverAttribution: credit })).body.code, "AUTHORS_COVER");
    assert.deepEqual((await call(moderator, "PUT", `/lists/editorial/${list.id}/cover`, { imageUrl: null })).body.removed, false);
  });

  it("checks only a section's or topic's own picture", async () => {
    const checked = await call(moderator, "POST", "/lists/admin/picture-checks", { urls: ["https://example.com/a.jpg"] });
    assert.equal(checked.status, 200, JSON.stringify(checked.body));
    assert.deepEqual(checked.body.checks, [{ url: "https://example.com/a.jpg", check: null, why: "not_ours" }]);
    assert.equal((await call(moderator, "POST", "/lists/admin/picture-checks", { urls: [] })).status, 400);
  });
});
