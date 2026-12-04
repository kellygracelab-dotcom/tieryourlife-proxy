import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicNameOf } from "../src/auth";
import { ownAuthor, shownAuthor } from "../src/anonymous";
import { bylineOf, editorialByline } from "../src/editorial";
import { authorRanking } from "../src/rankingLikes";
import type { Identity } from "../src/auth";

/** BU12 (Codex audit, 01.12.2026): the service's "Anonymous" for no name can be told from a person called Anonymous. */

const person = (name: string | null) => ({ uid: "u1", isAnonymous: false, name, picture: null, email: null }) as Identity;

describe("unnamedRankingLocalizesWithoutRenamingRealAuthor", () => {
  it("stores the same name as before, marked only when the service chose it", () => {
    assert.deepEqual(publicNameOf(person(null)), { name: "Anonymous", missing: true });
    assert.deepEqual(publicNameOf(person("   ")), { name: "   ", missing: true }, "a blank name stays as old clients knew it");
    assert.deepEqual(publicNameOf(person("")), { name: "", missing: true });
    assert.deepEqual(publicNameOf(person("Anonymous")), { name: "Anonymous", missing: false }, "a person called Anonymous keeps the name");
    assert.deepEqual(publicNameOf(person("Оля")), { name: "Оля", missing: false });
  });

  it("carries the mark on a named list, never on an anonymous or a house list, and false on old records", () => {
    const list = { authorUid: "u1", authorName: "Anonymous", authorPhotoUrl: null };
    assert.equal(shownAuthor({ ...list, authorNameMissing: true }).authorNameMissing, true);
    assert.equal("authorNameMissing" in shownAuthor({ ...list, authorNameMissing: true, anonymous: true }), false);
    assert.equal(shownAuthor({ ...list, authorNameMissing: true, anonymous: true }).authorName, "");
    assert.equal("authorNameMissing" in shownAuthor(list), false, "a record from before the mark reads as a name given, and the answer is as before");
    assert.equal(ownAuthor({ ...list, authorNameMissing: true }).authorNameMissing, true);
    assert.equal(bylineOf(person(null)).nameMissing, true);
    assert.equal(bylineOf(person("Anonymous")).nameMissing, false);
    assert.equal(editorialByline("owner").nameMissing, false);
  });

  it("puts it on the author's own placing at the head of the rankings", () => {
    const placing = (authorNameMissing: boolean, anonymous = false) =>
      authorRanking({ authorUid: "u1", authorName: "Anonymous", authorPhotoUrl: null, anonymous, authorNameMissing, tiers: [], items: [] } as never, 0, { uid: "x", isAnonymous: false });
    assert.equal(placing(true).authorNameMissing, true);
    assert.equal("authorNameMissing" in placing(false), false);
    assert.equal("authorNameMissing" in placing(true, true), false);
  });
});
