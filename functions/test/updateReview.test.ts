import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { FieldValue } from "firebase-admin/firestore";
import {
  approvalWrite,
  asAuthorSees,
  authorMarks,
  holdsUpdate,
  MAX_REFUSAL_REASON,
  mayHoldUpdate,
  movedSince,
  nextRevisionAfter,
  pendingFieldsOf,
  placeGoneSince,
  readPendingUpdate,
  readRefusedMark,
  refusalReason,
  sameUpdateAgain,
  staleForAuthor,
  whyOf,
  wordingWithin,
  wordsWorthALook,
  type PendingUpdate,
} from "../src/updateReview";
import { HIDE_UNTIL_LOOKED_AT, WORTH_A_LOOK } from "../src/wording";

const isDelete = (value: unknown) => value instanceof FieldValue && value.isEqual(FieldValue.delete());
const words = (sexual: number) => ({ sexual, derogatory: 0, profanity: 0 });
const EDGE = { adult: "POSSIBLE", racy: "UNLIKELY", violence: "VERY_UNLIKELY" } as const;

function pending(over: Partial<PendingUpdate> = {}): PendingUpdate {
  return {
    listId: "L",
    authorUid: "u1",
    revision: 6,
    sentKey: "k6",
    approvedRevision: 5,
    list: { title: "New title", items: [{ title: "a", imageUrl: null }], underReview: false, reviewed: false, category: "film_tv", topicId: "T2", topicName: "Two" },
    cleared: [],
    why: { words: { sexual: 0.7 }, pictures: [] },
    edgeNames: [],
    sawMovedByStaff: null,
    ...over,
  };
}

describe("an Update held for staff (29.11.2026)", () => {
  const visible = {};
  const base = { on: true, staff: false, house: false, approved: visible, wording: words(0), edgeNames: [] as string[] };

  it("waits on words at WORTH_A_LOOK or above, or on a copy on the edge it shows", () => {
    assert.equal(holdsUpdate(base), false, "an ordinary Update goes out at once");
    assert.equal(holdsUpdate({ ...base, wording: words(WORTH_A_LOOK - 0.01) }), false);
    assert.equal(holdsUpdate({ ...base, wording: words(WORTH_A_LOOK) }), true);
    assert.equal(holdsUpdate({ ...base, wording: words(HIDE_UNTIL_LOOKED_AT) }), true);
    assert.equal(holdsUpdate({ ...base, edgeNames: ["p_1"] }), true);
    assert.equal(holdsUpdate({ ...base, wording: null }), false, "words not read in time count as fine");
  });

  it("never holds staff, the house, a list waiting for its first approval or one out of the feed, nor with the switch off", () => {
    const suspicious = { ...base, wording: words(0.9), edgeNames: ["p_1"] };
    assert.equal(holdsUpdate({ ...suspicious, staff: true }), false);
    assert.equal(holdsUpdate({ ...suspicious, house: true }), false);
    assert.equal(holdsUpdate({ ...suspicious, approved: { awaitingApproval: true } }), false);
    assert.equal(holdsUpdate({ ...suspicious, approved: { underReview: true } }), false);
    assert.equal(holdsUpdate({ ...suspicious, on: false }), false);
    assert.equal(mayHoldUpdate({ on: true, house: false, approved: {} }), true);
    assert.equal(mayHoldUpdate({ on: true, house: false, approved: { awaitingApproval: true } }), false);
    assert.equal(mayHoldUpdate({ on: false, house: false, approved: {} }), false);
    assert.equal(wordsWorthALook(null), false);
  });

  it("keeps the waiting version without field values: removals as cleared, the time left to the approval", () => {
    const { list, cleared } = pendingFieldsOf({ title: "T", updatedAt: FieldValue.serverTimestamp(), movedByStaff: FieldValue.delete(), coverAttribution: FieldValue.delete(), items: [] });
    assert.deepEqual(list, { title: "T", items: [] });
    assert.deepEqual(cleared, ["movedByStaff", "coverAttribution"]);
    assert.throws(() => pendingFieldsOf({ takeCount: FieldValue.increment(1) }), /takeCount/);
  });

  it("shows its author the waiting version over the list, with its revision; nobody else's view changes", () => {
    const approved = { title: "Old title", revision: 5, sentKey: "k5", takeCount: 9, coverAttribution: { a: 1 } };
    assert.equal(asAuthorSees(approved, null), approved);
    const seen = asAuthorSees(approved, pending({ cleared: ["coverAttribution"] })) as Record<string, unknown>;
    assert.equal(seen.title, "New title");
    assert.equal(seen.revision, 6);
    assert.equal(seen.sentKey, "k6");
    assert.equal(seen.takeCount, 9, "what the Update does not write stays the list's");
    assert.equal("coverAttribution" in seen, false);
    assert.equal(approved.title, "Old title");
  });

  it("keeps the fields only the server and staff write as the list has them now, under its author's view too", () => {
    const hidden = { title: "Old", revision: 5, underReview: true, reviewed: false, movedByStaff: { at: 2 } };
    const seen = asAuthorSees(hidden, pending({ list: { title: "New", underReview: false, reviewed: false, movedByStaff: { at: 1 } }, cleared: ["movedByStaff"] })) as Record<string, unknown>;
    assert.equal(seen.title, "New");
    assert.equal(seen.underReview, true, "hidden after reports while it waited: the next Update keeps it hidden");
    assert.deepEqual(seen.movedByStaff, { at: 2 }, "a staff move after it was sent stands");
    const unmoved = asAuthorSees({ title: "Old" }, pending({ list: { title: "New", movedByStaff: { at: 1 } } })) as Record<string, unknown>;
    assert.equal("movedByStaff" in unmoved, false);
  });

  it("numbers the next version past the list, the waiting one and a refused one", () => {
    assert.equal(nextRevisionAfter({ revision: 5 }, null, null), 6);
    assert.equal(nextRevisionAfter({ revision: 5 }, pending({ revision: 6 }), null), 7);
    assert.equal(nextRevisionAfter({ revision: 5 }, null, { reason: "r", at: 1, revision: 8 }), 9);
    assert.equal(nextRevisionAfter(undefined, null, null), 1);
  });

  it("takes an Update read at the version its author sees, or at the refused one, as not stale", () => {
    assert.equal(staleForAuthor(null, { revision: 5 }, null), false, "an older client does not say");
    assert.equal(staleForAuthor(6, { revision: 6 }, null), false);
    assert.equal(staleForAuthor(5, { revision: 6 }, null), true, "read before the waiting Update");
    const refused = { reason: "r", at: 1, revision: 6 };
    assert.equal(staleForAuthor(6, { revision: 5 }, refused), false, "the refused version's devices may publish again");
    assert.equal(staleForAuthor(4, { revision: 5 }, refused), true);
  });

  it("approves by writing the waiting version over the list: a revision past both, its removals, no marks", () => {
    const write = approvalWrite({ revision: 7, contentRevision: 5, underReview: false, category: "film_tv" }, pending({ revision: 6, cleared: ["coverAttribution"] }));
    assert.equal(write.title, "New title");
    assert.equal(write.revision, 8, "a refresh moved the list past the waiting revision meanwhile");
    assert.equal(write.sentKey, "k6");
    assert.equal(write.underReview, false);
    assert.ok(isDelete(write.coverAttribution));
    assert.ok(isDelete(write.pendingUpdate));
    assert.ok(isDelete(write.updateRefused));
    assert.ok((write.updatedAt as FieldValue).isEqual(FieldValue.serverTimestamp()));
    assert.equal(approvalWrite({ revision: 5 }, pending({ revision: 6 })).revision, 6);
  });

  it("keeps a list out of the feed after reports meanwhile out, and keeps a place staff moved it to since", () => {
    assert.equal(approvalWrite({ revision: 5, underReview: true }, pending()).underReview, true);
    const moved = { revision: 5, category: "music", topicId: null, topicName: null, movedByStaff: { at: 1 } };
    const write = approvalWrite(moved, pending());
    assert.equal(write.category, "music");
    assert.equal(write.topicId, null);
    assert.deepEqual(write.movedByStaff, { at: 1 });
    assert.ok(isDelete(write.proposedSection), "a field the moved list does not have is not carried in");
    assert.equal(movedSince({ movedByStaff: { at: 1 } }, pending({ sawMovedByStaff: { at: 1 } })), false);
    const unmoved = approvalWrite({ revision: 5, category: "film_tv" }, pending());
    assert.equal(unmoved.topicId, "T2", "not moved: the Update's own place");
    const decided = approvalWrite({ revision: 5, category: "film_tv", topicId: "T1", topicName: "One" }, pending(), true);
    assert.equal(decided.topicId, "T1", "its topic decided away meanwhile: the list stays where it is");
    assert.equal(decided.title, "New title");
    assert.equal(approvalWrite({ revision: 5 }, pending({ list: { title: "x", underReview: true } })).underReview, false, "only the list says whether it is hidden");
  });

  it("acknowledges the exact accepted Update across address-only revisions and keeps legacy retries adjacent", () => {
    const receipt = { revision: 10, contentRevision: 8, sentRevision: 8, sentKey: "request-at-5" };
    assert.equal(sameUpdateAgain(receipt, 5, "request-at-5"), true);
    assert.equal(sameUpdateAgain(receipt, 5, "another-request"), false);
    assert.equal(sameUpdateAgain(receipt, null, "request-at-5"), false);
    assert.equal(sameUpdateAgain({ ...receipt, contentRevision: 9 }, 5, "request-at-5"), false);
    assert.equal(sameUpdateAgain({ ...receipt, updateRefused: { revision: 11 } }, 5, "request-at-5"), false);
    assert.equal(sameUpdateAgain({ revision: 8, sentKey: "legacy" }, 5, "legacy"), false);
    assert.equal(sameUpdateAgain({ revision: 8, sentKey: "legacy" }, 7, "legacy"), true);
  });

  it("only carries the waiting receipt onto an approval with unchanged author content", () => {
    const waiting = pending({ approvedRevision: 7, revision: 8 });
    const list = { revision: 9, contentRevision: 5, sentKey: "older", sentRevision: 5 };
    const seen = asAuthorSees(list, waiting);
    assert.equal(sameUpdateAgain(seen, 5, waiting.sentKey), true);
    const unchanged = approvalWrite(list, waiting);
    assert.equal(unchanged.sentRevision, 10);
    assert.equal(unchanged.sentKey, waiting.sentKey);
    for (const changed of [{ ...list, contentRevision: 9 }, { ...list, movedByStaff: { at: 1 } }]) {
      assert.equal(sameUpdateAgain(asAuthorSees(changed, waiting), 5, waiting.sentKey), false);
      assert.ok(isDelete(approvalWrite(changed, waiting).sentKey));
    }
    assert.ok(isDelete(approvalWrite(list, waiting, true).sentKey));
  });

  it("finds the asked place gone when its topic is removed, rejected or merged, or its proposed section decided", () => {
    assert.equal(placeGoneSince(undefined, undefined), false, "no change of place asked");
    assert.equal(placeGoneSince({ status: "approved" }, undefined), false);
    assert.equal(placeGoneSince({ status: "pending" }, undefined), false);
    assert.equal(placeGoneSince(null, undefined), true);
    assert.equal(placeGoneSince({ status: "rejected" }, undefined), true);
    assert.equal(placeGoneSince({ status: "merged" }, undefined), true);
    assert.equal(placeGoneSince({ status: "approved", mergedInto: "T9" }, undefined), true);
    assert.equal(placeGoneSince(undefined, { status: "pending" }), false);
    assert.equal(placeGoneSince(undefined, { status: "approved" }), true);
    assert.equal(placeGoneSince(undefined, null), true);
  });

  it("refuses only with a reason of 1 to 500 characters, trimmed", () => {
    assert.equal(refusalReason({ reason: "  Not this picture  " }), "Not this picture");
    assert.equal(refusalReason({ reason: "   " }), null);
    assert.equal(refusalReason({}), null);
    assert.equal(refusalReason(null), null);
    assert.equal(refusalReason({ reason: "x".repeat(MAX_REFUSAL_REASON) })?.length, MAX_REFUSAL_REASON);
    assert.equal(refusalReason({ reason: "x".repeat(MAX_REFUSAL_REASON + 1) }), null);
  });

  it("says why for the queue: the words' score only when worth a look, each picture with Vision's words", () => {
    assert.deepEqual(whyOf(words(0.7), [{ name: "p_1", verdict: EDGE }]), { words: { sexual: 0.7 }, pictures: [{ name: "p_1", adult: "POSSIBLE", racy: "UNLIKELY", violence: "VERY_UNLIKELY" }] });
    assert.deepEqual(whyOf(words(0.2), [{ name: "p_2", verdict: null }]), { words: null, pictures: [{ name: "p_2", adult: "UNKNOWN", racy: "UNKNOWN", violence: "UNKNOWN" }] });
  });

  it("tells the author only: waiting while it waits, the refusal's reason until they publish again", () => {
    assert.deepEqual(authorMarks({}), {});
    assert.deepEqual(authorMarks({ pendingUpdate: { revision: 6 } }), { updateUnderReview: true });
    assert.deepEqual(authorMarks({ updateRefused: { reason: "r", at: 5, revision: 6 } }), { updateRefused: { reason: "r", at: 5 } });
    assert.deepEqual(authorMarks({ updateRefused: { reason: 7 } }), {}, "a mark that is not one says nothing");
  });

  it("reads back what it stores, and nothing that is not a waiting Update", () => {
    const stored = pending({ edgeNames: ["p_1"], why: { words: null, pictures: [{ name: "p_1", adult: "POSSIBLE", racy: "UNLIKELY", violence: "UNLIKELY" }] } });
    assert.deepEqual(readPendingUpdate(JSON.parse(JSON.stringify(stored))), stored);
    assert.equal(readPendingUpdate({ listId: "L" }), null);
    assert.equal(readPendingUpdate(undefined), null);
    assert.deepEqual(readRefusedMark({ reason: "r", at: 1, revision: 2 }), { reason: "r", at: 1, revision: 2 });
    assert.equal(readRefusedMark({ reason: "r" }), null);
  });

  it("waits for the words at most so long, and takes a late or failed verdict as none", async () => {
    assert.deepEqual(await wordingWithin(Promise.resolve(words(0.7)), 50), words(0.7));
    assert.equal(await wordingWithin(Promise.reject(new Error("down")), 50), null);
    mock.method(console, "warn", () => undefined);
    try {
      assert.equal(await wordingWithin(new Promise(() => undefined), 10), null);
    } finally {
      mock.restoreAll();
    }
  });
});
