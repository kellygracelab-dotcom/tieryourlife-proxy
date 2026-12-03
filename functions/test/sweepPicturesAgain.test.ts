import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sweepAccount } from "../src/sweepPictures";
import { UNCLAIMED_KEEP_MS } from "../src/pictures";
import { RETIRED_AT } from "../src/publishedPictures";

/** B08 (Codex audit, 01.12.2026): the boards are read again right before a picture is deleted. */

const UID = "owner-uid";
const NOW = Date.parse("2026-12-03T09:00:00Z");
const LONG_RETIRED = String(NOW - UNCLAIMED_KEEP_MS - 60_000);

function bucketWith(ids: string[]) {
  const deleted: string[] = [];
  const marks: Record<string, string | null> = {};
  const files = ids.map((id) => ({
    name: `users/${UID}/pictures/${id}`,
    metadata: { timeCreated: new Date(NOW - 2 * UNCLAIMED_KEEP_MS).toISOString(), metadata: { [RETIRED_AT]: LONG_RETIRED } },
    async setMetadata(update: { metadata: Record<string, string | null> }) {
      Object.assign(marks, { [id]: update.metadata[RETIRED_AT] });
    },
    async delete() {
      deleted.push(id);
    },
  }));
  return { bucket: { getFiles: async () => [files] as [typeof files] }, deleted, marks };
}

/** Each read of the boards gives the next of [reads]: the account's boards as they stood at that moment. */
function dbReading(reads: Record<string, unknown>[][]) {
  let read = 0;
  const db = {
    collection: () => ({
      doc: () => ({
        collection: (name: string) => name !== "boards" ? { get: async () => ({ forEach: () => undefined }) } : ({
          get: async () => {
            const boards = reads[Math.min(read, reads.length - 1)];
            read += 1;
            return { forEach: (each: (board: { get: (field: string) => unknown; data: () => Record<string, unknown> }) => void) => boards.forEach((data) => each({ get: (field) => data[field], data: () => data })) };
          },
        }),
      }),
    }),
  };
  return { db, reads: () => read };
}

describe("restoredPictureReferenceSurvivesCleanup", () => {
  it("keeps a long-retired picture a board named again after the first read, and deletes the one still unclaimed", async () => {
    const { bucket, deleted, marks } = bucketWith(["restored", "unclaimed"]);
    const before = [{ items: [{ title: "Typed" }] }];
    const after = [{ items: [{ title: "Back", pictureId: "restored" }] }];
    const { db, reads } = dbReading([before, after]);
    const done = await sweepAccount(bucket as never, db as never, UID, NOW);
    assert.deepEqual(deleted, ["unclaimed"]);
    assert.deepEqual(marks, { restored: null }, "named again: its mark is dropped");
    assert.equal(done.removed, 1);
    assert.equal(reads(), 2);
  });

  it("deletes nothing when the account reached its board limit meanwhile", async () => {
    const { bucket, deleted } = bucketWith(["unclaimed"]);
    const full = Array.from({ length: 200 }, () => ({ items: [] as unknown[] }));
    const { db } = dbReading([[], full]);
    await sweepAccount(bucket as never, db as never, UID, NOW);
    assert.deepEqual(deleted, []);
  });

  it("reads the boards once when there is nothing to delete", async () => {
    const { bucket } = bucketWith([]);
    const { db, reads } = dbReading([[]]);
    await sweepAccount(bucket as never, db as never, UID, NOW);
    assert.equal(reads(), 0, "no files, no read");
    const two = bucketWith(["named"]);
    const named = dbReading([[{ items: [{ title: "x", pictureId: "named" }] }]]);
    await sweepAccount(two.bucket as never, named.db as never, UID, NOW);
    assert.equal(named.reads(), 1);
    assert.deepEqual(two.deleted, []);
  });
});
