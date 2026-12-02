import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { likeCursor } from "../src/rankingLikes";

/**
 * B03 (Codex audit, 01.12.2026): the rankings of a list are as visible as the
 * list is, on every page, with its author or without (03.12.2026).
 */

const OWNER_UID = "owner-uid";
let readRankings: typeof import("../src/community").readRankings;

before(async () => {
  process.env.MODERATOR_UID = OWNER_UID;
  process.env.MODERATOR_EMAIL = "";
  ({ readRankings } = await import("../src/community"));
});

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  const list = (underReview: boolean) => ({
    authorUid: "author-uid",
    authorName: "Author",
    title: "Space films",
    items: [{ title: "Arrival", imageUrl: null }],
    tiers: [{ label: "S", caption: null }],
    arrangement: ["S"],
    updatedAt: Timestamp.fromMillis(1_000),
    ...(underReview ? { underReview: true } : {}),
  });
  fakes.db.seed("publishedLists/visibleList00000000000", list(false));
  fakes.db.seed("publishedLists/hiddenList000000000000", list(true));
  fakes.db.seed("roles/moderator-uid", { moderator: true });
  for (const listId of ["visibleList00000000000", "hiddenList000000000000", "missingList0000000000"]) {
    // One more than a page, so every list has a next page to ask for.
    for (let at = 0; at < 31; at += 1) {
      fakes.db.seed(`rankings/${listId}_ranker-${at}`, {
        listId,
        uid: `ranker-${at}`,
        authorName: `Ranker ${at}`,
        arrangement: ["S"],
        tierLabels: ["S"],
        likeCount: 0,
        updatedAt: Timestamp.fromMillis(10_000 + at),
      });
    }
  }
});
afterEach(() => fakes.restore());

function identity(uid: string, isAnonymous = false): Identity {
  return { uid, isAnonymous, name: null, picture: null, email: null } as Identity;
}

interface Answer {
  status: number;
  body: Record<string, unknown>;
}

async function ask(reader: Identity, listId: string, after: string | null, withAuthor: boolean): Promise<Answer> {
  const answer: Answer = { status: 0, body: {} };
  const response = {
    setHeader() {
      return response;
    },
    status(code: number) {
      answer.status = code;
      return response;
    },
    json(body: Record<string, unknown>) {
      answer.body = body;
      return response;
    },
  };
  await readRankings(response as never, reader, listId, after, withAuthor);
  return answer;
}

const readers = {
  guest: identity("guest-uid", true),
  member: identity("member-uid"),
  author: identity("author-uid"),
  moderator: identity("moderator-uid"),
  owner: identity(OWNER_UID),
};

const lists = {
  visible: "visibleList00000000000",
  hidden: "hiddenList000000000000",
  missing: "missingList0000000000",
};

const seesRankings: Record<keyof typeof lists, ReadonlySet<keyof typeof readers>> = {
  visible: new Set(["guest", "member", "author", "moderator", "owner"]),
  hidden: new Set(["author", "moderator", "owner"]),
  missing: new Set(),
};

describe("rankingsAlwaysRespectParentVisibility", () => {
  // A cursor is a ranking's place, not its list's: one made anywhere is a fair "next page".
  const nextPage = likeCursor({ id: "visibleList00000000000_ranker-1", likeCount: 0, seconds: 10, nanoseconds: 1_000_000 });

  for (const [listName, listId] of Object.entries(lists) as [keyof typeof lists, string][]) {
    for (const [readerName, reader] of Object.entries(readers) as [keyof typeof readers, Identity][]) {
      for (const after of [null, nextPage]) {
        for (const withAuthor of [false, true]) {
          const page = after === null ? "first" : "next";
          it(`${listName} list, ${readerName}, ${page} page${withAuthor ? ", withAuthor" : ""}`, async () => {
            const answer = await ask(reader, listId, after, withAuthor);
            if (seesRankings[listName].has(readerName)) {
              assert.equal(answer.status, 200);
              const rankings = answer.body.rankings as { isAuthor: boolean }[];
              assert.ok(rankings.length > 0);
              assert.equal(rankings[0].isAuthor, withAuthor && after === null, "the author's placing only heads the first page asked withAuthor");
            } else {
              assert.equal(answer.status, 404);
              assert.deepEqual(answer.body, { error: "No such list", code: "NOT_FOUND" }, "the same refusal, with nothing of a ranking in it");
            }
          });
        }
      }
    }
  }

  it("gives a hidden and a missing list the same refusal", async () => {
    const hidden = await ask(readers.member, lists.hidden, null, false);
    const missing = await ask(readers.member, lists.missing, null, false);
    assert.deepEqual(hidden, missing);
  });

  it("answers an id that cannot be a list as a missing one", async () => {
    const answer = await ask(readers.member, "not a list id!", null, false);
    assert.equal(answer.status, 404);
  });

  it("still pages a visible list to its end", async () => {
    const first = await ask(readers.guest, lists.visible, null, false);
    assert.equal((first.body.rankings as unknown[]).length, 30);
    const second = await ask(readers.guest, lists.visible, first.body.nextCursor as string, false);
    assert.equal(second.status, 200);
    assert.equal((second.body.rankings as unknown[]).length, 1);
    assert.equal(second.body.nextCursor, null);
  });
});
