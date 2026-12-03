import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { write } from "../src/boards";
import { MAX_BOARDS_PER_ACCOUNT } from "../src/sync";

/** B13 (Codex audit, 01.12.2026): a board back from its marker counts against the limit; an edit never does. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "warn", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const me = { uid: "u1", isAnonymous: false, name: "Me", picture: null, email: null } as Identity;
const board = (basedOn?: number) => ({
  title: "Sci-fi films",
  displayMode: "FLAT_RANKED",
  tiers: [{ uid: "tier-1", position: 0, label: "S", colorLight: "#B03A32", colorDark: "#F1948C" }],
  items: [{ uid: "item-1", tierUid: "tier-1", position: 0, title: "Arrival", source: "TMDB" }],
  ...(basedOn === undefined ? {} : { basedOn }),
});
const path = (id: string) => `accounts/u1/boards/${id}`;

function seedLive(count: number) {
  for (let at = 0; at < count; at += 1) fakes.db.seed(path(`live-${at}`), { ...board(), revision: 1, deleted: false });
}
const seedMarker = (id: string) => fakes.db.seed(path(id), { revision: 2, deleted: true, removal: "cloud", deviceName: null });

async function put(id: string, body: unknown) {
  const answer = { status: 0, body: {} as Record<string, unknown> };
  const response = {
    status: (code: number) => ((answer.status = code), response),
    json: (sent: Record<string, unknown>) => ((answer.body = sent), response),
    setHeader: () => response,
  };
  await write(response as never, me, id, body);
  return answer;
}

describe("revivalRespectsCapAndExistingEditsWork", () => {
  it("refuses a board back from its marker when the account already keeps the most", async () => {
    seedLive(MAX_BOARDS_PER_ACCOUNT);
    seedMarker("gone");
    const answer = await put("gone", board(2));
    assert.equal(answer.status, 409);
    assert.equal(answer.body.code, "TOO_MANY_BOARDS");
    assert.equal(fakes.db.get(path("gone"))?.deleted, true);
  });

  it("lets it back when there is room, as a new board would be", async () => {
    seedLive(MAX_BOARDS_PER_ACCOUNT - 1);
    seedMarker("gone");
    assert.equal((await put("gone", board(2))).status, 200);
    assert.equal(fakes.db.get(path("gone"))?.deleted, false);
    assert.equal((await put("new", board())).body.code, "TOO_MANY_BOARDS");
  });

  it("still saves an edit of a live board in an account over the limit", async () => {
    seedLive(MAX_BOARDS_PER_ACCOUNT + 1);
    const answer = await put("live-0", { ...board(1), title: "Edited" });
    assert.equal(answer.status, 200);
    assert.equal(fakes.db.get(path("live-0"))?.title, "Edited");
  });

  it("gives the last place to one of two boards coming back at once", async () => {
    seedLive(MAX_BOARDS_PER_ACCOUNT - 1);
    seedMarker("a");
    seedMarker("b");
    const answers = await Promise.all([put("a", board(2)), put("b", board(2))]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    const live = [...fakes.db.docs.entries()].filter(([key, data]) => key.startsWith("accounts/u1/boards/") && data.deleted === false);
    assert.equal(live.length, MAX_BOARDS_PER_ACCOUNT);
  });
});
