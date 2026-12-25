import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { handlePictureWarm, linkLanguagesOf, linkPictureIn, linkPictures, PICTURE_WARM_JOBS, pictureWarmJobId, queuePictureWarm, sweepWarmReceipts, WARM_AT_ONCE, WARM_MOST, WARM_RECEIPT_DAYS, WARM_USER_AGENT, warmAddresses, warmJobBetween, warmPathsOf, warmPictures, type PictureWarmWork, type WarmOutcome } from "../src/pictureWarm";

const storage = (path: string) => `https://firebasestorage.googleapis.com/v0/b/tieryourlife.firebasestorage.app/o/${encodeURIComponent(path)}?alt=media`;
const COLLAGE = "https://tieryourlife.com/img/collage/L.webp?v=123";

describe("warming a list's small copies (Web, Coordinator, 28.11.2026)", () => {
  it("takes the published pictures in any address form, each once, and nothing else", () => {
    assert.deepEqual(
      warmPathsOf([
        storage("published/L/p1"),
        "https://tieryourlife.com/img/original/published/catalogue/w-abc",
        "https://tieryourlife.web.app/img/original/published/L/p1",
        "https://image.tmdb.org/t/p/w342/a.jpg",
        storage("avatars/u/x"),
        null,
        undefined,
      ]),
      ["published/L/p1", "published/catalogue/w-abc"],
    );
  });

  it("asks as the site's pages do: the collage at both sizes first, a collage picture at 400, a card at 200, at the duel's 800 and at the largest 1200", () => {
    assert.deepEqual(warmAddresses(["published/L/a"], ["published/L/b"], COLLAGE), [
      COLLAGE,
      `${COLLAGE}${COLLAGE.includes("?") ? "&" : "?"}s=2`,
      "https://tieryourlife.com/img/400/published/L/b?v=3",
      "https://tieryourlife.com/img/200/published/L/a?v=3",
      "https://tieryourlife.com/img/800/published/L/a?v=3",
      "https://tieryourlife.com/img/1200/published/L/a?v=3",
    ]);
    assert.deepEqual(warmAddresses([], [], "https://tieryourlife.com/img/collage/L.webp?v=5").slice(0, 2), ["https://tieryourlife.com/img/collage/L.webp?v=5", "https://tieryourlife.com/img/collage/L.webp?v=5&s=2"]);
    assert.deepEqual(warmAddresses([], [], null), []);
  });

  it("never asks for more pictures than a job may hold", () => {
    const many = Array.from({ length: WARM_MOST + 5 }, (_, at) => `published/L/p${at}`);
    assert.equal(warmAddresses(many, many, null).length, WARM_MOST * 4);
  });

  it("is one job per list and revision", () => {
    assert.equal(pictureWarmJobId("L", 3), "L_3");
  });

  it("queues nothing in the emulator", async () => {
    // Would throw without a Firestore if it tried to write.
    await queuePictureWarm({ listId: "L", revision: 1, cards: ["published/L/p1"], previews: [] }, true);
  });

  it("asks for the link's picture first, and for the rest when that fails", async () => {
    const LINK = "https://tieryourlife.com/og/l/L.png?v=5.9";
    for (const works of [true, false]) {
      const { ref } = job({ listId: "L", revision: works ? 3 : 4, cards: [], previews: [], linkLanguages: ["uk", "en"] });
      const warmed: string[][] = [];
      const told: unknown[][] = [];
      await logged(() => handlePictureWarm(ref, {
        collageOf: async () => COLLAGE,
        linkPictures: async (...asked) => { told.push(asked); if (!works) throw new Error("no"); return [LINK]; },
        warm: async (addresses) => (warmed.push([...addresses]), { asked: 1, ok: 1, failed: 0, failures: [] }),
      }));
      assert.deepEqual(told, [["L", works ? 3 : 4, ["uk", "en"]]]);
      assert.deepEqual(warmed, [[...(works ? [LINK] : []), COLLAGE, `${COLLAGE}&s=2`]]);
    }
  });

  it("asks a few at a time, every address, as the warm-up", async () => {
    let open = 0;
    let most = 0;
    const asked: string[] = [];
    const agents = new Set<string>();
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      open++;
      most = Math.max(most, open);
      asked.push(String(url));
      agents.add(new Headers(init?.headers).get("User-Agent") ?? "");
      await new Promise((resolve) => setTimeout(resolve, 5));
      open--;
      return new Response("x", { status: 200 });
    }) as typeof fetch;
    const addresses = Array.from({ length: 8 }, (_, at) => `https://tieryourlife.com/img/200/published/L/p${at}`);
    const outcome = await warmPictures(addresses, fetcher);
    assert.deepEqual({ asked: outcome.asked, ok: outcome.ok, failed: outcome.failed }, { asked: 8, ok: 8, failed: 0 });
    assert.ok(most <= WARM_AT_ONCE && most > 1);
    assert.deepEqual(asked.sort(), [...addresses].sort());
    assert.deepEqual([...agents], [WARM_USER_AGENT]);
  });

  it("counts a refusal or a dropped ask as failed and goes on", async () => {
    let call = 0;
    const fetcher = (async () => {
      call++;
      if (call === 1) throw new TypeError("fetch failed");
      return new Response("", { status: call === 2 ? 404 : 200 });
    }) as typeof fetch;
    const outcome = await warmPictures(["a", "b", "c"], fetcher, { atOnce: 1 });
    assert.deepEqual({ asked: outcome.asked, ok: outcome.ok, failed: outcome.failed }, { asked: 3, ok: 1, failed: 2 });
    assert.deepEqual(outcome.failures, ["TypeError a", "404 b"]);
  });

  it("draws the link's picture in the author's language and in English", () => {
    assert.deepEqual(linkLanguagesOf("ru-UA"), ["ru-UA", "en"]);
    assert.deepEqual(linkLanguagesOf(undefined, "pt-BR,pt;q=0.9,en;q=0.8"), ["pt-BR", "en"]);
    assert.deepEqual(linkLanguagesOf("uk", "de"), ["uk", "en"], "the site's own language before the browser's");
    assert.deepEqual(linkLanguagesOf("en-GB", "de"), ["en"]);
    assert.deepEqual(linkLanguagesOf("&x=1", "*"), ["en"]);
    assert.deepEqual(linkLanguagesOf(undefined), ["en"]);
  });

  it("takes the link's picture from the list's page, and only one of the site's", () => {
    const page = (address: string) => `<head><meta property="og:title" content="x" /><meta property="og:image" content="${address}" /></head>`;
    assert.equal(linkPictureIn(page("https://tieryourlife.com/og/l/L.png?v=5.9&amp;hl=ru")), "https://tieryourlife.com/og/l/L.png?v=5.9&hl=ru");
    assert.equal(linkPictureIn(page("https://example.com/og/l/L.png")), null);
    assert.equal(linkPictureIn("<head></head>"), null, "a hidden list's page names none");
  });

  it("asks each language's page past the edge's copy, and passes over one that fails", async () => {
    const asked: string[] = [];
    const answers = (async (url: string | URL | Request) => {
      asked.push(String(url));
      if (String(url).includes("hl=de")) throw new TypeError("fetch failed");
      if (String(url).includes("hl=fr")) return new Response("", { status: 503 });
      const own = String(url).includes("hl=uk") ? "&amp;hl=uk" : "";
      return new Response(`<meta property="og:image" content="https://tieryourlife.com/og/l/L.png?v=5.9${own}" />`);
    }) as typeof fetch;
    assert.deepEqual(await linkPictures("L", 7, ["uk", "de", "fr", "xx", "en"], answers), ["https://tieryourlife.com/og/l/L.png?v=5.9&hl=uk", "https://tieryourlife.com/og/l/L.png?v=5.9"], "one the site does not speak is the English one");
    assert.equal(asked[0], "https://tieryourlife.com/l/L?hl=uk&warm=7");
  });

  it("gives up on an address the site does not answer in time", async () => {
    const hanging = ((_url: unknown, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    })) as typeof fetch;
    // AbortSignal.timeout does not hold the event loop open by itself; a real ask's socket does.
    const open = setTimeout(() => undefined, 5_000);
    try {
      const outcome = await warmPictures(["a"], hanging, { waitMs: 20 });
      assert.equal(outcome.failed, 1);
    } finally {
      clearTimeout(open);
    }
  });

  let fakes: Fakes;
  beforeEach(() => {
    fakes = install();
  });
  afterEach(() => fakes.restore());

  function job(data: Record<string, unknown>) {
    const path = `${PICTURE_WARM_JOBS}/${String(data.listId)}_${String(data.revision)}`;
    fakes.db.seed(path, data);
    const ref = fakes.db.collection(PICTURE_WARM_JOBS).doc(path.split("/")[1]) as unknown as DocumentReference;
    return { ref, stored: () => fakes.db.get(path) };
  }

  async function logged(run: () => Promise<void>): Promise<string[]> {
    const lines: string[] = [];
    const log = console.log;
    console.log = (line: string) => void lines.push(line);
    try {
      await run();
    } finally {
      console.log = log;
    }
    return lines;
  }

  it("does the job with the collage the list names now, logs one line and keeps it as the receipt", async () => {
    const { ref, stored } = job({ listId: "L", revision: 2, cards: ["published/L/a", 7], previews: ["published/L/b"] });
    const warmed: string[][] = [];
    const lines = await logged(() => handlePictureWarm(ref, {
      collageOf: async (listId) => (listId === "L" ? COLLAGE : null),
      linkPictures: async () => assert.fail("no language, no page asked"),
      warm: async (addresses): Promise<WarmOutcome> => (warmed.push([...addresses]), { asked: 3, ok: 3, failed: 0, failures: [] }),
    }));
    assert.deepEqual(warmed, [[COLLAGE, `${COLLAGE}&s=2`, "https://tieryourlife.com/img/400/published/L/b?v=3", "https://tieryourlife.com/img/200/published/L/a?v=3", "https://tieryourlife.com/img/800/published/L/a?v=3", "https://tieryourlife.com/img/1200/published/L/a?v=3"]]);
    assert.equal(lines.length, 1);
    assert.deepEqual({ ...stored(), startedAt: undefined, doneAt: undefined }, { listId: "L", revision: 2, cards: ["published/L/a", 7], previews: ["published/L/b"], startedAt: undefined, doneAt: undefined, asked: 3, ok: 3, failed: 0 });
    assert.ok(stored()?.startedAt instanceof Timestamp && stored()?.doneAt instanceof Timestamp);
    assert.match(lines[0], /^Picture warm-up \{"listId":"L","revision":2,"collage":true,"links":0,"asked":3,"ok":3,"failed":0,"failures":\[\],"ms":\d+\}$/);
  });

  it("goes on without the collage when it cannot be read, and asks nothing when there is nothing", async () => {
    const { ref, stored } = job({ listId: "L", revision: 3, cards: [], previews: [] });
    let warmed = 0;
    const lines = await logged(() => handlePictureWarm(ref, {
      collageOf: async () => { throw new Error("firestore said no"); },
      linkPictures: async () => [],
      warm: async () => (warmed++, { asked: 0, ok: 0, failed: 0, failures: [] }),
    }));
    assert.equal(warmed, 0);
    assert.equal(stored()?.asked, 0);
    assert.match(lines[0], /"collage":false,"links":0,"asked":0/);
  });
});

describe("a copy made after the publication (28.11.2026)", () => {
  it("is warmed: the published pictures a list shows now and did not before, cards and collage cells", () => {
    const before = { items: [{ imageUrl: storage("published/L/a") }, { imageUrl: "https://covers.openlibrary.org/b/id/1-L.jpg" }, { imageUrl: null }], previewImages: [storage("published/L/a"), "https://covers.openlibrary.org/b/id/1-L.jpg"] };
    const after = { items: [{ imageUrl: storage("published/L/a") }, { imageUrl: storage("published/L/w-ol1") }, { imageUrl: null }], previewImages: [storage("published/L/a"), storage("published/L/w-ol1")] };
    assert.deepEqual(warmJobBetween("L", 7, before, after), { listId: "L", revision: 7, cards: ["published/L/w-ol1"], previews: ["published/L/w-ol1"] });
  });

  it("asks for nothing when nothing new is shown", () => {
    const same = { items: [{ imageUrl: storage("published/L/a") }], previewImages: [storage("published/L/a")] };
    assert.deepEqual(warmJobBetween("L", "backfill-1", same, same), { listId: "L", revision: "backfill-1", cards: [], previews: [] });
  });
});

describe("each revision warmed once (Codex audit PX22, 03.12.2026)", () => {
  let fakes: Fakes;
  beforeEach(() => {
    fakes = install();
  });
  afterEach(() => fakes.restore());

  const NOW = Date.UTC(2026, 11, 3, 12);
  const DAY = 86_400_000;
  const JOB = { listId: "L", revision: 4, cards: ["published/L/a"], previews: [] };

  async function logged(run: () => Promise<void>): Promise<string[]> {
    const lines: string[] = [];
    const log = console.log;
    console.log = (line: string) => void lines.push(line);
    try {
      await run();
    } finally {
      console.log = log;
    }
    return lines;
  }

  function counting(): PictureWarmWork & { asked: string[][] } {
    const asked: string[][] = [];
    return {
      asked,
      collageOf: async () => null,
      linkPictures: async () => [],
      warm: async (addresses) => (asked.push([...addresses]), { asked: addresses.length, ok: addresses.length, failed: 0, failures: [] }),
    };
  }

  const jobRef = () => fakes.db.collection(PICTURE_WARM_JOBS).doc(pictureWarmJobId("L", 4)) as unknown as DocumentReference;

  it("queues a revision once: queued again, waiting or done, it is left as it is with one line", async () => {
    await queuePictureWarm(JOB, false);
    const lines = await logged(() => queuePictureWarm({ ...JOB, cards: ["published/L/other"] }, false));
    assert.deepEqual(fakes.db.get("pictureWarmJobs/L_4")?.cards, ["published/L/a"]);
    assert.deepEqual(lines, ['Picture warm-up already queued {"listId":"L","revision":4}']);

    const work = counting();
    await logged(() => handlePictureWarm(jobRef(), work, NOW));
    const again = await logged(() => queuePictureWarm(JOB, false));
    assert.equal(again.length, 1);
    assert.equal(fakes.db.get("pictureWarmJobs/L_4")?.asked, 3);
    // Nothing new was created for the trigger to run again.
    assert.equal(fakes.db.log.filter((line) => line === "create pictureWarmJobs/L_4").length, 1);
  });

  it("asks the site once when the same event comes twice, even at the same time", async () => {
    await queuePictureWarm(JOB, false);
    const work = counting();
    const lines = await logged(async () => {
      await Promise.all([handlePictureWarm(jobRef(), work, NOW), handlePictureWarm(jobRef(), work, NOW)]);
      await handlePictureWarm(jobRef(), work, NOW + 60_000);
    });
    assert.equal(work.asked.length, 1);
    assert.equal(lines.filter((line) => line.startsWith("Picture warm-up skipped")).length, 2);
    assert.ok(lines.includes('Picture warm-up skipped {"job":"L_4","reason":"taken"}'));
  });

  it("does nothing for a job that is gone", async () => {
    const work = counting();
    const lines = await logged(() => handlePictureWarm(jobRef(), work, NOW));
    assert.equal(work.asked.length, 0);
    assert.deepEqual(lines, ['Picture warm-up skipped {"job":"L_4","reason":"gone"}']);
    assert.equal(fakes.db.get("pictureWarmJobs/L_4"), undefined);
  });

  it("keeps a receipt for its days, then the nightly sweep removes it, done or not", async () => {
    const at = (ms: number) => Timestamp.fromMillis(ms);
    fakes.db.seed("pictureWarmJobs/A_1", { listId: "A", queuedAt: at(NOW - DAY), doneAt: at(NOW - DAY) });
    fakes.db.seed("pictureWarmJobs/B_1", { listId: "B", queuedAt: at(NOW - WARM_RECEIPT_DAYS * DAY - 1), doneAt: at(NOW - 3 * DAY) });
    fakes.db.seed("pictureWarmJobs/C_1", { listId: "C", queuedAt: at(NOW - 10 * DAY), startedAt: at(NOW - 10 * DAY) });
    assert.equal(await sweepWarmReceipts(NOW), 2);
    assert.deepEqual([...fakes.db.docs.keys()].sort(), ["pictureWarmJobs/A_1"]);
  });
});
