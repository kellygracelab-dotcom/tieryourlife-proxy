import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sweepAccount, uploadOwners } from "../src/sweepPictures";
import { picturesOfStarted, UNCLAIMED_KEEP_MS } from "../src/pictures";
import { RETIRED_AT } from "../src/publishedPictures";

/** Codex audit PX23 (03.12.2026): uploads of accounts that keep no board are found; a live picture stays. */

const UID = "owner-uid";
const NOW = Date.parse("2026-12-03T09:00:00Z");
const own = (id: string) => `https://firebasestorage.googleapis.com/v0/b/tieryourlife.firebasestorage.app/o/users%2F${UID}%2Fpictures%2F${id}?alt=media&token=t`;

function bucketWith(files: { id: string; retiredAtMs: number | null }[]) {
  const deleted: string[] = [];
  const marks: Record<string, string | null> = {};
  const stored = files.map(({ id, retiredAtMs }) => ({
    name: `users/${UID}/pictures/${id}`,
    metadata: { timeCreated: new Date(NOW - 2 * UNCLAIMED_KEEP_MS).toISOString(), metadata: retiredAtMs === null ? {} : { [RETIRED_AT]: String(retiredAtMs) } },
    async setMetadata(update: { metadata: Record<string, string | null> }) {
      marks[id] = update.metadata[RETIRED_AT] ?? null;
    },
    async delete() {
      deleted.push(id);
    },
  }));
  return { bucket: { getFiles: async () => [stored] as [typeof stored] }, deleted, marks };
}

/** An account with no boards and the given Continue entries. */
function dbWith(started: Record<string, unknown>[]) {
  const docs = (list: Record<string, unknown>[]) => ({ forEach: (each: (doc: { get: (field: string) => unknown; data: () => Record<string, unknown> }) => void) => list.forEach((data) => each({ get: (field) => data[field], data: () => data })) });
  return {
    collection: () => ({ doc: () => ({ collection: (name: string) => ({ get: async () => docs(name === "started" ? started : []) }) }) }),
  };
}

const LONG_AGO = NOW - UNCLAIMED_KEEP_MS - 60_000;

describe("an account's uploads with no board kept", () => {
  it("are listed by the bucket's folders, page by page", async () => {
    const asked: Record<string, unknown>[] = [];
    const pages = [
      { prefixes: ["users/a/", "users/b/"], nextPageToken: "next" },
      { prefixes: ["users/c/"] },
    ];
    const bucket = { getFiles: async (query: Record<string, unknown>) => (asked.push(query), [[], null, pages[asked.length - 1]]) };
    assert.deepEqual(await uploadOwners(bucket), ["a", "b", "c"]);
    assert.deepEqual(asked.map((query) => [query.prefix, query.delimiter, query.autoPaginate, query.pageToken]), [["users/", "/", false, undefined], ["users/", "/", false, "next"]]);
  });

  it("are marked, and held rather than removed while removing is off", async () => {
    const { bucket, deleted, marks } = bucketWith([{ id: "new", retiredAtMs: null }, { id: "old", retiredAtMs: LONG_AGO }]);
    const done = await sweepAccount(bucket as never, dbWith([]) as never, UID, NOW, { remove: false });
    assert.deepEqual(deleted, []);
    assert.equal(marks.new, String(NOW));
    assert.equal(done.held, 1);
    assert.equal(done.removed, 0);
  });

  it("go once the owner switches removing on, except what a Continue entry still shows", async () => {
    const { bucket, deleted } = bucketWith([{ id: "old", retiredAtMs: LONG_AGO }, { id: "shown", retiredAtMs: LONG_AGO }, { id: "cover", retiredAtMs: LONG_AGO }]);
    const started = [{ picture: own("cover"), pictures: [own("shown"), "https://image.tmdb.org/t/p/w342/a.jpg", 7] }, { last: 3 }];
    const done = await sweepAccount(bucket as never, dbWith(started) as never, UID, NOW, { remove: true });
    assert.deepEqual(deleted, ["old"]);
    assert.equal(done.unretired, 2);
  });

  it("reads a Continue entry's own pictures by address, and nobody else's", () => {
    const other = own("x").replace(`users%2F${UID}`, "users%2Fsomeone");
    assert.deepEqual(picturesOfStarted({ picture: own("a"), pictures: [own("b"), other, null] }, UID), ["a", "b"]);
    assert.deepEqual(picturesOfStarted({}, UID), []);
  });
});
