import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decideTiers, readTiersRequest, type TiersRequest } from "../src/editorialTiers";

const items = [
  { title: "Arrival", imageUrl: "https://p/1.jpg", attribution: { source: "tmdb" }, tierIndex: null },
  { title: "Moon", imageUrl: null, tierIndex: 1 },
  { title: "Dune" },
];
const list = { updatedAt: 1000, tierCount: 2, items };
const ask = (over: Partial<TiersRequest> = {}): TiersRequest => ({ updatedAt: 1000, itemCount: 3, tiers: [0, null, 1], dryRun: false, ...over });

describe("readTiersRequest", () => {
  it("takes a tier or null per card, or null for the whole list", () => {
    assert.deepEqual(readTiersRequest({ updatedAt: 1000, itemCount: 3, tiers: [0, null, 1] }), { ok: true, request: ask() });
    assert.deepEqual(readTiersRequest({ updatedAt: 1000, itemCount: 3, tiers: null, dryRun: true }), { ok: true, request: ask({ tiers: null, dryRun: true }) });
  });

  it("says which part is not as expected", () => {
    const detail = (body: unknown) => {
      const read = readTiersRequest(body);
      return read.ok ? null : read.detail;
    };
    const whole = { updatedAt: 1000, itemCount: 3, tiers: [0, null, 1] };
    assert.equal(detail(null), "updatedAt");
    assert.equal(detail({ ...whole, updatedAt: "1000" }), "updatedAt");
    assert.equal(detail({ ...whole, itemCount: undefined }), "itemCount");
    // Left out is not "take them all off".
    assert.equal(detail({ updatedAt: 1000, itemCount: 3 }), "tiers");
    assert.equal(detail({ ...whole, tiers: [0, 1] }), "tiers: one per card");
    assert.equal(detail({ ...whole, tiers: [0, "S", 1] }), "tiers[1]");
    assert.equal(detail({ ...whole, tiers: [0, 1, -1] }), "tiers[2]");
    assert.equal(detail({ ...whole, dryRun: "yes" }), "dryRun");
  });
});

describe("decideTiers", () => {
  it("changes each card's tier and nothing else, in the same order", () => {
    const decision = decideTiers(list, ask());
    assert.equal(decision.kind, "ok");
    if (decision.kind !== "ok") return;
    assert.deepEqual(decision.items, [{ ...items[0], tierIndex: 0 }, { ...items[1], tierIndex: null }, { title: "Dune", tierIndex: 1 }]);
    assert.deepEqual([decision.previous, decision.changed], [[null, 1, null], 3]);
  });

  it("goes back with what it answered", () => {
    const first = decideTiers(list, ask());
    assert.ok(first.kind === "ok");
    const back = decideTiers({ ...list, items: first.items }, ask({ tiers: first.previous }));
    assert.ok(back.kind === "ok");
    assert.deepEqual([back.tiers, back.previous], [[null, 1, null], [0, null, 1]]);
  });

  it("takes every level off", () => {
    const decision = decideTiers(list, ask({ tiers: null }));
    assert.ok(decision.kind === "ok");
    assert.deepEqual([decision.tiers, decision.changed], [[null, null, null], 1]);
  });

  it("refuses a list that changed since, and a tier the list does not have", () => {
    assert.deepEqual(decideTiers({ ...list, updatedAt: 1001 }, ask()), { kind: "changed" });
    assert.deepEqual(decideTiers({ ...list, updatedAt: null }, ask()), { kind: "changed" });
    assert.deepEqual(decideTiers({ ...list, items: items.slice(1) }, ask()), { kind: "changed" });
    assert.deepEqual(decideTiers(list, ask({ tiers: [0, 2, null] })), { kind: "invalid", detail: "tiers[1]: the list has 2" });
  });
});
