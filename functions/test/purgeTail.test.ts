import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { noteWaiting, REASK_AFTER_MS, realPurgeNoteTools, WEB_CDN_PURGES } from "../src/webCdnPurge";

/** B19 (Codex audit, 01.12.2026): an old note still waiting behind many done ones is purged in the end. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const notes = () => [...fakes.db.docs.entries()].filter(([path]) => path.startsWith(`${WEB_CDN_PURGES}/`)).map(([path, data]) => ({ id: path.split("/")[1], ...data }) as Record<string, unknown> & { id: string });

/** The site's route as it is: its 200 newest, the ones with no doneAt done now. */
async function siteConsumes(atMs: number) {
  const newest = notes().sort((a, b) => (b.at as Timestamp).toMillis() - (a.at as Timestamp).toMillis()).slice(0, 200);
  for (const note of newest.filter((one) => one.doneAt === undefined)) {
    fakes.db.seed(`${WEB_CDN_PURGES}/${note.id}`, { ...fakes.db.get(`${WEB_CDN_PURGES}/${note.id}`), doneAt: Timestamp.fromMillis(atMs) });
  }
}

describe("pendingPurgeSurvivesCompletedHistory", () => {
  it("keeps asking for the old waiting note, and asks it again where the site looks, until it is done", async () => {
    fakes.db.seed(`${WEB_CDN_PURGES}/old`, { at: Timestamp.fromMillis(NOW - 3 * REASK_AFTER_MS), listId: "L", reason: "withdrawn", paths: ["published/L/a"], waiting: true });
    for (let at = 0; at < 250; at += 1) {
      fakes.db.seed(`${WEB_CDN_PURGES}/done-${at}`, { at: Timestamp.fromMillis(NOW - at * MINUTE), listId: `D${at}`, reason: "withdrawn", paths: [], doneAt: Timestamp.fromMillis(NOW) });
    }
    // Before: the 50 newest were all done, so nothing waited and nobody was called.
    assert.equal(await noteWaiting(NOW), true);
    const again = notes().find((note) => note.reaskedFrom === "old");
    assert.ok(again, "asked again as a new note");
    assert.deepEqual([again.listId, again.reason, again.paths, (again.at as Timestamp).toMillis()], ["L", "withdrawn", ["published/L/a"], NOW]);
    assert.equal(fakes.db.get(`${WEB_CDN_PURGES}/old`)?.reaskedAs, again.id);
    assert.equal(fakes.db.get(`${WEB_CDN_PURGES}/old`)?.waiting, undefined);

    // The site, called, does the new one; the next look loses its mark and asks nobody.
    await siteConsumes(NOW + MINUTE);
    assert.ok(fakes.db.get(`${WEB_CDN_PURGES}/${again.id}`)?.doneAt);
    assert.equal(await noteWaiting(NOW + 60 * MINUTE), false);
    assert.equal(fakes.db.get(`${WEB_CDN_PURGES}/${again.id}`)?.waiting, undefined);
    assert.equal(await noteWaiting(NOW + 120 * MINUTE), false);
  });

  it("leaves a young waiting note where it is, and marks every new note as waiting", async () => {
    await realPurgeNoteTools().askPurge({ listId: "L", reason: "withdrawn", paths: ["published/L/a"] });
    const [note] = notes();
    assert.equal(note.waiting, true);
    fakes.db.seed(`${WEB_CDN_PURGES}/${note.id}`, { ...fakes.db.get(`${WEB_CDN_PURGES}/${note.id}`), at: Timestamp.fromMillis(NOW - MINUTE) });
    assert.equal(await noteWaiting(NOW), true);
    assert.equal(notes().length, 1, "not asked again yet");
  });
});
