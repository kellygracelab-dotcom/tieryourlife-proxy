import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Response } from "express";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { settingsRoute } from "../src/settings";
import { contributesPublicly, forgetRulesSwitch, RULES_SWITCH, RULES_VERSION, rulesRefusal, rulesRequired } from "../src/rulesConsent";

/** Play's UGC policy (Codex audit PX10, 03.12.2026): the rules for public content, accepted before posting. */

const person = (uid: string, isAnonymous = false) => ({ uid, isAnonymous, name: null, picture: null, email: null, banKeys: [] }) as Identity;

async function settings(method: string, segments: string[], identity: Identity, body: unknown = undefined) {
  const sent: { status?: number; body?: Record<string, unknown> } = {};
  const response = {
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(json: Record<string, unknown>) {
      sent.body = json;
      return response;
    },
    setHeader: () => response,
  };
  await settingsRoute({ method, body }, response as unknown as Response, identity, segments);
  return sent;
}

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  forgetRulesSwitch();
});
afterEach(() => fakes.restore());

const require_ = async (required: boolean) => {
  await fakes.db.doc(RULES_SWITCH).set({ required });
  forgetRulesSwitch();
};

describe("the switch", () => {
  it("is off with no document, with one that says so, and when it cannot be read; on only when it says required", async () => {
    assert.equal(await rulesRequired(0, false), false);
    await require_(true);
    assert.equal(await rulesRequired(0, false), true);
    await require_(false);
    assert.equal(await rulesRequired(0, false), false);
  });

  it("is read at most once a minute, and every time under the demo emulators", async () => {
    await require_(false);
    assert.equal(await rulesRequired(0, false), false);
    await fakes.db.doc(RULES_SWITCH).set({ required: true });
    assert.equal(await rulesRequired(59_999, false), false);
    assert.equal(await rulesRequired(60_000, false), true);
    await fakes.db.doc(RULES_SWITCH).set({ required: false });
    assert.equal(await rulesRequired(60_001, true), false);
  });
});

describe("accepting the rules: GET /boards/settings and PUT /boards/settings/rules", () => {
  it("says which rules are in force and that none are accepted, then keeps the acceptance and its first time", async () => {
    const me = person("me");
    assert.deepEqual((await settings("GET", ["settings"], me)).body?.rules, { version: RULES_VERSION, acceptedVersion: null, acceptedAt: null, required: false });
    const accepted = await settings("PUT", ["settings", "rules"], me, { version: RULES_VERSION });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body?.acceptedVersion, RULES_VERSION);
    const at = accepted.body?.acceptedAt as number;
    assert.ok(at > 0);
    assert.deepEqual(fakes.db.get("accounts/me/settings/rules"), { version: RULES_VERSION, acceptedAt: at });
    const again = await settings("PUT", ["settings", "rules"], me, { version: RULES_VERSION });
    assert.equal(again.body?.acceptedAt, at, "accepting again keeps the first time");
    await require_(true);
    assert.deepEqual((await settings("GET", ["settings"], me)).body?.rules, { version: RULES_VERSION, acceptedVersion: RULES_VERSION, acceptedAt: at, required: true });
  });

  it("refuses words that are not the ones in force, a missing version, a guest, an erased account and other verbs", async () => {
    const me = person("me");
    const stale = await settings("PUT", ["settings", "rules"], me, { version: "2026-01-01" });
    assert.deepEqual([stale.status, stale.body?.code, (stale.body?.rules as { version: string }).version], [409, "RULES_CHANGED", RULES_VERSION]);
    assert.equal(fakes.db.get("accounts/me/settings/rules"), undefined);
    assert.deepEqual((await settings("PUT", ["settings", "rules"], me, {})).body?.detail, "version");
    assert.equal((await settings("PUT", ["settings", "rules"], person("guest", true), { version: RULES_VERSION })).status, 403);
    fakes.db.seed("erasedAccounts/gone", { erasedAt: 1 });
    assert.equal((await settings("PUT", ["settings", "rules"], person("gone"), { version: RULES_VERSION })).body?.code, "ACCOUNT_ERASED");
    assert.equal((await settings("GET", ["settings", "rules"], me)).status, 405);
  });
});

describe("which requests to lists put something before other people", () => {
  const LIST = "AbCdEfGhIjKlMnOpQrSt";
  const publicOnes: [string, string[]][] = [
    ["POST", []],
    ["POST", [LIST]],
    ["PUT", [LIST, "rankings", "mine"]],
    ["PATCH", []],
    ["POST", ["topics"]],
    ["POST", ["sections", "proposals"]],
  ];
  const others: [string, string[]][] = [
    ["GET", []],
    ["GET", [LIST]],
    ["GET", [LIST, "rankings"]],
    ["DELETE", [LIST]],
    ["DELETE", [LIST, "rankings", "mine"]],
    ["PUT", [LIST, "rankings", "someone", "like"]],
    ["POST", [LIST, "report"]],
    ["POST", [LIST, "take"]],
    ["POST", ["follow", "uid-1"]],
    ["POST", ["face"]],
    ["POST", ["stats"]],
    ["POST", ["classify"]],
    ["POST", ["pictures", "keep"]],
    ["POST", ["editorial"]],
    ["POST", ["reports"]],
  ];
  for (const [method, segments] of publicOnes) it(`${method} /lists/${segments.join("/")} does`, () => assert.equal(contributesPublicly(method, segments), true));
  for (const [method, segments] of others) it(`${method} /lists/${segments.join("/")} does not`, () => assert.equal(contributesPublicly(method, segments), false));
});

describe("a public contribution without the rules accepted", () => {
  const notStaff = async () => false;
  const contributions: [string, string, string[]][] = [
    ["a list", "POST", []],
    ["a ranking with its own photographs", "PUT", ["AbCdEfGhIjKlMnOpQrSt", "rankings", "mine"]],
    ["the public profile", "PATCH", []],
  ];

  it("goes through for everybody while the rules are not required, as every client today", async () => {
    for (const [, method, segments] of contributions) assert.equal(await rulesRefusal(person("me"), method, segments, notStaff), null);
  });

  for (const [what, method, segments] of contributions) {
    it(`refuses ${what} until the rules in force are accepted, once required`, async () => {
      await require_(true);
      const none = await rulesRefusal(person("me"), method, segments, notStaff);
      assert.deepEqual(none, { error: "Accept the rules for public content first", code: "RULES_NOT_ACCEPTED", rules: { version: RULES_VERSION, acceptedVersion: null, acceptedAt: null, required: true } });
      fakes.db.seed("accounts/me/settings/rules", { version: "2026-01-01", acceptedAt: 5 });
      const outdated = await rulesRefusal(person("me"), method, segments, notStaff);
      assert.equal(outdated?.code, "RULES_NOT_ACCEPTED");
      assert.equal(outdated?.rules.acceptedVersion, "2026-01-01", "the client sees the old ones were accepted and shows the new");
      fakes.db.seed("accounts/me/settings/rules", { version: RULES_VERSION, acceptedAt: 6 });
      assert.equal(await rulesRefusal(person("me"), method, segments, notStaff), null);
    });
  }

  it("never refuses staff, a guest (whom each route refuses itself) or anything private", async () => {
    await require_(true);
    assert.equal(await rulesRefusal(person("moderator"), "POST", [], async () => true), null);
    assert.equal(await rulesRefusal(person("guest", true), "POST", [], notStaff), null);
    assert.equal(await rulesRefusal(person("me"), "GET", ["AbCdEfGhIjKlMnOpQrSt"], notStaff), null);
    assert.equal(await rulesRefusal(person("me"), "POST", ["AbCdEfGhIjKlMnOpQrSt", "report"], notStaff), null);
  });
});
