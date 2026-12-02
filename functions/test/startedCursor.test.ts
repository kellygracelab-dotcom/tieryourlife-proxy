import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { STARTED_CLOCK, startedRoute, versionAfter } from "../src/started";

/**
 * B07 (Codex audit, 01.12.2026): a device that keeps the largest `updatedAt`
 * it has seen and asks for `since` it never misses a write that lands later,
 * whatever the clock of the instance that wrote it said (03.12.2026).
 */

const NOW = 1_800_000_000_000;
const me = { uid: "reader-uid", isAnonymous: false, name: null, picture: null, email: null, banKeys: [] } as Identity;

function body(changedAt: number) {
  return {
    basedOn: null,
    changedAt,
    listVersion: NOW - 100_000,
    itemCount: 3,
    tierCount: 2,
    title: "Somebody's list",
    picture: null,
    pictures: [],
    category: "film_tv",
    rows: [[0], [1]],
    play: null,
  };
}

let fakes: Fakes;
let clock = NOW;
beforeEach(() => {
  fakes = install();
  clock = NOW;
  mock.method(Date, "now", () => clock);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

async function route(method: string, segments: string[], query: Record<string, unknown> = {}, sent: unknown = undefined) {
  const answer = { status: 0, body: {} as Record<string, unknown> };
  const response = {
    setHeader: () => response,
    status(code: number) {
      answer.status = code;
      return response;
    },
    json(json: Record<string, unknown>) {
      answer.body = json;
      return response;
    },
  };
  await startedRoute({ method, body: sent, query }, response as never, me, segments);
  return answer;
}

const put = (listId: string, at: number) => route("PUT", ["started", listId], {}, body(at));
type Seen = { listId: string; updatedAt: number };
async function changesSince(since: number | null) {
  const answer = await route("GET", ["started"], since === null ? {} : { since: String(since) });
  assert.equal(answer.status, 200);
  return { started: answer.body.started as Seen[], removed: answer.body.removed as Seen[] };
}
const largest = (seen: { started: Seen[]; removed: Seen[] }, before: number) => Math.max(before, ...[...seen.started, ...seen.removed].map((one) => one.updatedAt));

describe("continueCursorIncludesLateAndEqualTimeCommits", () => {
  it("gives a write that lands after the read, from an instance whose clock is behind, a version past everything read", async () => {
    assert.equal((await put("listA", NOW - 5)).status, 200);
    const first = await changesSince(null);
    const since = largest(first, 0);
    // Another instance, its clock two seconds behind, lands its write only now.
    clock = NOW - 2_000;
    assert.equal((await put("listB", NOW - 2_005)).status, 200);
    const next = await changesSince(since);
    assert.deepEqual(next.started.map((one) => one.listId), ["listB"]);
    assert.ok(next.started[0].updatedAt > since);
  });

  it("never gives two lists one version when the server's time stands still, so a strict cursor misses neither", async () => {
    await put("listA", NOW - 5);
    const since = largest(await changesSince(null), 0);
    await put("listB", NOW - 4);
    await put("listC", NOW - 3);
    const next = await changesSince(since);
    assert.deepEqual(next.started.map((one) => one.listId).sort(), ["listB", "listC"]);
    const versions = next.started.map((one) => one.updatedAt);
    assert.equal(new Set(versions).size, 2);
  });

  it("moves the cursor on for a removal as for a write", async () => {
    await put("listA", NOW - 5);
    await put("listB", NOW - 4);
    const seen = await changesSince(null);
    const since = largest(seen, 0);
    const versionA = seen.started.find((one) => one.listId === "listA")!.updatedAt;
    clock = NOW - 10_000;
    const removed = await route("DELETE", ["started", "listA"], { reason: "discard", basedOn: String(versionA), changedAt: String(NOW - 10_001) });
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    const next = await changesSince(since);
    assert.deepEqual(next.removed.map((one) => one.listId), ["listA"]);
  });

  it("keeps the clock out of every answer and out of the routes", async () => {
    await put("listA", NOW - 5);
    assert.ok(fakes.db.get(`accounts/${me.uid}/started/${STARTED_CLOCK}`));
    const all = await changesSince(null);
    assert.deepEqual([...all.started, ...all.removed].map((one) => one.listId), ["listA"]);
    assert.equal((await route("GET", ["started", STARTED_CLOCK])).status, 400);
    assert.equal((await route("PUT", ["started", STARTED_CLOCK], {}, body(NOW))).status, 400);
  });

  it("still answers the old form: no since gives everything, a since gives what is newer", async () => {
    await put("listA", NOW - 5);
    const versionA = (await changesSince(null)).started[0].updatedAt;
    clock = NOW + 1_000;
    await put("listB", NOW + 995);
    assert.deepEqual((await changesSince(versionA)).started.map((one) => one.listId), ["listB"]);
    assert.equal((await changesSince(null)).started.length, 2);
  });

  it("works out a version past the list's own and the account's clock", () => {
    assert.equal(versionAfter(null, null, NOW), NOW);
    assert.equal(versionAfter(NOW + 5, null, NOW), NOW + 6);
    assert.equal(versionAfter(null, NOW + 9, NOW), NOW + 10);
    assert.equal(versionAfter(NOW - 9, NOW - 20, NOW), NOW);
  });
});
