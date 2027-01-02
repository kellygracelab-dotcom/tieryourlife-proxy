import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { finishOwnUnpublishing, finishStaleUnpublishings, finishUnpublishing, STALE_AFTER_MS, UNPUBLISHINGS, unpublishingRecord, type UnpublishingTools } from "../src/unpublishing";
import type { WebCdnPurge } from "../src/webCdnPurge";

/** B05 (Codex audit, 01.12.2026): a withdrawal stopped after the list's document went is finished by the next try. */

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

/** A list "L" with two public files and one ranking, where each step named in [failOnce] fails the first time. */
function world(failOnce: (keyof UnpublishingTools)[] = []) {
  const files = new Set(["published/L/a", "published/L/w400/a"]);
  const rankings = new Set(["L_r1"]);
  const notes: WebCdnPurge[] = [];
  const failing = new Set(failOnce);
  const step = <T>(name: keyof UnpublishingTools, work: () => T): Promise<T> => {
    if (failing.delete(name)) return Promise.reject(new Error(`${name} failed`));
    return Promise.resolve(work());
  };
  const tools: UnpublishingTools = {
    publishedFilesOf: (listId) => step("publishedFilesOf", () => [...files].filter((path) => path.startsWith(`published/${listId}/`))),
    discardPictures: () => step("discardPictures", () => void files.clear()),
    notePurge: (purge) => step("notePurge", () => void notes.push(purge)),
    discardRankingsOf: () => step("discardRankingsOf", () => void rankings.clear()),
    discardNotes: () => step("discardNotes", () => undefined),
  };
  return { files, rankings, notes, tools };
}

const record = () => fakes.db.get(`${UNPUBLISHINGS}/L`);

describe("unpublishResumesAfterMetadataCommit", () => {
  for (const failing of ["publishedFilesOf", "discardPictures", "notePurge", "discardRankingsOf", "discardNotes"] as const) {
    it(`finishes every step when ${failing} failed the first time`, async () => {
      // The batch removed the list and wrote this; then the instance went on.
      fakes.db.seed(`${UNPUBLISHINGS}/L`, unpublishingRecord("L", "me", NOW));
      const { files, rankings, notes, tools } = world([failing]);
      await assert.rejects(finishUnpublishing("L", tools));
      assert.ok(record(), "kept for the next try");

      // The author's DELETE again, which before answered 204 and did nothing.
      assert.equal(await finishOwnUnpublishing("L", "me", tools), true);
      assert.equal(files.size, 0);
      assert.equal(rankings.size, 0);
      assert.deepEqual(notes.at(-1), { listId: "L", reason: "withdrawn", paths: ["published/L/a", "published/L/w400/a"] }, "the CDN note still names the files, though they are gone");
      assert.equal(record(), undefined);

      // A third try is the same outcome and does nothing.
      const notesBefore = notes.length;
      assert.equal(await finishOwnUnpublishing("L", "me", tools), false);
      assert.equal(notes.length, notesBefore);
    });
  }

  it("is finished only for its author; anybody else's DELETE of a gone list leaves it", async () => {
    fakes.db.seed(`${UNPUBLISHINGS}/L`, unpublishingRecord("L", "me", NOW));
    const { files, tools } = world();
    assert.equal(await finishOwnUnpublishing("L", "someone", tools), false);
    assert.equal(files.size, 2);
    assert.ok(record());
  });

  it("the quarter-hourly pass finishes the stale ones and leaves a running one and a failing one", async () => {
    fakes.db.seed(`${UNPUBLISHINGS}/L`, unpublishingRecord("L", "me", NOW - STALE_AFTER_MS - 1));
    fakes.db.seed(`${UNPUBLISHINGS}/Fresh`, unpublishingRecord("Fresh", "me", NOW - 1000));
    const { files, notes, tools } = world();
    assert.deepEqual(await finishStaleUnpublishings(tools, NOW), { finished: 1, failed: 0 });
    assert.equal(files.size, 0);
    assert.equal(notes.length, 1);
    assert.ok(fakes.db.get(`${UNPUBLISHINGS}/Fresh`), "a withdrawal still under way is not raced");

    fakes.db.seed(`${UNPUBLISHINGS}/L`, unpublishingRecord("L", "me", NOW - STALE_AFTER_MS - 1));
    const broken = world(["discardPictures"]);
    assert.deepEqual(await finishStaleUnpublishings(broken.tools, NOW), { finished: 0, failed: 1 });
    assert.ok(record(), "left for the next pass");
  });
});
