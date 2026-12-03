import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { MISSES_KEEP_DAYS, SEARCH_MISSES, sweepDailyCounters, sweepSearchMisses } from "../src/dailyCounters";
import { forgetGuestUploads } from "../src/sweep";
import { PICTURE_DELETIONS } from "../src/pictureDeletions";

/** Codex audit PX12 (03.12.2026): what is kept by uid or by search words goes when the disclosure says it does. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

const NOW = Date.UTC(2026, 11, 3, 3);
const DAY = 86_400_000;
const paths = () => [...fakes.db.docs.keys()].sort();

describe("the per-account daily counts", () => {
  it("keep today and yesterday, and every older day goes with everybody's counts under it", async () => {
    for (const day of ["2026-12-03", "2026-12-02", "2026-12-01", "2026-11-20"]) {
      fakes.db.seed(`pictureSearches/${day}/users/u1`, { count: 3 });
      fakes.db.seed(`pictureWeb/${day}/links/u1`, { count: 1 });
      fakes.db.seed(`pictureWeb/${day}/outside/u2`, { count: 1 });
      fakes.db.seed(`visionUsage/${day}/accounts/u1`, { publish: 2 });
      fakes.db.seed(`reportUsage/${day}/accounts/u1`, { reports: 1 });
      fakes.db.seed(`pictureUploads/${day}/uploads/u1`, { count: 4 });
    }
    fakes.db.seed("config/pictureWeb", { on: true });
    assert.equal(await sweepDailyCounters(NOW), 10);
    assert.deepEqual(paths().filter((path) => path.includes("2026-12-01") || path.includes("2026-11-20")), []);
    assert.equal(paths().filter((path) => path.includes("2026-12-03")).length, 6);
    assert.equal(paths().filter((path) => path.includes("2026-12-02")).length, 6);
    assert.ok(fakes.db.get("config/pictureWeb"), "nothing but counted days");
    assert.equal(await sweepDailyCounters(NOW), 0);
  });
});

describe("searches nothing answered", () => {
  it("go once nobody asked them for ninety days", async () => {
    fakes.db.seed(`${SEARCH_MISSES}/old`, { q: "old words", count: 2, lastAt: Timestamp.fromMillis(NOW - MISSES_KEEP_DAYS * DAY - 1) });
    fakes.db.seed(`${SEARCH_MISSES}/recent`, { q: "recent words", count: 1, lastAt: Timestamp.fromMillis(NOW - DAY) });
    assert.equal(await sweepSearchMisses(NOW), 1);
    assert.deepEqual(paths(), [`${SEARCH_MISSES}/recent`]);
  });
});

describe("a swept guest's uploads", () => {
  it("are deleted with the guest, and a folder that fails is kept for the retries", async () => {
    const asked: string[] = [];
    const bucket = {
      async deleteFiles({ prefix }: { prefix: string }) {
        asked.push(prefix);
        if (prefix === "users/g2/") throw new Error("busy");
      },
    };
    await forgetGuestUploads(["g1", "g2"], bucket);
    assert.deepEqual(asked, ["users/g1/", "users/g2/"]);
    const queued = [...fakes.db.docs.entries()].filter(([path]) => path.startsWith(`${PICTURE_DELETIONS}/`)).map(([, data]) => data.prefixes);
    assert.deepEqual(queued, [["users/g2/"]]);
  });
});
