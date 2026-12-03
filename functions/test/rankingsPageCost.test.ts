import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it, mock } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { FakeQuery, install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { rankingsPage, readLikeCursor, type RankingKey } from "../src/rankingLikes";
import { RANKINGS_PAGE_SIZE } from "../src/rankings";

/**
 * Codex audit PX13 (03.12.2026): a page of Rankings costs its own documents, not every ranking of the list,
 * in the same order and with the same cursor as before.
 */

let readRankings: typeof import("../src/community").readRankings;
before(async () => {
  process.env.MODERATOR_UID = "owner-uid";
  process.env.MODERATOR_EMAIL = "";
  ({ readRankings } = await import("../src/community"));
});

const LIST = "bigList000000000000000";
const RANKINGS = 200;
let fakes: Fakes;
let keys: RankingKey[];

beforeEach(() => {
  fakes = install();
  mock.method(console, "warn", () => undefined);
  fakes.db.seed(`publishedLists/${LIST}`, {
    authorUid: "author-uid", authorName: "Author", title: "Space films",
    items: [{ title: "Arrival", imageUrl: null }], tiers: [{ label: "S", caption: null }], arrangement: ["S"],
    updatedAt: Timestamp.fromMillis(1_000),
  });
  keys = [];
  for (let at = 0; at < RANKINGS; at += 1) {
    // Few like counts and few times, so most rankings tie on both and the id decides; nanoseconds differ too.
    const likeCount = at % 4;
    const updatedAt = new Timestamp(1_000_000 + (at % 7), (at % 3) * 1000);
    const id = `${LIST}_ranker-${String((at * 37) % RANKINGS).padStart(3, "0")}`;
    fakes.db.seed(`rankings/${id}`, { listId: LIST, uid: id.split("_")[1], authorName: "R", arrangement: ["S"], tierLabels: ["S"], likeCount, updatedAt });
    keys.push({ id, likeCount, seconds: updatedAt.seconds, nanoseconds: updatedAt.nanoseconds });
  }
  // The website's account-less ranking of the same list: no likeCount, never shown.
  fakes.db.seed(`rankings/web-ranking-1`, { listId: LIST, ownerUid: "x", claimHash: "h", rows: [], createdAt: Timestamp.fromMillis(5) });
  // Somebody's like, so the reader's own marks are read too.
  fakes.db.seed(`rankingLikes/member-uid:${keys[0].id}`, { rankingId: keys[0].id });
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const member = { uid: "member-uid", isAnonymous: false, name: null, picture: null, email: null } as Identity;
const guest = { uid: "guest-uid", isAnonymous: true, name: null, picture: null, email: null } as Identity;

async function ask(reader: Identity, after: string | null, withAuthor = false) {
  const answer = { status: 0, body: {} as { rankings: { uid: string; isAuthor: boolean; likedByMe: boolean }[]; nextCursor: string | null } };
  const response = {
    setHeader: () => response,
    status: (code: number) => ((answer.status = code), response),
    json: (body: typeof answer.body) => ((answer.body = body), response),
  };
  const readsBefore = fakes.db.reads;
  await readRankings(response as never, reader, LIST, after, withAuthor);
  return { ...answer, reads: fakes.db.reads - readsBefore };
}

/** Every page to the end: the uids in order and the reads of each page. */
async function walk(reader: Identity) {
  const uids: string[] = [];
  const reads: number[] = [];
  let after: string | null = null;
  do {
    const page = await ask(reader, after);
    assert.equal(page.status, 200);
    uids.push(...page.body.rankings.map((ranking) => ranking.uid));
    reads.push(page.reads);
    after = page.body.nextCursor;
  } while (after !== null);
  return { uids, reads };
}

/** The contract's order, as worked out in memory before. */
function expectedUids(): string[] {
  const uids: string[] = [];
  let cursor: RankingKey | null = null;
  for (;;) {
    const { page, next }: { page: RankingKey[]; next: RankingKey | null } = rankingsPage(keys, cursor, RANKINGS_PAGE_SIZE);
    uids.push(...page.map((key) => key.id.split("_")[1]));
    if (next === null) return uids;
    cursor = next;
  }
}

describe("rankingsPageCostIsBounded", () => {
  it("pages every ranking in the contract's order, equal likes and equal times by id, and costs a page's documents", async () => {
    const { uids, reads } = await walk(member);
    assert.deepEqual(uids, expectedUids());
    assert.equal(new Set(uids).size, RANKINGS);
    // Before: every page read all 200 (up to 2000) to order them, then its 30 again, its likes and the list.
    // Now: the list, 30 rankings and one more, and the reader's likes of those 30.
    for (const read of reads) assert.ok(read <= 1 + RANKINGS_PAGE_SIZE + 1 + RANKINGS_PAGE_SIZE, `a page read ${read}`);
    assert.equal(reads[0], 1 + 31 + 30);
  });

  it("costs a guest no likes, and the author's placing nothing more", async () => {
    const first = await ask(guest, null, true);
    assert.equal(first.reads, 1 + 31);
    assert.equal(first.body.rankings[0].isAuthor, true);
    assert.equal(first.body.rankings.length, 1 + RANKINGS_PAGE_SIZE);
  });

  it("marks the reader's own likes on the page", async () => {
    const first = await ask(member, null);
    const liked = first.body.rankings.filter((ranking) => ranking.likedByMe).map((ranking) => ranking.uid);
    assert.deepEqual(liked, [keys[0].id.split("_")[1]].filter((uid) => first.body.rankings.some((ranking) => ranking.uid === uid)));
  });

  it("keeps the cursor: the place of the last ranking shown, which the next page starts after", async () => {
    const first = await ask(member, null);
    const place = readLikeCursor(first.body.nextCursor!);
    assert.equal(place!.id.split("_")[1], first.body.rankings.at(-1)!.uid);
    // That ranking withdrawn between pages loses nobody their place.
    fakes.db.docs.delete(`rankings/${place!.id}`);
    const second = await ask(member, first.body.nextCursor);
    assert.deepEqual(second.body.rankings.map((ranking) => ranking.uid), expectedUids().slice(RANKINGS_PAGE_SIZE, 2 * RANKINGS_PAGE_SIZE));
  });

  it("orders in memory as before while the index is not built yet", async () => {
    const get = FakeQuery.prototype.get;
    mock.method(FakeQuery.prototype, "get", function (this: FakeQuery) {
      if (((this as unknown as { order: unknown[] }).order ?? []).length >= 3) return Promise.reject(Object.assign(new Error("needs an index"), { code: 9 }));
      return get.call(this);
    });
    const { uids, reads } = await walk(member);
    assert.deepEqual(uids, expectedUids());
    // What every page cost before: all the list's rankings, then the page's again, its likes and the list.
    assert.ok(reads[0] >= RANKINGS + 1 + RANKINGS_PAGE_SIZE + RANKINGS_PAGE_SIZE, `${reads[0]}`);
  });
});
