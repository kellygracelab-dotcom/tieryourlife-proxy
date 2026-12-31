import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import * as storageModule from "firebase-admin/storage";
import { copyForPublication, refusedAmong } from "../src/publishedPictures";
import type { SafeSearchVerdict } from "../src/safety";
import { VisionLimit } from "../src/visionBudget";

const calm: SafeSearchVerdict = { adult: "VERY_UNLIKELY", racy: "VERY_UNLIKELY", violence: "VERY_UNLIKELY" };

/** Own photographs whose bytes are their id; [gone] are not in the folder. */
function folder(gone: readonly string[] = []): string[] {
  const saved: string[] = [];
  const bucket = {
    name: "b",
    getFiles: async () => [[]],
    file: (path: string) => {
      const id = path.slice(path.lastIndexOf("/") + 1);
      return {
        getMetadata: async () => {
          if (gone.includes(id)) throw new Error("not found");
          return [{ generation: 1 }];
        },
        download: async () => [Buffer.from(id)],
        save: async () => void saved.push(path),
      };
    },
  };
  mock.method(storageModule, "getStorage", () => ({ bucket: () => bucket }));
  return saved;
}

const refusing = (bad: Record<string, Partial<SafeSearchVerdict>>, asked: number[] = []) => async (images: Buffer[]) => {
  asked.push(images.length);
  return images.map((one) => ({ ...calm, ...bad[one.toString()] }));
};

const ids = Array.from({ length: 40 }, (_, at) => `p${at}`);

describe("a publication turned down for its photographs (31.12.2026)", () => {
  afterEach(() => mock.restoreAll());

  it("names every refused photograph with why, in the draft's order, and copies nothing", async () => {
    const saved = folder(["p3"]);
    const asked: number[] = [];
    const outcomes = await copyForPublication("me", "l1", ids, refusing({ p1: { racy: "VERY_LIKELY" }, p20: { adult: "LIKELY" }, p39: { racy: "VERY_LIKELY" } }, asked), { nameSuffix: "_p_x" });
    assert.deepEqual(refusedAmong(outcomes), [
      { pictureId: "p1", because: "racy" },
      { pictureId: "p20", because: "adult" },
      { pictureId: "p39", because: "racy" },
    ]);
    // The missing one is not refused; the others were looked at once each.
    assert.equal(asked.reduce((sum, one) => sum + one, 0), 39);
    assert.deepEqual(saved, []);
  });

  it("names those found so far when the day's limit or Vision stops the look after a refusal", async () => {
    folder();
    const bad = { p1: { racy: "VERY_LIKELY" as const }, p39: { racy: "VERY_LIKELY" as const } };
    let left = 16;
    const charge = async (looks: number) => {
      if (looks > left) throw new VisionLimit(0);
      left -= looks;
    };
    assert.deepEqual(refusedAmong(await copyForPublication("me", "l1", ids, refusing(bad), { nameSuffix: "_p_x", charge })), [{ pictureId: "p1", because: "racy" }]);

    let calls = 0;
    const away = async (images: Buffer[]) => {
      if (++calls > 1) throw new Error("Vision is away");
      return refusing(bad)(images);
    };
    assert.deepEqual(refusedAmong(await copyForPublication("me", "l1", ids, away, { nameSuffix: "_p_x" })), [{ pictureId: "p1", because: "racy" }]);
  });

  it("is still an error when the limit is met before anything is refused", async () => {
    const saved = folder();
    const charge = async () => {
      throw new VisionLimit(0);
    };
    await assert.rejects(copyForPublication("me", "l1", ids, refusing({}), { nameSuffix: "_p_x", charge }), VisionLimit);
    assert.deepEqual(saved, []);
  });

  it("copies all of them when none is refused", async () => {
    const saved = folder();
    const outcomes = await copyForPublication("me", "l1", ids, refusing({}), { nameSuffix: "_p_x" });
    assert.deepEqual(refusedAmong(outcomes), []);
    assert.equal(saved.length, 40);
  });
});
