import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { readPlay } from "../src/sync";

interface Vector {
  about: string;
  game: Record<string, unknown>;
  canonical: string;
  boardText: string;
  sha256: string;
}

const { cases } = JSON.parse(readFileSync(join(__dirname, "..", "..", "test", "play-fingerprint-vectors.json"), "utf-8")) as { cases: Vector[] };

/** Fixed when a game starts, so the clients leave them out (CONTRACT, New games and "Place into"). */
const LEFT_OUT = ["tiers", "groups", "into", "leaveRest"];

describe("the shared examples of a game in a board's fingerprint", () => {
  for (const { about, game, canonical, boardText, sha256 } of cases) {
    it(about, () => {
      const read = readPlay(game);
      // The key order too: a client takes the fingerprint from what the API answered.
      assert.equal(JSON.stringify(read), JSON.stringify(game));
      assert.equal(JSON.stringify(Object.fromEntries(Object.entries(read!).filter(([key]) => !LEFT_OUT.includes(key)))), canonical);
      assert.equal(boardText, `1:u|1:T|4:WRAP|~|~|~|~|~|${canonical.length}:${canonical}|`);
      assert.equal(createHash("sha256").update(boardText, "utf8").digest("hex"), sha256);
    });
  }
});
