import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { contentRevisionOf, keptContentRevision } from "../src/listRevision";
import { rewritePictures } from "../src/pictureCopyUpkeep";
import { approvalWrite, asAuthorSees, staleForAuthor, type PendingUpdate } from "../src/updateReview";

/**
 * Web, 04.12.2026: after an Update with new films, the slow catalogue's copies arrived minutes later and moved
 * the list's revision; the author's next Update, read at the revision its last save answered, got 409
 * LIST_CHANGED every time. Writes of pictures' addresses only no longer make an Update stale.
 */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

const COVER = "https://covers.openlibrary.org/b/id/1-L.jpg";
const COPY = "https://firebasestorage.googleapis.com/v0/b/tieryourlife.firebasestorage.app/o/published%2FL%2Fw-0123456789abcdef0123456789abcdef?alt=media";

describe("the content's revision", () => {
  it("is the revision unless a write of pictures only moved past it", () => {
    assert.equal(contentRevisionOf({ revision: 5 }), 5);
    assert.equal(contentRevisionOf({ revision: 7, contentRevision: 5 }), 5);
    assert.equal(contentRevisionOf({ revision: 4, contentRevision: 5 }), 4, "never past the revision");
    assert.equal(contentRevisionOf({ revision: 4, contentRevision: "5" }), 4);
    assert.equal(contentRevisionOf(undefined), 0);
    assert.deepEqual(keptContentRevision({ revision: 6, contentRevision: 5 }), { contentRevision: 5 });
  });

  it("stays when a late catalogue copy moves the list's revision, so the author's next Update is not refused", async () => {
    fakes.db.seed("publishedLists/L", { revision: 5, items: [{ title: "Dune", imageUrl: COVER }], coverImageUrl: COVER, previewImages: [COVER] });
    const ref = fakes.db.collection("publishedLists").doc("L") as unknown as DocumentReference;
    const swap = (url: string | null) => (url === COVER ? COPY : url);
    const written = await rewritePictures(ref, (shown) => ({ ...shown, items: shown.items.map((item) => ({ ...item, imageUrl: swap(item.imageUrl ?? null) })), coverImageUrl: swap(shown.coverImageUrl), previewImages: shown.previewImages.map((url) => swap(url) ?? url) }), async () => undefined);
    assert.equal(written, true);
    const stored = fakes.db.get("publishedLists/L")!;
    assert.deepEqual([stored.revision, stored.contentRevision], [6, 5]);
    assert.equal(staleForAuthor(5, stored, null), false, "read at the author's own save, before the copy");
    assert.equal(staleForAuthor(6, stored, null), false, "read after the copy");
    assert.equal(staleForAuthor(4, stored, null), true, "read before the author's own save");
    assert.equal(staleForAuthor(7, stored, null), true, "a revision the list never had");

    // A second copy later keeps the same content revision.
    fakes.db.seed("publishedLists/L", { ...stored, coverImageUrl: COVER });
    await rewritePictures(ref, (shown) => ({ ...shown, coverImageUrl: swap(shown.coverImageUrl) }), async () => undefined);
    assert.deepEqual([fakes.db.get("publishedLists/L")!.revision, fakes.db.get("publishedLists/L")!.contentRevision], [7, 5]);
  });

  it("is the waiting Update's when one waits, and approving makes the revision the content's again", () => {
    const pending: PendingUpdate = { listId: "L", authorUid: "u", revision: 8, sentKey: "k", approvedRevision: 7, list: { title: "New" }, cleared: [], why: [], edgeNames: [], sawMovedByStaff: null } as unknown as PendingUpdate;
    const seen = asAuthorSees({ revision: 7, contentRevision: 5 }, pending);
    assert.equal(staleForAuthor(7, seen, null), true, "read before the waiting Update");
    assert.equal(staleForAuthor(8, seen, null), false);
    const write = approvalWrite({ revision: 7, contentRevision: 5 }, pending);
    assert.deepEqual([write.revision, write.contentRevision], [8, 8]);
    // Pictures moved while it waited (14.12.2026): its author's base, 8, stays a base.
    const moved = approvalWrite({ revision: 9, contentRevision: 5 }, pending);
    assert.deepEqual([moved.revision, moved.contentRevision], [10, 8]);
    assert.equal(staleForAuthor(8, moved as { revision: number; contentRevision: number }, null), false);
    // Content written meanwhile (staff, the house): the approved version is the content's revision.
    assert.ok(approvalWrite({ revision: 9 }, pending).contentRevision instanceof FieldValue, "the field is deleted");
  });
});
