import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { callWebCdnPurge, notePurge, PURGE_PATHS_PER_NOTE, purgeWaitingNotes, takeDownPictures, WEB_CDN_PURGE_URL, WEB_CDN_PURGES, type TakedownPictureTools, type WebCdnPurge } from "../src/webCdnPurge";

function tools(over: Partial<TakedownPictureTools> = {}) {
  const steps: string[] = [];
  const asked: WebCdnPurge[] = [];
  const all: TakedownPictureTools = {
    ownFiles: async (listId) => (steps.push("list"), [`published/${listId}/p1`, `published/${listId}/w200/p1`]),
    discardOwn: async () => void steps.push("discard own"),
    discardCopies: async () => (steps.push("discard copies"), ["published/M/L-p1", "published/L/p1"]),
    askPurge: async (purge) => void (steps.push("ask"), asked.push(purge)),
    callPurge: async () => void steps.push("call"),
    ...over,
  };
  return { all, steps, asked };
}

describe("a takedown asks the site to clear its CDN (Web, 28.11.2026)", () => {
  it("writes to the collection Web's trigger reads", () => {
    assert.equal(WEB_CDN_PURGES, "webCdnPurges");
  });

  it("asks only after every file is deleted, naming each once by its full path", async () => {
    const { all, steps, asked } = tools();
    await takeDownPictures("L", all);
    assert.deepEqual(steps, ["list", "discard own", "discard copies", "ask", "call"]);
    assert.deepEqual(asked, [{ listId: "L", reason: "takedown", paths: ["published/L/p1", "published/L/w200/p1", "published/M/L-p1"] }]);
  });

  it("leaves the takedown done when the note cannot be written, and still calls for notes waiting", async () => {
    const { all, steps } = tools({ askPurge: async () => { throw new Error("firestore said no"); } });
    const errors = console.error;
    console.error = () => undefined;
    try {
      await takeDownPictures("L", all);
    } finally {
      console.error = errors;
    }
    assert.deepEqual(steps, ["list", "discard own", "discard copies", "call"]);
  });

  it("leaves the takedown done when the site's call fails, the note waiting", async () => {
    const { all, asked } = tools({ callPurge: async () => { throw new Error("timeout"); } });
    const warn = console.warn;
    const warned: string[] = [];
    console.warn = (line: string) => void warned.push(line);
    try {
      await takeDownPictures("L", all);
    } finally {
      console.warn = warn;
    }
    assert.equal(asked.length, 1);
    assert.deepEqual(warned, ["Web CDN purge call failed for L: timeout"]);
  });

  it("calls the site's route by POST with no body, and takes only a 2xx as done", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const answering = (status: number) => (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push([String(url), init]);
      return new Response("{}", { status });
    }) as typeof fetch;
    await callWebCdnPurge(answering(200));
    assert.equal(calls[0][0], WEB_CDN_PURGE_URL);
    assert.equal(calls[0][1]?.method, "POST");
    assert.equal(calls[0][1]?.body, undefined);
    assert.ok(calls[0][1]?.signal instanceof AbortSignal);
    await assert.rejects(callWebCdnPurge(answering(504)), /HTTP 504/);
  });

  it("gives up waiting after the time it is given", async () => {
    const hanging = ((_url: unknown, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    })) as typeof fetch;
    // AbortSignal.timeout does not hold the event loop open by itself; a real call's socket does.
    const open = setTimeout(() => undefined, 5_000);
    try {
      await assert.rejects(callWebCdnPurge(hanging, 20));
    } finally {
      clearTimeout(open);
    }
  });

  it("asks nothing when the pictures could not be deleted, so the takedown fails as before", async () => {
    const { all, asked } = tools({ discardOwn: async () => { throw new Error("storage said no"); } });
    await assert.rejects(takeDownPictures("L", all), /storage said no/);
    assert.deepEqual(asked, []);
  });
});

describe("a note when an author withdraws a list or an account is erased (Web, Coordinator, 28.11.2026)", () => {
  const recorder = () => {
    const steps: string[] = [];
    const asked: WebCdnPurge[] = [];
    return { steps, asked, tools: { askPurge: async (purge: WebCdnPurge) => void (steps.push("ask"), asked.push(purge)), callPurge: async () => void steps.push("call") } };
  };

  it("writes the note with each path once and calls the site at once, as a takedown does", async () => {
    const { steps, asked, tools } = recorder();
    await notePurge({ listId: "L", reason: "takedown", paths: ["published/L/p1", "published/L/w200/p1", "published/L/p1"] }, tools);
    assert.deepEqual(steps, ["ask", "call"]);
    assert.deepEqual(asked, [{ listId: "L", reason: "takedown", paths: ["published/L/p1", "published/L/w200/p1"] }]);
  });

  it("only leaves the note for a withdrawal or an erasure: the hourly look calls", async () => {
    const { steps, asked, tools } = recorder();
    await notePurge({ listId: "L", reason: "withdrawn", paths: ["published/L/p1"] }, tools, { now: false });
    assert.deepEqual(steps, ["ask"]);
    assert.equal(asked[0].reason, "withdrawn");
  });

  it("writes an account's many paths in parts a document holds, and a note with no path at all", async () => {
    const { asked, tools } = recorder();
    const paths = Array.from({ length: PURGE_PATHS_PER_NOTE * 2 + 1 }, (_, n) => `published/L/p${n}`);
    await notePurge({ listId: "L", listIds: ["L", "M"], reason: "erased", paths }, tools, { now: false });
    assert.deepEqual(asked.map((note) => note.paths.length), [PURGE_PATHS_PER_NOTE, PURGE_PATHS_PER_NOTE, 1]);
    assert.ok(asked.every((note) => note.reason === "erased" && note.listIds?.join() === "L,M"));
    assert.deepEqual(asked.flatMap((note) => note.paths), paths);
    const empty = recorder();
    await notePurge({ listId: "L", reason: "erased", paths: [] }, empty.tools, { now: false });
    assert.deepEqual(empty.asked.map((note) => note.paths), [[]]);
  });

  it("never fails the withdrawal or the erasure: a note not written still calls, a call that fails is let go", async () => {
    const steps: string[] = [];
    await notePurge({ listId: "L", reason: "takedown", paths: [] }, {
      askPurge: async () => { steps.push("ask"); throw new Error("firestore said no"); },
      callPurge: async () => { steps.push("call"); throw new Error("HTTP 503"); },
    });
    assert.deepEqual(steps, ["ask", "call"]);
  });
});

describe("the hourly look at notes waiting (28.11.2026)", () => {
  it("calls the site once when a note waits, and not at all when none does", async () => {
    let calls = 0;
    assert.equal(await purgeWaitingNotes(async () => true, async () => void calls++), true);
    assert.equal(await purgeWaitingNotes(async () => false, async () => void calls++), false);
    assert.equal(calls, 1);
  });

  it("never throws: notes that cannot be read call nothing, a call that fails is let go", async () => {
    let calls = 0;
    assert.equal(await purgeWaitingNotes(async () => { throw new Error("firestore said no"); }, async () => void calls++), false);
    assert.equal(calls, 0);
    assert.equal(await purgeWaitingNotes(async () => true, async () => { throw new Error("HTTP 503"); }), true);
  });
});
