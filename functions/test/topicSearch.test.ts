import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { searchFieldsFor, searchQueryOf } from "../src/search";

/** B17 (Codex audit, 01.12.2026): topic search finds the approved best match wherever it stands among the candidates. */

let searchTopics: typeof import("../src/community").searchTopics;
before(async () => {
  process.env.MODERATOR_UID = "owner-uid";
  process.env.MODERATOR_EMAIL = "";
  ({ searchTopics } = await import("../src/community"));
});

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

// Seeded in id order, which is the order a plain query hands them out in.
const topic = (id: string, name: string, status: string, followerCount: number) =>
  fakes.db.seed(`topics/${id}`, { name, status, followerCount, listCount: 1, ...searchFieldsFor([name]) });
const names = async (typed: string, limit: number) => (await searchTopics(searchQueryOf(typed)!, limit)).map((doc) => doc.get("name"));

describe("topicSearchFindsApprovedBestMatchPastWindow", () => {
  it("finds the approved match behind three that do not match", async () => {
    topic("a1", "Space films", "pending", 50);
    topic("a2", "Space films old", "rejected", 40);
    topic("a3", "Space games", "approved", 30);
    topic("b1", "Space films", "approved", 0);
    assert.deepEqual(await names("space films", 1), ["Space films"]);
  });

  it("puts the most followed match first, however late it comes", async () => {
    topic("a1", "Space films", "approved", 1);
    topic("a2", "Space games", "approved", 70);
    topic("a3", "Space games two", "approved", 60);
    topic("a4", "Space games three", "approved", 50);
    topic("z9", "Space films classic", "approved", 9);
    assert.deepEqual(await names("space films", 1), ["Space films classic"]);
    assert.deepEqual(await names("space films", 2), ["Space films classic", "Space films"]);
  });

  it("answers with what it found once the windows are read", async () => {
    for (let at = 0; at < 450; at += 1) topic(`m${String(at).padStart(3, "0")}`, `Space games ${at}`, "approved", 1000 - at);
    topic("z", "Space films", "approved", 0);
    assert.deepEqual(await names("space films", 1), [], "past the last window, as a bound on what one search reads");
    assert.deepEqual(await names("space", 2), ["Space games 0", "Space games 1"]);
  });
});
