import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it } from "node:test";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { takeDownFace } from "../src/facePhoto";
import { approvalWrite, PENDING_UPDATES, readPendingUpdate } from "../src/updateReview";

/** B12 (Codex audit, 01.12.2026): approving a waiting Update keeps the author's byline as it is now. */

let refreshAuthor: typeof import("../src/community").refreshAuthor;
before(async () => {
  process.env.MODERATOR_UID = "owner-uid";
  process.env.MODERATOR_EMAIL = "";
  ({ refreshAuthor } = await import("../src/community"));
});

let fakes: Fakes;
const OLD_FACE = "https://firebasestorage.googleapis.com/v0/b/b/o/avatars%2Fu1%2Fold.jpg?alt=media";

function seed(anonymous: boolean) {
  const byline = { authorUid: "u1", authorName: "Old Name", authorPhotoUrl: OLD_FACE, anonymous };
  fakes.db.seed("publishedLists/L", { ...byline, title: "Old title", revision: 3, updatedAt: Timestamp.fromMillis(1_000), pendingUpdate: { revision: 4, at: 5 } });
  fakes.db.seed(`${PENDING_UPDATES}/L`, {
    listId: "L", authorUid: "u1", revision: 4, sentKey: "k", approvedRevision: 3,
    // The Update chose anonymity for itself; its byline is a copy of the one when it was sent.
    list: { ...byline, anonymous: !anonymous, title: "New title" },
    cleared: [], why: { words: null, pictures: [] }, edgeNames: [], sawMovedByStaff: null,
  });
}

function approve() {
  const pending = readPendingUpdate(fakes.db.get(`${PENDING_UPDATES}/L`))!;
  return approvalWrite(fakes.db.get("publishedLists/L")!, pending);
}

beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

const author = { uid: "u1", isAnonymous: false, name: "New Name", picture: null, email: null } as Identity;
const quiet = { status: () => ({ json: () => undefined }), setHeader: () => undefined } as never;

describe("approvalPreservesCurrentAuthorProfile", () => {
  for (const anonymous of [false, true]) {
    it(`${anonymous ? "an anonymous list" : "a named list"}: the name and face changed while it waited are the ones approved, the Update's anonymity stays its own`, async () => {
      seed(anonymous);
      await refreshAuthor(quiet, author);
      const write = approve();
      assert.equal(write.title, "New title");
      assert.equal(write.authorName, "New Name");
      assert.equal(write.authorPhotoUrl, null);
      assert.equal(write.anonymous, !anonymous);
      assert.ok(write.pendingUpdate instanceof FieldValue);
    });
  }

  it("a face taken down while it waited is not brought back by approving", async () => {
    seed(false);
    await takeDownFace("u1", OLD_FACE);
    assert.equal(fakes.db.get("publishedLists/L")?.authorPhotoUrl, null);
    assert.equal(approve().authorPhotoUrl, null);
    assert.equal(approve().authorName, "Old Name", "only the face was taken down");
  });

  it("leaves another author's waiting Update alone", async () => {
    seed(false);
    fakes.db.seed(`${PENDING_UPDATES}/M`, { listId: "M", authorUid: "u2", revision: 2, list: { authorName: "Other", authorPhotoUrl: OLD_FACE } });
    await refreshAuthor(quiet, author);
    assert.equal((fakes.db.get(`${PENDING_UPDATES}/M`)?.list as Record<string, unknown>).authorName, "Other");
  });
});
