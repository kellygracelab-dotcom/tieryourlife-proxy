import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import type { Response } from "express";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { reportAnything } from "../src/community";
import { fileSubjectReport, readSubjectQueue, readTarget, settleSubjectReports, SUBJECT_REPORTS, type FilingTools, type SettlingTools, type SubjectTarget } from "../src/subjectReports";

/** Play's UGC policy §2.2 (Codex audit PX11, 03.12.2026): a report reaches staff addressed to the right thing and its owner. */

const LIST = "AbCdEfGhIjKlMnOpQrSt";

function reply() {
  const sent: { status?: number; body?: Record<string, unknown>; headers: Record<string, string> } = { headers: {} };
  const response = {
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(json: Record<string, unknown>) {
      sent.body = json;
      return response;
    },
    send() {
      return response;
    },
    setHeader(name: string, value: string) {
      sent.headers[name] = value;
      return response;
    },
  };
  return { sent, response: response as unknown as Response };
}

const reader = (uid: string, isAnonymous = false) => ({ uid, isAnonymous });
const filing = (over: Partial<FilingTools> = {}): FilingTools => ({
  roleOf: async () => null,
  refusedAsStaffTarget: async () => false,
  weighs: async () => true,
  dailyLimit: 50,
  ...over,
});

let fakes: Fakes;
const notices: string[] = [];
beforeEach(() => {
  fakes = install();
  notices.length = 0;
  mock.method(console, "log", (line: string) => void notices.push(line));
  fakes.db.seed(`publishedLists/${LIST}`, { title: "Pizza", authorUid: "author", authorName: "Ana", authorPhotoUrl: "https://faces/ana.jpg", updatedAt: 5, revision: 1 });
  fakes.db.seed(`rankings/${LIST}_ranker`, { listId: LIST, uid: "ranker", authorName: "Rob", authorPhotoUrl: "https://faces/rob.jpg" });
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const filed = () => [...fakes.db.docs.entries()].filter(([path]) => path.startsWith(`${SUBJECT_REPORTS}/`));

async function file(target: SubjectTarget, body: Record<string, unknown>, who = reader("me"), tools = filing()) {
  const { sent, response } = reply();
  await fileSubjectReport(response, who, target, body, tools, Date.UTC(2026, 11, 3, 12));
  return sent;
}

describe("addressedReportReachesTheRightSubject", () => {
  it("files a report on a ranking, an author and a face, each with its owner and what was seen", async () => {
    assert.equal((await file({ kind: "ranking", listId: LIST, uid: "ranker" }, { reason: "hate", note: " rude " })).status, 204);
    assert.equal((await file({ kind: "author", uid: "author" }, { reason: "spam" })).status, 204);
    assert.equal((await file({ kind: "avatar", uid: "author" }, { reason: "sexual" })).status, 204);
    const byId = new Map(filed());
    assert.deepEqual(
      [byId.get(`${SUBJECT_REPORTS}/ranking_${LIST}_ranker_me`)?.subjectUid, byId.get(`${SUBJECT_REPORTS}/ranking_${LIST}_ranker_me`)?.listId, byId.get(`${SUBJECT_REPORTS}/ranking_${LIST}_ranker_me`)?.note],
      ["ranker", LIST, "rude"],
    );
    assert.equal(byId.get(`${SUBJECT_REPORTS}/author_author_me`)?.subjectName, "Ana");
    assert.equal(byId.get(`${SUBJECT_REPORTS}/avatar_author_me`)?.subjectPhotoUrl, "https://faces/ana.jpg");
    assert.equal(notices.filter((line) => line.includes("COMMUNITY_REVIEW")).length, 3);
    assert.equal(notices.some((line) => line.includes("Ana") || line.includes("rude")), false, "no names or text in the log");
  });

  it("refuses what is not there, one's own, a reason it does not know, and a staff target for a moderator", async () => {
    assert.equal((await file({ kind: "ranking", listId: LIST, uid: "nobody" }, { reason: "hate" })).status, 404);
    assert.equal((await file({ kind: "author", uid: "nobody" }, { reason: "hate" })).status, 404);
    fakes.db.seed(`publishedLists/${LIST}`, { title: "Pizza", authorUid: "author", authorName: "Ana", authorPhotoUrl: null, updatedAt: 5, underReview: true });
    assert.equal((await file({ kind: "ranking", listId: LIST, uid: "ranker" }, { reason: "hate" })).status, 404, "a ranking of a hidden list is not there for a reader");
    assert.equal((await file({ kind: "avatar", uid: "author" }, { reason: "hate" })).status, 404, "a face nobody is shown");
    assert.deepEqual((await file({ kind: "author", uid: "me" }, { reason: "hate" })).body?.detail, "target");
    assert.deepEqual((await file({ kind: "author", uid: "author" }, { reason: "rude" })).body?.detail, "reason");
    let refused = 0;
    await file({ kind: "author", uid: "author" }, { reason: "hate" }, reader("mod"), filing({ roleOf: async () => "moderator", refusedAsStaffTarget: async () => ++refused > 0 }));
    assert.equal(refused, 1);
    assert.deepEqual(filed(), []);
  });

  it("the same report again is one voice and no more work; a new reason replaces it without counting it again", async () => {
    const ranking: SubjectTarget = { kind: "ranking", listId: LIST, uid: "ranker" };
    await file(ranking, { reason: "hate" }, reader("me"), filing({ dailyLimit: 1 }));
    notices.length = 0;
    assert.equal((await file(ranking, { reason: "hate" }, reader("me"), filing({ dailyLimit: 1 }))).status, 204);
    assert.deepEqual(notices, [], "nothing written, nothing logged");
    assert.equal((await file(ranking, { reason: "spam", note: "ads" }, reader("me"), filing({ dailyLimit: 1 }))).status, 204, "a change is not a new report");
    assert.equal(filed().length, 1);
    assert.equal(filed()[0][1].reason, "spam");
    const over = await file({ kind: "author", uid: "author" }, { reason: "hate" }, reader("me"), filing({ dailyLimit: 1 }));
    assert.deepEqual([over.status, over.body?.code], [429, "REPORT_DAILY_LIMIT"]);
    assert.ok(Number(over.headers["Retry-After"]) > 0);
  });

  it("a guest may report, and their word is kept as it weighs", async () => {
    assert.equal((await file({ kind: "author", uid: "author" }, { reason: "spam" }, reader("guest", true), filing({ weighs: async () => false, dailyLimit: 10 }))).status, 204);
    assert.equal(filed()[0][1].weighs, false);
  });

  it("reads targets strictly", () => {
    assert.deepEqual(readTarget({ kind: "list", listId: LIST }), { kind: "list", listId: LIST });
    assert.equal(readTarget({ kind: "list", listId: "short" }), null);
    assert.equal(readTarget({ kind: "ranking", listId: LIST }), null);
    assert.equal(readTarget({ kind: "avatar", uid: "a/b" }), null);
    assert.equal(readTarget({ kind: "comment", uid: "x" }), null);
    assert.equal(readTarget(null), null);
  });
});

describe("a report about a shared link's own cards", () => {
  const CODE = "abcdefgh";
  beforeEach(() => {
    fakes.db.seed(`rankings/${CODE}`, { listId: LIST, ownerUid: "linker", ownerAnonymous: false });
    fakes.db.seed(`sharedCards/${LIST}_linker`, { uid: "linker", listId: LIST, folder: "f", revision: 1, addedCards: [{ key: "a", title: "Mine", imageUrl: null }] });
  });
  const send = async (target: unknown) => {
    const { sent, response } = reply();
    await reportAnything(response, { uid: "guest", isAnonymous: true } as unknown as Identity, { target, reason: "hate" });
    return sent;
  };

  it("goes by the link's code, is kept under its owner, and staff see the cards", async () => {
    assert.equal((await send({ kind: "link", code: CODE })).status, 204);
    const [row] = await readSubjectQueue();
    assert.deepEqual([row.kind, row.target, row.linkCode, row.sharedCards, row.gone], ["ranking", { kind: "ranking", listId: LIST, uid: "linker" }, CODE, [{ title: "Mine", imageUrl: null }], false]);
    fakes.db.docs.delete(`sharedCards/${LIST}_linker`);
    const [after] = await readSubjectQueue();
    assert.deepEqual([after.gone, after.sharedCards], [true, undefined]);
  });

  it("holds for a list its author withdrew, not for one under review, nor a link without such cards", async () => {
    fakes.db.seed(`publishedLists/${LIST}`, { title: "Pizza", authorUid: "author", underReview: true });
    assert.equal((await send({ kind: "link", code: CODE })).status, 404);
    fakes.db.docs.delete(`publishedLists/${LIST}`);
    assert.equal((await send({ kind: "link", code: CODE })).status, 204);
    fakes.db.docs.delete(`sharedCards/${LIST}_linker`);
    for (const code of [CODE, "nobodyab", undefined]) assert.equal((await send({ kind: "link", code })).status, 404);
  });
});

describe("the old report by a list's id", () => {
  it("still works, and the new call with a list target is the same report", async () => {
    const guest = { uid: "guest", isAnonymous: true, name: null, picture: null, email: null, banKeys: [] } as unknown as Identity;
    const { sent, response } = reply();
    await reportAnything(response, guest, { target: { kind: "list", listId: LIST }, reason: "spam" });
    assert.equal(sent.status, 204);
    assert.equal(fakes.db.get(`reports/${LIST}_guest`)?.reason, "spam");
    const bad = reply();
    await reportAnything(bad.response, guest, { reason: "spam" });
    assert.deepEqual([bad.sent.status, bad.sent.body?.detail], [400, "target"]);
  });
});

describe("the staff queue and decisions", () => {
  const removed: string[] = [];
  const settling = (over: Partial<SettlingTools> = {}): SettlingTools => ({
    roleOf: async () => "moderator",
    refusedAsStaffTarget: async () => false,
    removeRanking: async (listId, uid) => void removed.push(`ranking ${listId} ${uid}`),
    takeDownFace: async (uid, url) => void removed.push(`face ${uid} ${url}`),
    ...over,
  });
  async function settle(body: unknown, tools = settling()) {
    const { sent, response } = reply();
    await settleSubjectReports(response, { uid: "mod" }, body, tools);
    return sent;
  }
  const seedReport = (id: string, data: Record<string, unknown>) => fakes.db.seed(`${SUBJECT_REPORTS}/${id}`, { note: null, weighs: true, ...data });
  beforeEach(() => {
    removed.length = 0;
    seedReport(`ranking_${LIST}_ranker_a`, { kind: "ranking", subject: `ranking_${LIST}_ranker`, listId: LIST, subjectUid: "ranker", subjectName: "Rob", subjectPhotoUrl: null, reporterUid: "a", reason: "hate", createdAt: 10 });
    seedReport(`ranking_${LIST}_ranker_b`, { kind: "ranking", subject: `ranking_${LIST}_ranker`, listId: LIST, subjectUid: "ranker", subjectName: "Rob", subjectPhotoUrl: null, reporterUid: "b", reason: "spam", note: "ads", createdAt: 30 });
    seedReport("avatar_author_a", { kind: "avatar", subject: "avatar_author", listId: null, subjectUid: "author", subjectName: "Ana", subjectPhotoUrl: "https://faces/old.jpg", reporterUid: "a", reason: "sexual", createdAt: 20 });
    seedReport("author_author_c", { kind: "author", subject: "author_author", listId: null, subjectUid: "author", subjectName: "Ana", subjectPhotoUrl: null, reporterUid: "c", reason: "hate", createdAt: 5 });
  });

  it("shows one row per subject, its kind, owner and reasons, newest first", async () => {
    const queue = await readSubjectQueue();
    assert.deepEqual(queue.map((row) => [row.kind, row.uid, row.listId, row.reasons, row.reportCount, row.gone]), [
      ["ranking", "ranker", LIST, ["spam", "hate"], 2, false],
      ["avatar", "author", null, ["sexual"], 1, false],
      ["author", "author", null, ["hate"], 1, false],
    ]);
    assert.deepEqual(queue[0].target, { kind: "ranking", listId: LIST, uid: "ranker" });
    assert.equal(queue[1].photoUrl, "https://faces/old.jpg", "the face as reported");
    fakes.db.docs.delete(`rankings/${LIST}_ranker`);
    assert.equal((await readSubjectQueue())[0].gone, true);
  });

  it("takes down the ranking or the face reported, drops their reports, logs it, and leaves the others", async () => {
    assert.equal((await settle({ target: { kind: "ranking", listId: LIST, uid: "ranker" }, decision: "takedown" })).status, 204);
    assert.equal((await settle({ target: { kind: "avatar", uid: "author" }, decision: "takedown" })).status, 204);
    assert.deepEqual(removed, [`ranking ${LIST} ranker`, "face author https://faces/old.jpg"]);
    assert.deepEqual(filed().map(([path]) => path), [`${SUBJECT_REPORTS}/author_author_c`]);
    const audit = [...fakes.db.docs.entries()].filter(([path]) => path.startsWith("auditLog/")).map(([, entry]) => [entry.what, entry.target]);
    assert.deepEqual(audit, [["subject.takedown", `${SUBJECT_REPORTS}/ranking_${LIST}_ranker`], ["subject.takedown", `${SUBJECT_REPORTS}/avatar_author`]]);
  });

  it("dismisses without touching the subject; an author is taken down only with a ban, which is set", async () => {
    assert.equal((await settle({ target: { kind: "ranking", listId: LIST, uid: "ranker" }, decision: "dismiss" })).status, 204);
    assert.deepEqual(removed, []);
    assert.deepEqual((await settle({ target: { kind: "author", uid: "author" }, decision: "takedown" })).body?.detail, "ban");
    assert.deepEqual((await settle({ target: { kind: "author", uid: "author" }, decision: "dismiss", ban: "week" })).body?.detail, "ban");
    assert.equal((await settle({ target: { kind: "author", uid: "author" }, decision: "takedown", ban: "week" })).status, 204);
    assert.equal(fakes.db.get("bans/author")?.reason, "hate");
    assert.deepEqual(filed().map(([path]) => path), [`${SUBJECT_REPORTS}/avatar_author_a`]);
  });

  it("is staff's alone, not on staff for a moderator, and needs a target and a decision", async () => {
    assert.equal((await settle({ target: { kind: "author", uid: "author" }, decision: "dismiss" }, settling({ roleOf: async () => null }))).status, 403);
    let refused = 0;
    await settle({ target: { kind: "author", uid: "author" }, decision: "dismiss" }, settling({ refusedAsStaffTarget: async () => ++refused > 0 }));
    assert.equal(refused, 1);
    assert.deepEqual((await settle({ target: { kind: "list", listId: LIST }, decision: "dismiss" })).body?.detail, "target");
    assert.deepEqual((await settle({ target: { kind: "author", uid: "author" }, decision: "hide" })).body?.detail, "decision");
    assert.equal(filed().length, 4);
  });
});
