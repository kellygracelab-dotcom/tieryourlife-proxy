import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import * as storageModule from "firebase-admin/storage";
import { install, type Fakes } from "./fakeFirebase";
import { keepPictureCopies, PICTURE_UPKEEP, scanCopies, type CopyRescue } from "../src/pictureCopyUpkeep";
import { forgetCopySwitches } from "../src/pictureCopies";

const NOW = Date.parse("2026-12-25T18:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const fileUrl = (path: string) => `https://firebasestorage.googleapis.com/v0/b/fake-bucket/o/${encodeURIComponent(path)}?alt=media`;
const rescue: CopyRescue = { probe: async () => assert.fail("no address looked at"), findById: async () => assert.fail("no catalogue asked") };

type Listed = { name: string; metadata?: Record<string, unknown>; timeCreated?: string };

/** A bucket that answers its files [size] at a time, as plain objects, as Storage does when asked for `fields`. */
function pagedBucket(files: Listed[], size: number) {
  const asked: Record<string, unknown>[] = [];
  const deleted: string[] = [];
  return {
    asked,
    deleted,
    async getFiles(query: Record<string, unknown>) {
      asked.push(query);
      const from = Number(query.pageToken ?? 0);
      const next = from + size;
      return [files.slice(from, next), next < files.length ? { ...query, pageToken: String(next) } : null, {}];
    },
    file: (name: string) => ({ name, delete: async () => void deleted.push(name), save: async () => assert.fail(`${name} written`) }),
  };
}

const retired = (days: number) => ({ retiredAt: String(NOW - days * DAY) });

describe("the stored copies read a page at a time (25.12.2026)", () => {
  it("reads every page, and keeps only what the upkeep uses", async () => {
    const tag = "a".repeat(64);
    const tmdb = (days: number) => ({ originalUrl: "https://image.tmdb.org/t/p/w780/x.jpg", source: "tmdb", copiedAt: String(NOW - days * DAY) });
    const bucket = pagedBucket([
      { name: "published/L/plain" },
      { name: "published/L/tagged", metadata: { collageBytes: tag } },
      { name: "published/L/fresh", metadata: tmdb(10) },
      { name: "published/L/due", metadata: tmdb(91) },
      { name: "published/L/late", metadata: tmdb(151) },
      { name: "published/L/retired", metadata: retired(5) },
      { name: "published/catalogue/old", metadata: { copiedAt: String(NOW - 8 * DAY) } },
      { name: "published/catalogue/new", metadata: { copiedAt: String(NOW - 6 * DAY) } },
      { name: "published/catalogue/unsaid", timeCreated: new Date(NOW - 9 * DAY).toISOString() },
    ], 2);
    const scan = await scanCopies(bucket, NOW);
    assert.equal(scan.files, 9);
    assert.equal(bucket.asked.length, 5);
    assert.ok(bucket.asked.every((query) => query.autoPaginate === false && query.prefix === "published/"));
    assert.deepEqual([...scan.versions], [["published/L/tagged", tag]]);
    assert.deepEqual(scan.due.map((one) => [one.file.name, one.due]), [["published/L/due", "refresh"], ["published/L/late", "refresh-or-rescue"]]);
    assert.deepEqual(scan.retired, [{ name: "published/L/retired", retiredAt: NOW - 5 * DAY }]);
    assert.deepEqual(scan.sharedOld, ["published/catalogue/old", "published/catalogue/unsaid"]);
  });

  it("holds at most a run's worth of copies to fetch again", async () => {
    const old = { originalUrl: "https://image.tmdb.org/t/p/w780/x.jpg", source: "tmdb", copiedAt: String(NOW - 100 * DAY) };
    const bucket = pagedBucket(Array.from({ length: 7 }, (_, at) => ({ name: `published/L/${at}`, metadata: old })), 3);
    const scan = await scanCopies(bucket, NOW, 4);
    assert.deepEqual([scan.files, scan.due.map((one) => one.file.name)], [7, ["published/L/0", "published/L/1", "published/L/2", "published/L/3"]]);
  });
});

describe("the daily upkeep and the switch for deleting copies", () => {
  let fakes: Fakes;
  let bucket: ReturnType<typeof pagedBucket>;
  beforeEach(() => {
    forgetCopySwitches();
    fakes = install();
    bucket = pagedBucket([
      { name: "published/L/old-unnamed", metadata: retired(31) },
      { name: "published/L/old-on-a-board", metadata: retired(31) },
      { name: "published/L/young", metadata: retired(29) },
      { name: "published/L/shown" },
      { name: "published/catalogue/old", metadata: { copiedAt: String(NOW - 8 * DAY) } },
      { name: "published/catalogue/w200/old", metadata: { copiedAt: String(NOW - 8 * DAY) } },
      { name: "published/catalogue/w200/on-a-board", metadata: { copiedAt: String(NOW - 8 * DAY) } },
      { name: "published/catalogue/on-a-board", metadata: { copiedAt: String(NOW - 8 * DAY) } },
    ], 2);
    mock.method(storageModule, "getStorage", () => ({ bucket: () => bucket }));
    fakes.db.docs.set("publishedLists/L", { items: [{ title: "A", imageUrl: fileUrl("published/L/shown") }], coverImageUrl: null, previewImages: [] });
    fakes.db.docs.set("accounts/u/boards/b", {
      deleted: false, coverImageUrls: [],
      items: [{ title: "B", imageUrl: fileUrl("published/L/old-on-a-board") }, { title: "C", imageUrl: fileUrl("published/catalogue/on-a-board") }],
    });
  });
  afterEach(() => {
    mock.restoreAll();
    fakes.restore();
  });

  for (const [name, stored] of [["no document", null], ["false", { removeCopies: false }], ["another word", { removeCopies: "yes" }]] as const) {
    it(`deletes nothing with ${name}, and counts what was due`, async () => {
      if (stored) fakes.db.docs.set(PICTURE_UPKEEP, stored);
      const summary = await keepPictureCopies(NOW, Date.now() + 60_000, rescue);
      assert.deepEqual(bucket.deleted, []);
      assert.deepEqual([summary.files, summary.removalHeld, summary.retiredKept, summary.retiredRemoved, summary.sharedRemoved], [8, 3, 3, 0, 0]);
    });
  }

  it("switched on, deletes only what is old enough and named by nothing", async () => {
    fakes.db.docs.set(PICTURE_UPKEEP, { removeCopies: true });
    const summary = await keepPictureCopies(NOW, Date.now() + 60_000, rescue);
    assert.deepEqual(bucket.deleted.sort(), ["published/L/old-unnamed", "published/catalogue/old", "published/catalogue/w200/old"]);
    assert.deepEqual([summary.removalHeld, summary.retiredKept, summary.retiredRemoved, summary.sharedRemoved], [0, 2, 1, 2]);
  });
});
