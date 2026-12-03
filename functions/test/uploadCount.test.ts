import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import * as authModule from "firebase-admin/auth";
import { install, type Fakes } from "./fakeFirebase";
import { GUEST_UPLOADS_PER_DAY, judgeUpload, UPLOADS_PER_DAY } from "../src/pictureBytes";
import { countUpload, uploaderIsGuest, uploadUsagePath } from "../src/uploadQuota";

/** B09 and B11 (Codex audit, 01.12.2026): the day's last place goes to exactly one upload, and Auth trouble deletes nothing. */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "warn", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const NOW = Date.UTC(2026, 11, 3, 12);
const day = () => fakes.db.get(uploadUsagePath("u1", NOW));
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const live = async () => false;
const account = async () => false;

describe("concurrentUploadsShareLastSlotCorrectly", () => {
  it("gives two uploads racing for the last place that place and the next, so exactly one is kept", async () => {
    fakes.db.seed(uploadUsagePath("u1", NOW), { count: UPLOADS_PER_DAY - 1 });
    const places = await Promise.all([countUpload("u1", "users/u1/pictures/a", "1", NOW), countUpload("u1", "users/u1/pictures/b", "1", NOW)]);
    assert.deepEqual([...places].sort(), [UPLOADS_PER_DAY, UPLOADS_PER_DAY + 1]);
    const verdicts = await Promise.all(places.map((place) => judgeUpload(jpeg, async () => place, live, account)));
    assert.deepEqual([...verdicts].sort(), ["keep", "overDailyLimit"]);
    assert.equal(day()?.count, UPLOADS_PER_DAY + 1);
  });

  it("counts a file delivered twice once, with the place it had", async () => {
    const first = await countUpload("u1", "users/u1/pictures/a", "7", NOW);
    const again = await countUpload("u1", "users/u1/pictures/a", "7", NOW);
    assert.equal(first, 1);
    assert.equal(again, 1);
    assert.equal(day()?.count, 1);
    // The same name uploaded anew is a new file: a new generation, a new place.
    assert.equal(await countUpload("u1", "users/u1/pictures/a", "8", NOW), 2);
  });

  it("carries on from a day counted before places were kept, and keeps no place past the limit", async () => {
    fakes.db.seed(uploadUsagePath("u1", NOW), { count: UPLOADS_PER_DAY });
    assert.equal(await countUpload("u1", "users/u1/pictures/z", "1", NOW), UPLOADS_PER_DAY + 1);
    assert.equal(day()?.places, undefined);
  });
});

describe("temporaryAuthErrorDefersQuotaDecision", () => {
  const failing = (times: number) => {
    let left = times;
    const real = authModule.getAuth();
    mock.method(authModule, "getAuth", () => ({
      async getUser(uid: string) {
        if (left > 0) {
          left -= 1;
          throw Object.assign(new Error("unavailable"), { code: "auth/internal-error" });
        }
        return real.getUser(uid);
      },
    }));
  };

  it("asks Auth again, and keeps a signed-in person's upload past a guest's day, counted once", async () => {
    fakes.users.set("u1", { uid: "u1", providerData: [{ providerId: "google.com", uid: "g" }] });
    fakes.db.seed(uploadUsagePath("u1", NOW), { count: GUEST_UPLOADS_PER_DAY });
    failing(1);
    const verdict = await judgeUpload(jpeg, () => countUpload("u1", "users/u1/pictures/a", "1", NOW), live, async () => (await uploaderIsGuest("u1", 3, 0)) === true);
    assert.equal(verdict, "keep");
    assert.equal(day()?.count, GUEST_UPLOADS_PER_DAY + 1);
  });

  it("keeps the upload when Auth never answers", async () => {
    fakes.users.set("u1", { uid: "u1", providerData: [] });
    failing(5);
    assert.equal(await uploaderIsGuest("u1", 3, 0), null);
  });

  it("still finds a real guest, and an account that is gone, a guest", async () => {
    fakes.users.set("g1", { uid: "g1", providerData: [] });
    failing(1);
    assert.equal(await uploaderIsGuest("g1", 3, 0), true);
    assert.equal(await uploaderIsGuest("nobody", 3, 0), true);
    const verdict = await judgeUpload(jpeg, async () => GUEST_UPLOADS_PER_DAY + 1, live, async () => (await uploaderIsGuest("g1", 3, 0)) === true);
    assert.equal(verdict, "overDailyLimit");
  });
});
