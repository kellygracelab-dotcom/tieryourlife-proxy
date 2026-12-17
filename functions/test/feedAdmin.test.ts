/**
 * The Community tab's rules (Marketing's decision 17.12.2026, `_coordination/marketing-feed-curation-2026-12-17/DECISION.md`):
 * the Popular score and its ties, staff's marks, the words of adult topics, New's 30 days, each list's figures.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adultHintOf, hintTextsOf, looksLikeShowcase, marksAfter, popularKeyOf, readMarkBody, scoreOf, scoreOfKey, tieGroupOf } from "../src/feedMarks";
import { FRESH_DAYS, freshEligible } from "../src/freshRow";
import { estimatesOf, openerOf, openFrom, serviceRead, sumDays, tookShare, windowOf, type DayFigures } from "../src/listStats";
import { isHomeFeed } from "../src/community";
import { judgePicture, readCheckBody } from "../src/pictureCheck";

const HOUSE = "tyl-editorial";
const pictured = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Card ${i}`, imageUrl: `https://example.com/${i}.webp` }));
const showcase = { authorUid: "person", items: pictured(10), coverImageUrl: "https://example.com/cover.webp", previewImages: [] };
const plain = { authorUid: "person", items: [{ title: "A" }, { title: "B" }], coverImageUrl: null, previewImages: [] };
const DAY_MS = 24 * 60 * 60 * 1000;
const sorted = (keys: string[]) => [...keys].sort().reverse();

describe("the Popular score (17.12.2026)", () => {
  it("gives 3 a take, 5 a ranking and 1 for every 20 openings, at most 3", () => {
    assert.equal(scoreOf({ opened: 0, took: 0, rankings: 0 }), 0);
    assert.equal(scoreOf({ opened: 19, took: 0, rankings: 0 }), 0);
    assert.equal(scoreOf({ opened: 20, took: 0, rankings: 0 }), 1);
    assert.equal(scoreOf({ opened: 59, took: 0, rankings: 0 }), 2);
    assert.equal(scoreOf({ opened: 5000, took: 0, rankings: 0 }), 3);
    assert.equal(scoreOf({ opened: 82, took: 10, rankings: 1 }), 3 + 30 + 5);
  });

  it("orders by the score first, whatever the ties", () => {
    const pick = { ...showcase, staffPick: true };
    assert.ok(popularKeyOf(4, plain, 0) > popularKeyOf(3, pick, Date.now()));
    assert.ok(popularKeyOf(10, plain, 0) > popularKeyOf(9, pick, 0));
    assert.ok(popularKeyOf(100, plain, 0) > popularKeyOf(99, plain, 0), "fixed widths: 100 after 99 as text too");
  });

  it("breaks ties by Staff pick, then house shelf, then a shop window, then the rest", () => {
    const at = Date.UTC(2026, 11, 1);
    const keys = {
      pick: popularKeyOf(3, { ...plain, staffPick: true }, at - 30 * DAY_MS),
      shelf1: popularKeyOf(3, { ...showcase, authorUid: HOUSE, houseShelf: 1 }, at - 60 * DAY_MS),
      shelf2: popularKeyOf(3, { ...showcase, authorUid: HOUSE, houseShelf: 2 }, at),
      window: popularKeyOf(3, showcase, at - 90 * DAY_MS),
      rest: popularKeyOf(3, plain, at),
    };
    assert.deepEqual(
      sorted(Object.values(keys)),
      [keys.pick, keys.shelf1, keys.shelf2, keys.window, keys.rest],
    );
  });

  it("puts the newer first publication first among equals, never an edit", () => {
    const older = popularKeyOf(0, showcase, Date.UTC(2026, 10, 1));
    const newer = popularKeyOf(0, showcase, Date.UTC(2026, 11, 1));
    assert.ok(newer > older);
  });

  it("does not count a Staff pick on a house list or on a list kept off the home page", () => {
    assert.equal(tieGroupOf({ ...showcase, authorUid: HOUSE, staffPick: true }), 1);
    assert.equal(tieGroupOf({ ...showcase, staffPick: true, offHome: true }), 1);
    assert.equal(tieGroupOf({ ...plain, authorUid: HOUSE, houseShelf: 0 }), 0, "a shelf is 1 to 9999");
  });

  it("reads the score back from the key", () => {
    assert.equal(scoreOfKey(popularKeyOf(38, showcase, Date.now())), 38);
    assert.equal(scoreOfKey(undefined), 0);
    assert.equal(scoreOfKey("x"), 0);
  });

  it("calls a shop window what New lets in: 8 cards, 80% with pictures, a cover or 4 pictures", () => {
    assert.equal(looksLikeShowcase(showcase), true);
    assert.equal(looksLikeShowcase({ ...showcase, items: pictured(7) }), false);
    assert.equal(looksLikeShowcase({ ...showcase, coverImageUrl: null, previewImages: ["https://a/1", "https://a/2", "https://a/3"] }), false);
    assert.equal(looksLikeShowcase({ ...showcase, coverImageUrl: null, previewImages: ["https://a/1", "https://a/2", "https://a/3", "https://a/4"] }), true);
    assert.equal(looksLikeShowcase({ ...showcase, items: [...pictured(8), { title: "x" }, { title: "y" }, { title: "z" }] }), false);
  });
});

describe("staff's marks (17.12.2026)", () => {
  it("reads only booleans and a shelf of 1 to 9999 or null", () => {
    assert.deepEqual(readMarkBody({ offNew: true }), { offNew: true });
    assert.deepEqual(readMarkBody({ houseShelf: null, offHome: false }), { offHome: false, houseShelf: null });
    assert.deepEqual(readMarkBody({}), { invalid: "body" });
    assert.deepEqual(readMarkBody({ offNew: "yes" }), { invalid: "offNew" });
    assert.deepEqual(readMarkBody({ houseShelf: 0 }), { invalid: "houseShelf" });
    assert.deepEqual(readMarkBody({ houseShelf: 1.5 }), { invalid: "houseShelf" });
    assert.deepEqual(readMarkBody([]), { invalid: "body" });
  });

  it("gives a Staff pick to a person's list on the home page only", () => {
    assert.deepEqual(marksAfter({ authorUid: HOUSE }, { staffPick: true }), { refused: "HOUSE_LIST" });
    assert.deepEqual(marksAfter({ authorUid: "p", offHome: true }, { staffPick: true }), { refused: "OFF_HOME" });
    assert.deepEqual(marksAfter({ authorUid: "p" }, { staffPick: true }), { marks: { offNew: false, offHome: false, staffPick: true, houseShelf: null } });
  });

  it("takes the Staff pick away from a list kept off the home page", () => {
    assert.deepEqual(marksAfter({ authorUid: "p", staffPick: true }, { offHome: true }), { marks: { offNew: false, offHome: true, staffPick: false, houseShelf: null } });
  });

  it("gives a shelf to a house list only, keeps marks not sent, and takes a shelf off with null", () => {
    assert.deepEqual(marksAfter({ authorUid: "p" }, { houseShelf: 3 }), { refused: "NOT_HOUSE" });
    assert.deepEqual(marksAfter({ authorUid: HOUSE, offNew: true }, { houseShelf: 3 }), { marks: { offNew: true, offHome: false, staffPick: false, houseShelf: 3 } });
    assert.deepEqual(marksAfter({ authorUid: HOUSE, houseShelf: 3 }, { houseShelf: null }), { marks: { offNew: false, offHome: false, staffPick: false, houseShelf: null } });
    assert.deepEqual(marksAfter({ authorUid: HOUSE, houseShelf: 3 }, { offNew: true }), { marks: { offNew: true, offHome: false, staffPick: false, houseShelf: 3 } });
  });
});

describe("the words of adult topics (17.12.2026)", () => {
  it("finds the beer list and its kin in the app's languages", () => {
    assert.deepEqual(adultHintOf(["Піва + подібне"]), { topic: "alcohol", word: "піва" });
    assert.equal(adultHintOf(["Best IPA in Kyiv"])?.topic, "alcohol");
    assert.equal(adultHintOf(["Rangliste", "Weißbier", "Bier"])?.topic, "alcohol");
    assert.equal(adultHintOf(["好きなビール"])?.topic, "alcohol");
    assert.equal(adultHintOf(["Vapes ranked"])?.topic, "tobacco");
    assert.equal(adultHintOf(["Онлайн казино"])?.topic, "gambling");
    assert.equal(adultHintOf(["Drugs in films"])?.topic, "drugs");
  });

  it("leaves energy drinks and words that mean something else alone", () => {
    assert.equal(adultHintOf(["Monster Energy", "Red Bull", "Burn"]), null);
    assert.equal(adultHintOf(["Ale fajne gry", "Droga do domu", "For the sake of it", "Time slots"]), null);
    assert.equal(adultHintOf(["Ginger", "Gingerbread", "Rumble"]), null, "whole words only");
    assert.equal(adultHintOf([undefined, 3, null, ""]), null);
  });

  it("looks at the title, the topic and the cards", () => {
    assert.deepEqual(hintTextsOf({ title: "T", topicName: "N", items: [{ title: "A" }, null, { title: "B" }] }), ["T", "N", "A", undefined, "B"]);
    assert.equal(adultHintOf(hintTextsOf({ title: "My favourites", items: [{ title: "Guinness stout" }] }))?.topic, "alcohol");
  });
});

describe("New (17.12.2026)", () => {
  it("counts 30 days as new", () => {
    assert.equal(FRESH_DAYS, 30);
  });

  it("leaves out a list taken out of New or kept off the home page", () => {
    assert.equal(freshEligible(showcase), true);
    assert.equal(freshEligible({ ...showcase, offNew: true }), false);
    assert.equal(freshEligible({ ...showcase, offHome: true }), false);
  });

  it("calls only the feed without section, topic, author or search the home page", () => {
    assert.equal(isHomeFeed({ category: null, author: null, topic: null }, false), true);
    assert.equal(isHomeFeed({ category: "food", author: null, topic: null }, false), false);
    assert.equal(isHomeFeed({ category: null, author: "u", topic: null }, false), false);
    assert.equal(isHomeFeed({ category: null, author: null, topic: "t" }, false), false);
    assert.equal(isHomeFeed({ category: null, author: null, topic: null }, true), false);
  });
});

describe("each list's figures (17.12.2026)", () => {
  const days = new Map<string, DayFigures>([
    ["2026-12-01", { opened: 5, took: 1, estimated: true }],
    ["2026-12-10", { opened: 3, rankings: 1, fromNew: 2 }],
    ["2026-12-17", { opened: 2, took: 1, fromFeatured: 1, inNew: true }],
  ]);

  it("covers 7, 30, 90 days to today and as many just before, all time, or the days asked", () => {
    assert.deepEqual(windowOf({ period: "7" }, "2026-12-17"), { from: "2026-12-11", to: "2026-12-17", previous: { from: "2026-12-04", to: "2026-12-10" } });
    assert.deepEqual(windowOf({}, "2026-12-17"), { from: "2026-11-18", to: "2026-12-17", previous: { from: "2026-10-19", to: "2026-11-17" } });
    assert.equal(windowOf({ period: "90" }, "2026-12-17")?.from, "2026-09-19");
    assert.deepEqual(windowOf({ period: "all" }, "2026-12-17"), { from: null, to: "2026-12-17", previous: null });
    assert.deepEqual(windowOf({ from: "2026-12-01", to: "2026-12-10" }, "2026-12-17"), { from: "2026-12-01", to: "2026-12-10", previous: { from: "2026-11-21", to: "2026-11-30" } });
    for (const bad of [{ period: "14" }, { from: "2026-12-10", to: "2026-12-01" }, { from: "2026-12-01" }, { from: "2026-12-01", to: "2026-12-18" }, { from: "2026-02-30", to: "2026-03-01" }]) {
      assert.equal(windowOf(bad, "2026-12-17"), null, JSON.stringify(bad));
    }
  });

  it("sums the days asked", () => {
    assert.deepEqual(sumDays(days, "2026-12-10", "2026-12-17"), { opened: 5, took: 1, rankings: 1, fromNew: 2, fromFeatured: 1 });
    assert.deepEqual(sumDays(days, null, "2026-12-16"), { opened: 8, took: 1, rankings: 1, fromNew: 2, fromFeatured: 0 });
  });

  it("gives the share who took it or ranked it from 20 openings on", () => {
    assert.equal(tookShare({ opened: 19, took: 5, rankings: 0 }), null);
    assert.equal(tookShare({ opened: 82, took: 10, rankings: 1 }), 0.134);
    assert.equal(tookShare({ opened: 20, took: 30, rankings: 0 }), 1);
  });

  it("does not count machines or the clients' own reads", () => {
    assert.equal(serviceRead("Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile", undefined), false);
    assert.equal(serviceRead("TierYourLife/1.0 okhttp/4.12", undefined), false);
    assert.equal(serviceRead("facebookexternalhit/1.1", undefined), true);
    assert.equal(serviceRead("Mozilla/5.0 (compatible; Googlebot/2.1)", undefined), true);
    assert.equal(serviceRead("Mozilla/5.0 HeadlessChrome/131", undefined), true);
    assert.equal(serviceRead("Mozilla/5.0", "warm"), true);
  });

  it("counts a reader by uid, a reader without one by a hash that changes daily", () => {
    assert.equal(openerOf("uid1", false, "2026-12-17", "1.2.3.4", "ua"), "uid1");
    const today = openerOf("~app-check-guest", true, "2026-12-17", "1.2.3.4", "ua");
    assert.match(today, /^g[0-9a-f]{32}$/);
    assert.equal(openerOf("~app-check-guest", true, "2026-12-17", "1.2.3.4", "ua"), today);
    assert.notEqual(openerOf("~app-check-guest", true, "2026-12-18", "1.2.3.4", "ua"), today);
    assert.notEqual(openerOf("~app-check-guest", true, "2026-12-17", "1.2.3.5", "ua"), today);
  });

  it("keeps where a list was opened from for New and Featured only", () => {
    assert.equal(openFrom("new"), "fromNew");
    assert.equal(openFrom("featured"), "fromFeatured");
    assert.equal(openFrom("popular"), null);
    assert.equal(openFrom(undefined), null);
  });

  it("estimates the days before counting from the old counters, the team's and authors' rankings left out", () => {
    const tops = new Map([
      ["2026-11-19", [{ id: "a", views: 9 }]],
      ["2026-12-01", [{ id: "a", views: 4, takes: 2 }, { id: "b", views: 0 }]],
      ["2026-12-17", [{ id: "a", views: 7 }]],
    ]);
    const at = (day: string) => Date.parse(`${day}T12:00:00Z`);
    const rankings = [
      { listId: "a", uid: "reader", atMs: at("2026-12-02") },
      { listId: "a", uid: "author", atMs: at("2026-12-02") },
      { listId: "a", uid: "owner", atMs: at("2026-12-02") },
      { listId: "a", uid: "reader2", atMs: at("2026-12-17") },
    ];
    const out = estimatesOf(tops, rankings, "2026-12-17", new Set(["owner"]), new Map([["a", "author"]]));
    assert.deepEqual(Object.fromEntries(out), {
      a: {
        "2026-12-01": { estimated: true, opened: 4, took: 2 },
        "2026-12-02": { estimated: true, rankings: 1 },
      },
    });
  });
});

describe("a section's or topic's picture (17.12.2026)", () => {
  it("is fine when bright and at least 1200 px wide", () => {
    assert.deepEqual(judgePicture(1600, 900, [200, 180, 160]), { width: 1600, height: 900, luminance: 0.717, dim: false, narrow: false, ok: true });
    assert.equal(judgePicture(800, 600, [200, 180, 160]).narrow, true);
    assert.equal(judgePicture(1600, 900, [30, 30, 30]).dim, true);
  });

  it("checks 1 to 60 addresses", () => {
    assert.deepEqual(readCheckBody({ urls: ["https://a/b.webp"] }), ["https://a/b.webp"]);
    assert.deepEqual(readCheckBody({ urls: [] }), { invalid: "urls" });
    assert.deepEqual(readCheckBody({ urls: Array.from({ length: 61 }, () => "x") }), { invalid: "urls" });
    assert.deepEqual(readCheckBody({ urls: [3] }), { invalid: "urls" });
  });
});
