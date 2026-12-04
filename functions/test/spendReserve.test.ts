import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { forgetSpendReserve, noteVisionLooks, reserveOf, SPEND_RESERVE, spendReserve, WEB_MONTHLY_DEFAULT } from "../src/spendReserve";
import { decideWeb, WEB_MONTHLY_CEILING } from "../src/pictureSources";

/** Codex audit PX26 (03.12.2026): the project's reserve for what it pays by the unit; a required check is never refused by it. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  forgetSpendReserve();
});
afterEach(() => fakes.restore());

const NOW = Date.UTC(2026, 11, 3, 12);

async function errors(run: () => Promise<void>): Promise<string[]> {
  const lines: string[] = [];
  const error = console.error;
  console.error = (line: string) => void lines.push(line);
  try {
    await run();
  } finally {
    console.error = error;
  }
  return lines;
}

describe("the owner's reserves", () => {
  it("are read only as whole numbers; the web search keeps fifty thousand and Vision has none without them", () => {
    assert.equal(WEB_MONTHLY_DEFAULT, WEB_MONTHLY_CEILING);
    assert.deepEqual(reserveOf(undefined), { visionPerMonth: null, webSearchPerMonth: 50_000 });
    assert.deepEqual(reserveOf({ visionPerMonth: 30_000, webSearchPerMonth: 2_000 }), { visionPerMonth: 30_000, webSearchPerMonth: 2_000 });
    assert.deepEqual(reserveOf({ visionPerMonth: "lots", webSearchPerMonth: -1 }), { visionPerMonth: null, webSearchPerMonth: 50_000 });
    assert.deepEqual(reserveOf({ visionPerMonth: 1.5, webSearchPerMonth: 0 }), { visionPerMonth: null, webSearchPerMonth: 0 });
  });

  it("are read at most once a minute", async () => {
    fakes.db.seed(SPEND_RESERVE, { webSearchPerMonth: 10 });
    assert.equal((await spendReserve(NOW)).webSearchPerMonth, 10);
    fakes.db.seed(SPEND_RESERVE, { webSearchPerMonth: 20 });
    assert.equal((await spendReserve(NOW + 59_000)).webSearchPerMonth, 10);
    assert.equal((await spendReserve(NOW + 61_000)).webSearchPerMonth, 20);
  });

  it("stop the optional web search at the owner's month, not before", () => {
    const base = { scope: "all" as const, forced: false, goodMatches: 0, configured: true, offUntilMs: 0, nowMs: 1, usedToday: 0, usedThisMonth: 1_999 };
    assert.equal(decideWeb({ ...base, monthlyCeiling: 2_000 }), "ask");
    assert.equal(decideWeb({ ...base, usedThisMonth: 2_000, monthlyCeiling: 2_000 }), "off");
    assert.equal(decideWeb({ ...base, usedThisMonth: 2_000 }), "ask");
    assert.equal(decideWeb({ ...base, usedThisMonth: WEB_MONTHLY_CEILING }), "off");
  });
});

describe("Vision's looks", () => {
  it("are counted for the month, and nothing is said without a reserve", async () => {
    const said = await errors(async () => {
      await noteVisionLooks(16, NOW);
      await noteVisionLooks(3, NOW);
      await noteVisionLooks(0, NOW);
    });
    assert.equal(fakes.db.get("projectSpend/2026-12")?.vision, 19);
    assert.deepEqual(said, []);
  });

  it("past the reserve tell the owner once an hour and are never refused", async () => {
    fakes.db.seed(SPEND_RESERVE, { visionPerMonth: 20 });
    fakes.db.seed("projectSpend/2026-12", { vision: 18 });
    const said = await errors(async () => {
      await noteVisionLooks(2, NOW);
      await noteVisionLooks(5, NOW + 1_000);
      await noteVisionLooks(5, NOW + 2_000);
      await noteVisionLooks(1, NOW + 61 * 60_000);
    });
    assert.equal(fakes.db.get("projectSpend/2026-12")?.vision, 31);
    assert.equal(said.length, 2);
    assert.deepEqual(JSON.parse(said[0]!), { severity: "ERROR", message: "SPEND_RESERVE", service: "vision", month: "2026-12", used: 25, reserve: 20 });
  });

  it("never fail the check when they cannot be counted", async () => {
    const warn = console.warn;
    const warned: unknown[] = [];
    console.warn = (...args: unknown[]) => void warned.push(args);
    fakes.restore();
    try {
      // No Firestore at all: the count is lost, the look goes on.
      await noteVisionLooks(4, NOW);
    } finally {
      console.warn = warn;
      fakes = install();
    }
    assert.equal(warned.length, 1);
  });
});
