import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { dropExpiredMarks, EXPIRED_MARKS_PER_READ, removalDocument, STARTED_MARK_LIFETIME_MS } from "../src/started";

/** B06 (Codex audit, 01.12.2026): a list begun again between the read and the removal of its old mark stays. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "warn", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const NOW = 1_800_000_000_000;
const OLD = NOW - STARTED_MARK_LIFETIME_MS - 1;
const path = (listId: string) => `accounts/me/started/${listId}`;
const mark = (reason: "discard" | "saved" | "done", at: number) => ({ ...removalDocument(reason, at, at) });

describe("expiredMarkCleanupPreservesRevivedGame", () => {
  it("keeps the list begun again under the old mark's id and removes the unchanged mark beside it", async () => {
    fakes.db.seed(path("revived"), mark("discard", OLD));
    fakes.db.seed(path("stale"), mark("done", OLD));
    // The read saw both as month-old marks; before the removal, "revived" was begun again on another device.
    const begun = { updatedAt: NOW, changedAt: NOW, removed: null, title: "Again" };
    fakes.db.seed(path("revived"), begun);

    assert.equal(await dropExpiredMarks("me", ["revived", "stale"], NOW), 1);
    assert.deepEqual(fakes.db.get(path("revived")), begun);
    assert.equal(fakes.db.get(path("stale")), undefined);
  });

  it("leaves a mark removed again since, which is young, and one already gone", async () => {
    fakes.db.seed(path("young"), mark("saved", NOW - 1000));
    assert.equal(await dropExpiredMarks("me", ["young", "gone"], NOW), 0);
    assert.ok(fakes.db.get(path("young")));
  });

  it("removes at most a bounded number per read", async () => {
    const ids = Array.from({ length: EXPIRED_MARKS_PER_READ + 5 }, (_, index) => `m${index}`);
    ids.forEach((id) => fakes.db.seed(path(id), mark("discard", OLD)));
    assert.equal(await dropExpiredMarks("me", ids, NOW), EXPIRED_MARKS_PER_READ);
  });
});
