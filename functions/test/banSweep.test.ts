import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { FakeQuery, install, type Fakes } from "./fakeFirebase";
import { sweepExpiredBans } from "../src/banIdentities";

/** B18 (Codex audit, 01.12.2026): a ban extended between the sweep's read and its deletion stays. */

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
const DAY = 86_400_000;

describe("expiredBanSweepKeepsBanExtendedMeanwhile", () => {
  it("deletes the ban that ran out and keeps the one extended after the page was read", async () => {
    fakes.db.seed("bannedIdentities/extended", { uid: "u1", until: NOW - DAY, reason: "spam" });
    fakes.db.seed("bannedIdentities/expired", { uid: "u2", until: NOW - DAY, reason: "spam" });
    const get = FakeQuery.prototype.get;
    let extended = false;
    mock.method(FakeQuery.prototype, "get", async function (this: FakeQuery) {
      const page = await get.call(this);
      if (!extended) {
        // Staff extend the first ban while the sweep holds its page.
        extended = true;
        fakes.db.seed("bannedIdentities/extended", { uid: "u1", until: NOW + 7 * DAY, reason: "spam" });
      }
      return page;
    });
    assert.equal(await sweepExpiredBans(NOW), 1);
    assert.equal(fakes.db.get("bannedIdentities/extended")?.until, NOW + 7 * DAY);
    assert.equal(fakes.db.get("bannedIdentities/expired"), undefined);
  });

  it("keeps a ban made for ever meanwhile, and one already lifted is simply gone", async () => {
    fakes.db.seed("bannedIdentities/forever", { uid: "u1", until: NOW - 1, reason: "spam" });
    fakes.db.seed("bannedIdentities/lifted", { uid: "u2", until: NOW - 1, reason: "spam" });
    const get = FakeQuery.prototype.get;
    mock.method(FakeQuery.prototype, "get", async function (this: FakeQuery) {
      const page = await get.call(this);
      fakes.db.seed("bannedIdentities/forever", { uid: "u1", until: null, reason: "spam" });
      fakes.db.docs.delete("bannedIdentities/lifted");
      return page;
    });
    assert.equal(await sweepExpiredBans(NOW), 0);
    assert.equal(fakes.db.get("bannedIdentities/forever")?.until, null);
  });
});
