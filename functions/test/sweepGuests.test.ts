import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { UserRecord } from "firebase-admin/auth";
import { deleteStillAbandoned } from "../src/sweep";
import { ABANDONED_AFTER_MS } from "../src/guests";

/** B02 (Codex audit, 01.12.2026): a guest listed for the sweep is read again right before it goes. */

const NOW = Date.parse("2026-12-03T09:00:00Z");
const LONG_AGO = new Date(NOW - ABANDONED_AFTER_MS - 60_000).toUTCString();

function guest(uid: string, lastRefresh = LONG_AGO, providers: string[] = []): UserRecord {
  return {
    uid,
    providerData: providers.map((providerId) => ({ providerId, uid: `${providerId}-${uid}` })),
    metadata: { creationTime: LONG_AGO, lastSignInTime: LONG_AGO, lastRefreshTime: lastRefresh },
  } as unknown as UserRecord;
}

/** Auth as the sweep finds it, where `between` changes a user after the listing and before the reading again. */
function fakeAuth(users: UserRecord[], options: { failDeleting?: string[] } = {}) {
  const live = new Map(users.map((user) => [user.uid, user]));
  const asked: string[][] = [];
  const deletions: string[][] = [];
  return {
    live,
    asked,
    deletions,
    async getUsers(identifiers: { uid: string }[]) {
      asked.push(identifiers.map((one) => one.uid));
      return { users: identifiers.flatMap((one) => (live.has(one.uid) ? [live.get(one.uid)!] : [])), notFound: [] };
    },
    async deleteUsers(uids: string[]) {
      deletions.push([...uids]);
      const errors = uids.flatMap((uid, index) => (options.failDeleting?.includes(uid) ? [{ index, error: new Error("busy") }] : []));
      uids.filter((uid) => !options.failDeleting?.includes(uid)).forEach((uid) => live.delete(uid));
      return { successCount: uids.length - errors.length, failureCount: errors.length, errors };
    },
  };
}

describe("linkedAccountSurvivesPendingGuestCleanup", () => {
  it("keeps a guest that linked Google after the listing, and its ledger with it; an abandoned guest beside it goes", async () => {
    const auth = fakeAuth([guest("linked"), guest("abandoned")]);
    // The listing found both abandoned; then one linked a Google account.
    auth.live.set("linked", guest("linked", LONG_AGO, ["google.com"]));
    const result = await deleteStillAbandoned(auth as never, ["linked", "abandoned"], NOW);
    assert.deepEqual(result, { deleted: ["abandoned"], failures: [], kept: 1 });
    assert.deepEqual(auth.deletions, [["abandoned"]], "the linked account is never sent for deletion");
    assert.ok(auth.live.has("linked"));
  });

  it("the sweep takes the shared cards of the guests it deleted, and of nobody it kept", () => {
    const sweep = readFileSync(join(__dirname, "..", "..", "src", "sweep.ts"), "utf8");
    assert.match(sweep, /const \{ deleted, failures, kept \} = await deleteStillAbandoned\([\s\S]*await removeSharedCardsOf\(deleted\)/);
  });

  it("keeps a guest that opened the app since the listing", async () => {
    const auth = fakeAuth([guest("back")]);
    auth.live.set("back", guest("back", new Date(NOW - 1_000).toUTCString()));
    assert.deepEqual(await deleteStillAbandoned(auth as never, ["back"], NOW), { deleted: [], failures: [], kept: 1 });
    assert.deepEqual(auth.deletions, []);
  });

  it("leaves out one already gone, and reports one Auth could not delete for tomorrow", async () => {
    const auth = fakeAuth([guest("one"), guest("busy")], { failDeleting: ["busy"] });
    const result = await deleteStillAbandoned(auth as never, ["gone-already", "one", "busy"], NOW);
    assert.deepEqual(result, { deleted: ["one"], failures: ["busy"], kept: 1 });
  });

  it("reads them again a hundred at a time and deletes a thousand at a time", async () => {
    const uids = Array.from({ length: 1_150 }, (_, at) => `g${at}`);
    const auth = fakeAuth(uids.map((uid) => guest(uid)));
    const result = await deleteStillAbandoned(auth as never, uids, NOW);
    assert.equal(result.deleted.length, 1_150);
    assert.ok(auth.asked.every((batch) => batch.length <= 100));
    assert.deepEqual(auth.deletions.map((batch) => batch.length), [1_000, 150]);
  });
});
