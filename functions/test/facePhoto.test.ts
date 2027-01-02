import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { addressOf } from "../src/publishedPictures";
import {
  finishRemoval,
  isPhotoUpload,
  keepUploadedPhoto,
  pointsAt,
  readPhotoSlot,
  readRemovedPhoto,
  removeUploadedPhoto,
  restoreUploadedPhoto,
  slotAfterFace,
  sweepRemovedPhotos,
  UNDO_WINDOW_MS,
} from "../src/facePhoto";
import { settingsWire } from "../src/settings";
import { install, type Fakes } from "./fakeFirebase";
import * as storageModule from "firebase-admin/storage";
import { PICTURE_DELETIONS, retryPictureDeletions } from "../src/pictureDeletions";
import { chooseUpload, uploadsByAccount } from "../scripts/face-slots";

const NOW = 1_800_000_000_000;

const BUCKET = "fake-bucket";
const first = addressOf(BUCKET, "avatars/me/up1");
const second = addressOf(BUCKET, "avatars/me/up2");
const card = "https://image.tmdb.org/t/p/w500/a.jpg";

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  fakes.users.set("me", { uid: "me", providerData: [], photoURL: first });
});
afterEach(() => {
  mock.restoreAll();
  fakes.restore();
});

function seedShowing(face: string | null) {
  fakes.db.seed("publishedLists/l1", { authorUid: "me", authorPhotoUrl: face });
  fakes.db.seed("publishedLists/l2", { authorUid: "me", authorPhotoUrl: card });
  fakes.db.seed("publishedLists/theirs", { authorUid: "them", authorPhotoUrl: face });
  fakes.db.seed("rankings/x_me", { uid: "me", authorPhotoUrl: face });
  fakes.db.seed("rankings/l1_them", { uid: "them", listId: "l1", authorPhotoUrl: card, snapshot: { authorPhotoUrl: face, title: "Mine" } });
}

describe("the photo slot", () => {
  it("knows the address of its copy, whatever the token", () => {
    assert.equal(pointsAt(first, BUCKET, "avatars/me/up1"), true);
    assert.equal(pointsAt(`${first}&token=abc`, BUCKET, "avatars/me/up1"), true);
    assert.equal(pointsAt(addressOf(BUCKET, "avatars/me/up10"), BUCKET, "avatars/me/up1"), false);
    assert.equal(pointsAt(null, BUCKET, "avatars/me/up1"), false);
    assert.equal(readPhotoSlot({ pictureId: "../x", url: first, setAt: 1 }), null);
    assert.equal(readPhotoSlot(null), null);
  });

  it("keeps an upload, and is read with the settings", async () => {
    const slot = await keepUploadedPhoto("me", "up1", first, 1000);
    assert.deepEqual(slot, { pictureId: "up1", url: first, setAt: 1000 });
    const stored = fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>;
    assert.deepEqual(settingsWire(stored), { colour: null, photo: slot, noteCorner: null });
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up1"));
  });

  it("stays while the letter or a card is worn: nothing but an upload or a removal touches it", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    fakes.users.get("me")!.photoURL = null;
    assert.deepEqual(readPhotoSlot((fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).photo), { pictureId: "up1", url: first, setAt: 1000 });
  });

  it("a new upload replaces the old photo everywhere it was shown, then deletes it", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    seedShowing(first);
    await keepUploadedPhoto("me", "up2", second, 2000);
    assert.equal((fakes.db.get("publishedLists/l1") as Record<string, unknown>).authorPhotoUrl, second);
    assert.equal((fakes.db.get("publishedLists/l2") as Record<string, unknown>).authorPhotoUrl, card);
    assert.equal((fakes.db.get("publishedLists/theirs") as Record<string, unknown>).authorPhotoUrl, first);
    assert.equal((fakes.db.get("rankings/x_me") as Record<string, unknown>).authorPhotoUrl, second);
    const theirs = fakes.db.get("rankings/l1_them") as { authorPhotoUrl: string; snapshot: Record<string, unknown> };
    assert.equal(theirs.authorPhotoUrl, card);
    assert.deepEqual(theirs.snapshot, { authorPhotoUrl: second, title: "Mine" });
    assert.equal(fakes.users.get("me")!.photoURL, second);
    assert.ok(fakes.log.includes("deleteFile avatars/me/up1"));
  });

  it("the same upload again deletes nothing", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    await keepUploadedPhoto("me", "up1", first, 2000);
    assert.ok(!fakes.log.some((line) => line.startsWith("deleteFile")));
  });

  it("Remove your photo: the face showing it becomes the letter at once, the slot is empty, the file waits for Undo", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    seedShowing(first);
    assert.deepEqual(await removeUploadedPhoto("me", NOW), { pictureId: "up1", url: first, setAt: 1000, removedAt: NOW, wasWorn: true });
    assert.equal((fakes.db.get("publishedLists/l1") as Record<string, unknown>).authorPhotoUrl, null);
    assert.equal((fakes.db.get("rankings/x_me") as Record<string, unknown>).authorPhotoUrl, null);
    assert.equal(fakes.users.get("me")!.photoURL, null);
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up1"));
    assert.deepEqual(settingsWire(fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).photo, null);
    assert.equal(await removeUploadedPhoto("me", NOW + 1), null);
  });

  it("Undo puts it back in the slot while the copy is kept, saying it was worn", async () => {
    fakes.files.push("avatars/me/up1");
    await keepUploadedPhoto("me", "up1", first, 1000);
    await removeUploadedPhoto("me", NOW);
    assert.deepEqual(await restoreUploadedPhoto("me", NOW + 5000), { ok: true, photo: { pictureId: "up1", url: first, setAt: 1000 }, wasWorn: true });
    assert.deepEqual(readPhotoSlot((fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).photo), { pictureId: "up1", url: first, setAt: 1000 });
    assert.deepEqual(await restoreUploadedPhoto("me", NOW + 6000), { ok: false, why: "taken", photo: { pictureId: "up1", url: first, setAt: 1000 } });
    assert.equal(await finishRemoval("me", (fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).removedPhoto, NOW + UNDO_WINDOW_MS + 1), false);
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up1"));
  });

  it("has nothing to put back once the window is over, or once a new photo came", async () => {
    fakes.files.push("avatars/me/up1");
    await keepUploadedPhoto("me", "up1", first, 1000);
    await removeUploadedPhoto("me", NOW);
    assert.deepEqual(await restoreUploadedPhoto("me", NOW + UNDO_WINDOW_MS + 1), { ok: false, why: "nothing", photo: null });
    await keepUploadedPhoto("me", "up2", second, NOW + 10);
    assert.deepEqual(await restoreUploadedPhoto("me", NOW + 20), { ok: false, why: "taken", photo: { pictureId: "up2", url: second, setAt: NOW + 10 } });
  });

  it("deletes the copy after the window, as read or by the daily sweep, and an earlier removal's at the next one", async () => {
    fakes.files.push("avatars/me/up1", "avatars/me/up2");
    await keepUploadedPhoto("me", "up1", first, 1000);
    await removeUploadedPhoto("me", NOW);
    assert.equal(await sweepRemovedPhotos(NOW + UNDO_WINDOW_MS), 0);
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up1"));
    assert.equal(await sweepRemovedPhotos(NOW + UNDO_WINDOW_MS + 1), 1);
    assert.ok(fakes.log.includes("deleteFile avatars/me/up1"));
    assert.equal((fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).removedPhoto, null);

    await keepUploadedPhoto("me", "up2", second, NOW + 10);
    await removeUploadedPhoto("me", NOW + 20);
    fakes.files.push("avatars/me/up3");
    await keepUploadedPhoto("me", "up3", addressOf(BUCKET, "avatars/me/up3"), NOW + 30);
    await removeUploadedPhoto("me", NOW + 40);
    assert.ok(fakes.log.includes("deleteFile avatars/me/up2"), "only the last removal waits for Undo");
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up3"));
  });

  it("avatarRemovalRetriesFailedDeletion: a copy whose deletion fails is kept for the retries, and the next pass deletes it (Codex audit B10)", async () => {
    // Storage refuses the first deletion of the removed copy.
    const live = new Set(["avatars/me/up1", "avatars/me/up2"]);
    let refusals = 1;
    const bucket = {
      name: BUCKET,
      file: (name: string) => ({
        name,
        async delete() {
          if (name === "avatars/me/up1" && refusals-- > 0) throw Object.assign(new Error("Storage is busy"), { code: 503 });
          if (!live.delete(name)) throw Object.assign(new Error("No such object"), { code: 404 });
        },
        async exists() {
          return [live.has(name)];
        },
      }),
      async getFiles() {
        return [[]] as [never[]];
      },
    };
    mock.method(storageModule, "getStorage", () => ({ bucket: () => bucket }));
    await keepUploadedPhoto("me", "up1", first, 1000);
    await removeUploadedPhoto("me", NOW);
    // A new face is chosen meanwhile and has to stay.
    await keepUploadedPhoto("me", "up2", second, NOW + 10);
    assert.equal(await sweepRemovedPhotos(NOW + UNDO_WINDOW_MS + 1), 1);
    assert.ok(live.has("avatars/me/up1"), "the refused copy is still there");
    const queued = [...fakes.db.docs.entries()].filter(([path]) => path.startsWith(`${PICTURE_DELETIONS}/`)).map(([, data]) => data.paths);
    assert.deepEqual(queued, [["avatars/me/up1"]], "kept for the retries, with nothing else pointing at it");

    // The instance restarted; the quarter-hourly pass finds it by the queue alone.
    assert.deepEqual(await retryPictureDeletions(async () => undefined, bucket), { done: 1, left: 0, deleted: 1 });
    assert.equal(live.has("avatars/me/up1"), false);
    assert.ok(live.has("avatars/me/up2"), "the new face stays");
    assert.deepEqual(readPhotoSlot((fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).photo), { pictureId: "up2", url: second, setAt: NOW + 10 });
  });

  it("keeps the removed photo for the next pass when its failed deletion cannot even be kept", async () => {
    mock.method(storageModule, "getStorage", () => ({
      bucket: () => ({ name: BUCKET, file: (name: string) => ({ name, delete: async () => { throw Object.assign(new Error("busy"), { code: 503 }); } }) }),
    }));
    await keepUploadedPhoto("me", "up1", first, 1000);
    await removeUploadedPhoto("me", NOW);
    mock.method(fakes.db.collection(PICTURE_DELETIONS).constructor.prototype, "add", async () => { throw new Error("Firestore is down"); });
    await assert.rejects(finishRemoval("me", (fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).removedPhoto, NOW + UNDO_WINDOW_MS + 1));
    assert.equal(readRemovedPhoto((fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).removedPhoto)?.pictureId, "up1");
  });

  it("leaves a face that is not the photo alone when the photo goes", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    fakes.users.get("me")!.photoURL = card;
    await removeUploadedPhoto("me");
    assert.equal(fakes.users.get("me")!.photoURL, card);
  });
});

describe("filling the slots of accounts from before (npm run face-slots)", () => {
  const files = [
    { name: "avatars/me/up1", createdMs: 1000 },
    { name: "avatars/me/up2", createdMs: 3000 },
    { name: "avatars/me/w-0123456789abcdef0123456789abcdef", createdMs: 9000 },
    { name: "avatars/you/up9", createdMs: 2000 },
    { name: "avatars/me/deeper/x", createdMs: 5000 },
  ];

  it("counts only uploads, never copies of other pictures", () => {
    const byUid = uploadsByAccount(files);
    assert.deepEqual([...byUid.keys()].sort(), ["me", "you"]);
    assert.deepEqual(byUid.get("me")!.map((one) => one.pictureId), ["up1", "up2"]);
  });

  it("takes the upload worn, else the newest", () => {
    const mine = uploadsByAccount(files).get("me")!;
    assert.equal(chooseUpload(mine, first, BUCKET)!.pictureId, "up1");
    assert.equal(chooseUpload(mine, null, BUCKET)!.pictureId, "up2");
    assert.equal(chooseUpload(mine, card, BUCKET)!.pictureId, "up2");
  });
});

describe("POST /lists/face without ?upload=1 (a card's picture worn as a face)", () => {
  it("knows an upload only by the flag", () => {
    assert.equal(isPhotoUpload({ upload: "1" }), true);
    assert.equal(isPhotoUpload({ upload: "true" }), true);
    assert.equal(isPhotoUpload({ upload: ["1"] }), true);
    for (const query of [{}, { upload: "0" }, { upload: "" }, { upload: "yes" }, { photo: "1" }]) assert.equal(isPhotoUpload(query), false, JSON.stringify(query));
  });

  it("leaves the slot and the uploaded photo alone, as every client before sent it", async () => {
    fakes.files.push("avatars/me/up1", "avatars/me/card7");
    await keepUploadedPhoto("me", "up1", first, 1000);
    seedShowing(first);
    const before = structuredClone(fakes.db.get("accounts/me/settings/appearance"));
    assert.equal(await slotAfterFace("me", "card7", addressOf(BUCKET, "avatars/me/card7"), {}, NOW), null);
    assert.deepEqual(fakes.db.get("accounts/me/settings/appearance"), before);
    assert.ok(!fakes.log.some((line) => line.startsWith("deleteFile")), "no file deleted");
    assert.equal((fakes.db.get("publishedLists/l1") as Record<string, unknown>).authorPhotoUrl, first);
    assert.equal(fakes.users.get("me")!.photoURL, first);
  });

  it("with ?upload=1 the new photo takes the slot and the old one goes", async () => {
    await keepUploadedPhoto("me", "up1", first, 1000);
    assert.deepEqual(await slotAfterFace("me", "up2", second, { upload: "1" }, NOW), { pictureId: "up2", url: second, setAt: NOW });
    assert.ok(fakes.log.includes("deleteFile avatars/me/up1"));
  });
});

describe("while the photo is worn, the server may not change the account's face (QA D12, 19.11.2026)", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const authModule = require("firebase-admin/auth") as { getAuth: () => unknown };
  const denied = Object.assign(new Error("insufficient permission"), { code: "auth/insufficient-permission" });

  /** Auth as in production: reads accounts, refuses to change them. */
  function authReadsOnly(): void {
    mock.method(authModule, "getAuth", () => ({
      getUser: async (uid: string) => fakes.users.get(uid),
      updateUser: async () => {
        throw denied;
      },
    }));
  }

  it("an upload still replaces the photo everywhere, the client putting it on the account", async () => {
    fakes.files.push("avatars/me/up1");
    await keepUploadedPhoto("me", "up1", first, 1000);
    seedShowing(first);
    authReadsOnly();
    assert.deepEqual(await keepUploadedPhoto("me", "up2", second, 2000), { pictureId: "up2", url: second, setAt: 2000 });
    assert.equal((fakes.db.get("publishedLists/l1") as Record<string, unknown>).authorPhotoUrl, second);
    assert.ok(fakes.log.includes("deleteFile avatars/me/up1"));
  });

  it("Remove still answers, saying it was worn, and Undo says so too", async () => {
    fakes.files.push("avatars/me/up1");
    await keepUploadedPhoto("me", "up1", first, 1000);
    seedShowing(first);
    authReadsOnly();
    const removed = await removeUploadedPhoto("me", NOW);
    assert.equal(removed?.wasWorn, true);
    assert.equal(settingsWire(fakes.db.get("accounts/me/settings/appearance") as Record<string, unknown>).photo, null);
    assert.equal((fakes.db.get("rankings/x_me") as Record<string, unknown>).authorPhotoUrl, null);
    assert.deepEqual(await restoreUploadedPhoto("me", NOW + 1000), { ok: true, photo: { pictureId: "up1", url: first, setAt: 1000 }, wasWorn: true });
  });

  it("changes nothing in the slot when a step fails: the upload's slot and the removal go back", async () => {
    fakes.files.push("avatars/me/up1", "avatars/me/up0");
    await keepUploadedPhoto("me", "up0", addressOf(BUCKET, "avatars/me/up0"), 500);
    await removeUploadedPhoto("me", NOW - 1000);
    await keepUploadedPhoto("me", "up1", first, 1000);
    const before = structuredClone(fakes.db.get("accounts/me/settings/appearance"));
    mock.method(authModule, "getAuth", () => ({
      getUser: async () => {
        throw new Error("Auth is down");
      },
    }));
    await assert.rejects(keepUploadedPhoto("me", "up2", second, 2000), /Auth is down/);
    assert.deepEqual(fakes.db.get("accounts/me/settings/appearance"), before);
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up1"));
    await assert.rejects(removeUploadedPhoto("me", NOW), /Auth is down/);
    assert.deepEqual(fakes.db.get("accounts/me/settings/appearance"), before);
    assert.ok(!fakes.log.includes("deleteFile avatars/me/up0"), "the earlier removal can still be undone");
  });
});
