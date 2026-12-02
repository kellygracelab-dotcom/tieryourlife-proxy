import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { discardCopiesIn, isPhotoCopiedFrom } from "../src/publishedPictures";
import { deletePrefixesOrQueue, PICTURE_DELETIONS, retryPictureDeletions, STUCK_AFTER, type DeletableFile } from "../src/pictureDeletions";
import type { WebCdnPurge } from "../src/webCdnPurge";

/**
 * B04 (Codex audit, 01.12.2026): a copy of somebody's photograph whose deletion fails is kept and tried
 * again, also after the list that led to it is gone.
 */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

/** A bucket of named files, where a file in [failing] refuses its deletion as many times as it says. */
function bucketOf(names: string[], failing: Record<string, number> = {}) {
  const live = new Set(names);
  const left = { ...failing };
  const fileOf = (name: string): DeletableFile => ({
    name,
    async delete() {
      if ((left[name] ?? 0) > 0) {
        left[name] -= 1;
        throw Object.assign(new Error("Storage is busy"), { code: 503 });
      }
      if (!live.delete(name)) throw Object.assign(new Error("No such object"), { code: 404 });
    },
  });
  return {
    live,
    file: fileOf,
    async getFiles({ prefix }: { prefix: string }): Promise<[DeletableFile[]]> {
      return [[...live].filter((name) => name.startsWith(prefix)).map(fileOf)];
    },
    async deleteFiles({ prefix }: { prefix: string }) {
      const inside = [...live].filter((name) => name.startsWith(prefix));
      if (inside.some((name) => (left[name] ?? 0) > 0)) {
        inside.forEach((name) => (left[name] ?? 0) > 0 && (left[name] -= 1));
        throw new Error("Some files were not deleted");
      }
      inside.forEach((name) => live.delete(name));
    },
  };
}

const queued = () => [...fakes.db.docs.entries()].filter(([path]) => path.startsWith(`${PICTURE_DELETIONS}/`)).map(([, data]) => data);

describe("photoErasureRetainsFailedCopyForRetry", () => {
  it("keeps a copy whose deletion failed, and the retry deletes it after the list that led to it is gone", async () => {
    // List M holds two copies of L's author's photograph p1: the copy and the site's smaller one.
    const bucket = bucketOf(["published/M/L-p1", "published/M/w400/L-p1", "published/M/own"], { "published/M/w400/L-p1": 1 });
    const deleted = await discardCopiesIn(["M"], "L", bucket, isPhotoCopiedFrom, "erased");
    assert.deepEqual(deleted, ["published/M/L-p1"]);
    assert.ok(bucket.live.has("published/M/w400/L-p1"), "the refused one is still there");
    assert.deepEqual(queued().map((one) => [one.listId, one.reason, one.paths, one.prefixes, one.attempts]), [["L", "erased", ["published/M/w400/L-p1"], [], 0]]);

    // The erasure went on and deleted list L; the instance restarted. The quarter-hourly pass finds the copy by the queue alone.
    const notes: WebCdnPurge[] = [];
    const summary = await retryPictureDeletions(async (purge) => void notes.push(purge), bucket);
    assert.deepEqual(summary, { done: 1, left: 0, deleted: 1 });
    assert.equal(bucket.live.has("published/M/w400/L-p1"), false);
    assert.ok(bucket.live.has("published/M/own"), "the list's own picture stays");
    assert.deepEqual(queued(), []);
    assert.deepEqual(notes, [{ listId: "L", reason: "erased", paths: ["published/M/w400/L-p1"] }], "the site is told to clear it from the CDN");
  });

  it("counts a file already gone as deleted, and keeps trying one that still fails, saying so after some tries", async () => {
    await fakes.db.collection(PICTURE_DELETIONS).add({ at: 1, listId: "L", reason: "withdrawn", paths: ["published/M/gone", "published/M/stuck"], prefixes: [], attempts: STUCK_AFTER - 2 });
    const bucket = bucketOf(["published/M/stuck"], { "published/M/stuck": 99 });
    const errors: string[] = [];
    mock.method(console, "error", (line: string) => void errors.push(line));
    assert.deepEqual(await retryPictureDeletions(async () => undefined, bucket), { done: 0, left: 1, deleted: 1 });
    assert.deepEqual(queued()[0].paths, ["published/M/stuck"]);
    assert.equal(queued()[0].attempts, STUCK_AFTER - 1);
    assert.deepEqual(errors, []);
    await retryPictureDeletions(async () => undefined, bucket);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /PICTURE_DELETION_STUCK/);
    assert.doesNotMatch(errors[0], /published\//, "no names in the alarm");
  });

  it("keeps a whole folder that failed, and the retry deletes what is in it then", async () => {
    const bucket = bucketOf(["avatars/u1/face", "avatars/u1/w-1"], { "avatars/u1/face": 1 });
    await deletePrefixesOrQueue(["avatars/u1/"], { listId: "", reason: "erased" }, bucket);
    assert.deepEqual(queued().map((one) => one.prefixes), [["avatars/u1/"]]);
    const summary = await retryPictureDeletions(async () => undefined, bucket);
    assert.deepEqual(summary, { done: 1, left: 0, deleted: 2 });
    assert.equal(bucket.live.size, 0);
  });

  it("writes nothing when every deletion succeeds", async () => {
    const bucket = bucketOf(["published/M/L-p1"]);
    await discardCopiesIn(["M"], "L", bucket, isPhotoCopiedFrom, "erased");
    await deletePrefixesOrQueue(["users/u1/"], { listId: "", reason: "erased" }, bucket);
    assert.deepEqual(queued(), []);
    assert.deepEqual(await retryPictureDeletions(async () => undefined, bucket), { done: 0, left: 0, deleted: 0 });
  });
});
