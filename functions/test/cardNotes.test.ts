import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { forget, readOne, toIndexEntry, write } from "../src/boards";
import { MAX_NOTE_LENGTH, MAX_NOTES_BYTES, MAX_NOTES_PART_BYTES, notesFromParts, notesToParts, readNote, settleNotes, type CardNote } from "../src/cardNotes";
import { eraseAccount } from "../src/erase";
import { decidePublish, settle } from "../src/publishing";
import { addedCardsBody, decidePublication } from "../src/rankings";
import { readStartedBody } from "../src/started";
import { readBatch, tallyOfBatch } from "../src/statsKeys";
import { settingsRoute } from "../src/settings";
import { MAX_BOARD_BYTES } from "../src/sync";

/** A person's own text on a card (02.01.2027): only theirs, and never lost by a client that does not know it. */

const SECRET = "только моё: плакала на финале";
const T0 = 1_798_850_000_000;
const note = (text: string, createdAt = T0, updatedAt = T0): CardNote => ({ text, createdAt, updatedAt });

let fakes: Fakes;
let logged: string[];
beforeEach(() => {
  fakes = install();
  logged = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    mock.method(console, level, (...args: unknown[]) => void logged.push(args.map((arg) => (arg instanceof Error ? `${arg.stack} ${JSON.stringify(arg)}` : typeof arg === "string" ? arg : JSON.stringify(arg))).join(" ")));
  }
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const me = { uid: "u1", isAnonymous: false, name: "Me", picture: null, email: null } as Identity;
const BOARD = "accounts/u1/boards/b1";

interface Sent {
  uid: string;
  title?: string;
  note?: unknown;
  catalogueId?: unknown;
  deletedAt?: number;
  tierUid?: string;
  position?: number;
}
const body = (items: Sent[], more: Record<string, unknown> = {}) => ({
  title: "Films",
  displayMode: "WRAP",
  tiers: [
    { uid: "t-s", position: 0, label: "S", colorLight: "#112233", colorDark: "#445566" },
    { uid: "t-pool", position: 1, label: "Pool", colorLight: "#112233", colorDark: "#445566", isPool: true },
  ],
  items: items.map((item, at) => ({ tierUid: "t-s", position: at, title: item.uid, source: "MANUAL", ...item })),
  play: null,
  ...more,
});

type Answer = { status: number; body: Record<string, unknown> };
async function answered(act: (response: never) => Promise<unknown>): Promise<Answer> {
  const answer: Answer = { status: 0, body: {} };
  const response = {
    status: (code: number) => ((answer.status = code), response),
    json: (sent: Record<string, unknown>) => ((answer.body = JSON.parse(JSON.stringify(sent)) as Record<string, unknown>), response),
    send: () => response,
    setHeader: () => response,
  };
  await act(response as never);
  return answer;
}
async function put(sent: unknown, id = "b1"): Promise<Answer> {
  const answer = await answered((response) => write(response, me, id, JSON.parse(JSON.stringify(sent))));
  // The fake keeps the word for the server's time; a board is read back with a time.
  for (const [path, data] of fakes.db.docs) if (data.updatedAt === "serverTimestamp") fakes.db.seed(path, { ...data, updatedAt: { toMillis: () => T0 } });
  return answer;
}

async function read(): Promise<{ revision: number; fingerprint: string; items: (Sent & { note?: CardNote })[] }> {
  const answer = await answered((response) => readOne(response, me, "b1"));
  assert.equal(answer.status, 200);
  return answer.body as never;
}
const textsOf = (board: { items: (Sent & { note?: CardNote })[] }) => Object.fromEntries(board.items.filter((item) => item.note).map((item) => [item.uid, item.note!.text]));
const indexed = () => toIndexEntry("b1", fakes.db.get(BOARD) as never) as Record<string, unknown>;
const noteDocs = () => [...fakes.db.docs.keys()].filter((path) => path.startsWith("accounts/u1/notes/"));

describe("the shared examples of a text in a board's fingerprint", () => {
  type Card = { uid: string; tierUid: string; position: number; title: string; pictureId: string | null; imageUrl: string | null; source: string; deletedAt: number | null; note?: CardNote };
  const { cases } = JSON.parse(readFileSync(join(__dirname, "..", "..", "test", "note-fingerprint-vectors.json"), "utf-8")) as { cases: { about: string; board: { items: Card[] }; boardText: string; sha256: string }[] };
  const fields = (...all: string[]) => all.map((one) => `${one.length}:${one}|`).join("");
  for (const { about, board, boardText, sha256 } of cases) {
    it(about, () => {
      const texts = [...board.items].sort((a, b) => (a.uid < b.uid ? -1 : 1)).map((item) => (item.note ? fields("note", item.uid, item.note.text) : "")).join("");
      assert.ok(boardText.endsWith(texts));
      assert.equal(boardText.slice(0, boardText.length - texts.length).includes("4:note|"), false);
      assert.equal(createHash("sha256").update(boardText, "utf8").digest("hex"), sha256);
      // The server hands a text back to the letter, or the two sides would take different fingerprints.
      for (const item of board.items) if (item.note) assert.deepEqual(readNote(item.note, T0 * 2), item.note);
    });
  }
});

describe("a text as sent", () => {
  it("is kept to the letter, with whole times no later than now", () => {
    assert.deepEqual(readNote({ text: " a\r\n\n b ", createdAt: 5.9, updatedAt: 9.2 }, T0), { text: " a\r\n\n b ", createdAt: 5, updatedAt: 9 });
    assert.deepEqual(readNote({ text: "a", createdAt: T0 + 9, updatedAt: T0 + 5 }, T0), { text: "a", createdAt: T0, updatedAt: T0 });
    assert.equal(readNote({ text: " \n ", createdAt: 1, updatedAt: 1 }, T0), null);
    assert.equal(readNote(null, T0), null);
  });

  it("is refused when it is no text, or longer than two merged edits could be", () => {
    for (const wrong of ["text", 5, [], {}, { text: "a" }, { text: 5, createdAt: 1, updatedAt: 1 }, { text: "a", createdAt: 0, updatedAt: 1 }, { text: "a".repeat(MAX_NOTE_LENGTH + 1), createdAt: 1, updatedAt: 1 }]) {
      assert.equal(readNote(wrong, T0), "invalid", JSON.stringify(wrong).slice(0, 60));
    }
    assert.notEqual(readNote({ text: "a".repeat(8002), createdAt: 1, updatedAt: 1 }, T0), "invalid");
  });

  it("survives its storage whole: emoji, half an emoji, quotes, a zero", () => {
    const texts = ["🙂", "\ud83d", '"\\\n\u2028', "\u0000", "ж".repeat(MAX_NOTE_LENGTH)];
    const notes = new Map(texts.map((text, at) => [`c${at}`, note(text)]));
    assert.deepEqual(new Map(notesFromParts(JSON.parse(JSON.stringify(notesToParts(notes))) as string[])), notes);
    assert.deepEqual(notesToParts(new Map()), []);
  });
});

describe("texts on an account's board", () => {
  it("come back with the board, and are not in its document", async () => {
    assert.equal((await put(body([{ uid: "a", note: note(SECRET) }, { uid: "b", note: null }], { fingerprint: "f1" }))).status, 200);
    const board = await read();
    assert.deepEqual(board.items[0].note, note(SECRET));
    assert.equal("note" in board.items[1], false);
    assert.equal(board.fingerprint, "f1");
    for (const [path, data] of fakes.db.docs) assert.equal(JSON.stringify(data).includes("плакала"), path.startsWith("accounts/u1/notes/"), path);
  });

  it("stay when a client from before them saves the board, and its repeated save is the same save", async () => {
    await put(body([{ uid: "a", note: note(SECRET) }, { uid: "b" }], { fingerprint: "new-client" }));
    const old = body([{ uid: "b" }, { uid: "a", title: "Renamed", tierUid: "t-pool", deletedAt: T0 }], { basedOn: 1, fingerprint: "old-client" });
    assert.deepEqual((await put(old)).body, { uid: "b1", revision: 2 });
    const board = await read();
    assert.deepEqual(textsOf(board), { a: SECRET });
    // Its fingerprint says nothing of the text, so the account's own stands for the whole: a new client reads the board again.
    assert.match(board.fingerprint, /^state-v1:[a-f0-9]{64}$/);
    // The answer was lost and the phone sends it again over the old revision: no conflict, no second copy, no new revision.
    assert.deepEqual(await put(old), { status: 200, body: { uid: "b1", revision: 2 } });
    assert.deepEqual(textsOf(await read()), { a: SECRET });
    // Saved once more from there, still kept.
    assert.equal((await put({ ...old, basedOn: 2, title: "Again", fingerprint: "old-2" })).body.revision, 3);
    assert.deepEqual(textsOf(await read()), { a: SECRET });
  });

  it("are told apart by the account's fingerprint when two are kept", async () => {
    const saved = async (text: string) => {
      fakes.db.docs.clear();
      await put(body([{ uid: "a", note: note(text) }], { fingerprint: "x" }));
      await put(body([{ uid: "a" }], { basedOn: 1, fingerprint: "old" }));
      return (await read()).fingerprint;
    };
    assert.notEqual(await saved("one"), await saved("two"));
    assert.equal(await saved("one"), await saved("one"));
  });

  it("go only when said: null takes one off, a repeat of it is the same save", async () => {
    await put(body([{ uid: "a", note: note("one") }, { uid: "b", note: note("two") }], { fingerprint: "f1" }));
    const without = body([{ uid: "a", note: null }, { uid: "b", note: note("two") }], { basedOn: 1, fingerprint: "f2" });
    assert.equal((await put(without)).body.revision, 2);
    assert.equal((await put(without)).body.revision, 2);
    const board = await read();
    assert.deepEqual(textsOf(board), { b: "two" });
    assert.equal(board.fingerprint, "f2");
    await put(body([{ uid: "a", note: null }, { uid: "b", note: null }], { basedOn: 2, fingerprint: "f3" }));
    assert.deepEqual(noteDocs(), []);
    assert.equal("separateNotes" in fakes.db.get(BOARD)!, false);
  });

  it("are never lost to a fingerprint that does not speak of them", async () => {
    await put(body([{ uid: "a", note: note("one") }], { fingerprint: "same" }));
    const stale = await put(body([{ uid: "a", note: note("another") }], { basedOn: 0, fingerprint: "same" }));
    assert.equal(stale.status, 409);
    assert.deepEqual(textsOf(stale.body.board as never), { a: "one" });
    // Only the time differs: the same board.
    assert.equal((await put(body([{ uid: "a", note: note("one", T0, T0 + 5) }], { basedOn: 0, fingerprint: "same" }))).status, 200);
  });

  it("are written again only when they change", async () => {
    await put(body([{ uid: "a", note: note("one") }], { fingerprint: "f1" }));
    const written = () => fakes.log.filter((line) => line === "set accounts/u1/notes/b1~0").length;
    await put(body([{ uid: "a", title: "Renamed", note: note("one") }], { basedOn: 1, fingerprint: "f2" }));
    assert.equal(written(), 1);
    await put(body([{ uid: "a", title: "Renamed", note: note("two") }], { basedOn: 2, fingerprint: "f3" }));
    assert.equal(written(), 2);
    assert.deepEqual(textsOf(await read()), { a: "two" });
  });

  it("are counted in the index, where a phone just updated sees which boards it took without them", async () => {
    await put(body([{ uid: "a", note: note(SECRET) }, { uid: "b", note: note("two"), deletedAt: T0 }, { uid: "c" }], { fingerprint: "f1" }));
    assert.equal(indexed().notes, 2);
    assert.equal(JSON.stringify(indexed()).includes(SECRET), false);
    await put(body([{ uid: "a" }, { uid: "b" }, { uid: "c" }], { basedOn: 1, fingerprint: "old" }));
    assert.equal(indexed().notes, 2);
    await put(body([{ uid: "a", note: null }, { uid: "b", note: note("two") }], { basedOn: 2 }));
    assert.equal(indexed().notes, 1);
    await put(body([{ uid: "b", note: null }], { basedOn: 3 }));
    assert.equal("notes" in indexed(), false);
    await put(body([{ uid: "b", note: note("again") }], { basedOn: 4 }));
    await answered((response) => forget(response, me, "b1", "cloud"));
    assert.equal("separateNotes" in fakes.db.get(BOARD)!, false);
  });

  it("go with a card that left the board for good, and with the board", async () => {
    await put(body([{ uid: "a", note: note("one") }, { uid: "b", note: note("two") }]));
    await put(body([{ uid: "b", note: note("two") }], { basedOn: 1 }));
    await put(body([{ uid: "b", note: note("two") }, { uid: "a" }], { basedOn: 2 }));
    assert.deepEqual(textsOf(await read()), { b: "two" });
    await put(body([{ uid: "a", note: note("another board's") }]), "b2");
    await answered((response) => forget(response, me, "b1", "forever"));
    assert.deepEqual(noteDocs(), ["accounts/u1/notes/b2~0"]);
    assert.equal(fakes.db.get(BOARD)?.deleted, true);
    // Back over its marker, it has the texts it is sent with and no others.
    await put(body([{ uid: "a", note: note("back") }, { uid: "b" }], { basedOn: 4 }));
    assert.deepEqual(textsOf(await read()), { a: "back" });
  });

  it("refuse a wrong one without saying what it was, and leave the board as it stood", async () => {
    await put(body([{ uid: "a", note: note("one") }]));
    const answer = await put(body([{ uid: "a", note: { text: SECRET } }], { basedOn: 1 }));
    assert.equal(answer.status, 400);
    assert.equal(answer.body.code, "INVALID");
    assert.match(String(answer.body.error), /items\[\]\.note/);
    assert.equal(JSON.stringify(answer.body).includes(SECRET), false);
    assert.deepEqual(textsOf(await read()), { a: "one" });
  });
});

describe("much writing", () => {
  const heavy = (count: number, text: string) => Array.from({ length: count }, (_, at) => ({ uid: `card-${String(at).padStart(4, "0")}`, note: note(text) }));

  it("does not stop a board from being kept, however far past the board's own limit", async () => {
    const items = heavy(600, "ж".repeat(4000));
    assert.ok(Buffer.byteLength(JSON.stringify(items)) > 6 * MAX_BOARD_BYTES);
    assert.equal((await put(body(items, { fingerprint: "f1" }))).status, 200);
    assert.equal(Object.keys(textsOf(await read())).length, 600);
    assert.ok(noteDocs().length > 6);
    for (const path of noteDocs()) assert.ok(Buffer.byteLength(JSON.stringify(fakes.db.get(path))) < 1_000_000, path);
    // An old client's save keeps every one of them, and fewer texts leave no document behind.
    assert.equal((await put(body(items.map(({ uid }) => ({ uid })), { basedOn: 1, fingerprint: "old" }))).status, 200);
    assert.equal(Object.keys(textsOf(await read())).length, 600);
    await put(body(items.map((item, at) => ({ ...item, note: at === 0 ? item.note : null })), { basedOn: 2 }));
    assert.deepEqual(noteDocs(), ["accounts/u1/notes/b1~0"]);
  });

  it("is refused past a commit's size, and what was kept stays", async () => {
    await put(body([{ uid: "card-0000", note: note("one") }]));
    const answer = await put(body(heavy(800, "ж".repeat(4000)), { basedOn: 1 }));
    assert.deepEqual([answer.status, answer.body.code], [413, "TOO_LARGE"]);
    assert.deepEqual(textsOf(await read()), { "card-0000": "one" });
    assert.ok(MAX_NOTES_BYTES + 2 * MAX_BOARD_BYTES + 100_000 < 10 * 1024 * 1024);
  });

  it("splits at a document's share", () => {
    const parts = notesToParts(new Map(heavy(300, "ж".repeat(4000)).map((item) => [item.uid, item.note])));
    assert.ok(parts.length > 1);
    for (const part of parts) assert.ok(Buffer.byteLength(part) <= MAX_NOTES_PART_BYTES);
    assert.equal(notesFromParts(parts).size, 300);
  });
});

describe("who sees a text", () => {
  const card = { title: "Dune", imageUrl: "https://image.tmdb.org/t/p/w500/a.jpg", tierIndex: 0, note: note(SECRET), catalogueId: "tmdb:movie:603" };
  const draftBody = { title: "Films", category: "film_tv", tiers: [{ label: "S", caption: null, colorLight: "#112233", colorDark: "#445566" }], items: [card], note: SECRET };
  const clean = (value: unknown, where: string) => {
    const said = JSON.stringify(value);
    assert.equal(said.includes("плакала"), false, where);
    assert.equal(said.includes('"note"'), false, where);
    assert.equal(said.includes("catalogueId"), false, where);
  };

  it("nobody through a publication or an Update, even sent there by mistake", () => {
    const decision = decidePublish({ body: draftBody, isAnonymous: false, listsAlreadyPublished: 0, uploaderUid: "u1" });
    assert.ok(decision.ok);
    clean(decision.draft, "the draft");
    clean(settle(decision.draft, new Map()), "the list");
    clean(decidePublication({ takenFrom: null, source: null, callerUid: "u1", ...decision.draft }), "the publication");
  });

  it("nobody through a ranking's added cards or a /r/ link, which read their cards as a publication does", () => {
    const added = addedCardsBody([card]);
    assert.ok(added.ok);
    const decision = decidePublish({ body: added.body, isAnonymous: false, listsAlreadyPublished: 0, uploaderUid: "u1" });
    assert.ok(decision.ok);
    clean(decision.draft, "the added cards");
  });

  it("nobody through a begun list", () => {
    const read = readStartedBody({ title: "Films", listVersion: 1, itemCount: 1, tierCount: 1, rows: [[0]], poolOrder: [], changedAt: T0, note: SECRET, items: [card] }, T0);
    assert.ok(read.ok);
    clean(read, "the begun list");
  });

  it("nobody through the statistics: the first one is counted, and nothing of it", () => {
    const batch = readBatch({ version: "1", locale: "ru", steps: ["first_note"], features: { [SECRET]: 1 }, note: SECRET })!;
    assert.deepEqual(batch.steps, ["first_note"]);
    clean(batch, "the batch");
    const tally = tallyOfBatch(batch, "2027-01-02", { firstToday: false, newSteps: ["first_note"], firstCrashToday: false });
    assert.ok(tally.events.includes("step.first_note"));
    clean(tally, "the tally");
  });

  it("nobody through the logs, a failure included", async () => {
    await put(body([{ uid: "a", note: note(SECRET) }]));
    await put(body([{ uid: "a", note: { text: SECRET } }], { basedOn: 1 }));
    const path = noteDocs()[0];
    // A damaged document: what JSON.parse says of it quotes it.
    for (const damaged of [{ notes: `[["a","${SECRET}"` }, { notes: `[["a","${SECRET}"]]` }, { version: 99 }, { board: "other" }]) {
      const whole = fakes.db.get(path)!;
      fakes.db.seed(path, { ...whole, ...damaged });
      const before = JSON.stringify(fakes.db.get(BOARD));
      // A text that cannot be read is an error, never a board without it.
      await assert.rejects(put(body([{ uid: "a" }], { basedOn: 1 })), (error: Error) => {
        console.error("Board request failed", error);
        return error.message === "The board's card texts are unavailable";
      });
      assert.equal(JSON.stringify(fakes.db.get(BOARD)), before);
      fakes.db.seed(path, whole);
    }
    assert.ok(logged.length > 0);
    assert.equal(logged.join("\n").includes("плакала"), false);
  });

  it("nobody after the account is erased", async () => {
    await put(body([{ uid: "a", note: note(SECRET) }]));
    fakes.db.seed("accounts/u2/notes/b9~0", { board: "b9", version: 1, notes: "[]" });
    await eraseAccount("u1");
    assert.deepEqual(noteDocs(), []);
    assert.ok(fakes.db.get("accounts/u2/notes/b9~0"));
    assert.equal(JSON.stringify([...fakes.db.docs.values()]).includes("плакала"), false);
    // A phone that still holds a token writes nothing back.
    assert.equal((await put(body([{ uid: "a", note: note(SECRET) }]))).body.code, "ACCOUNT_ERASED");
    assert.deepEqual(noteDocs(), []);
  });
});

describe("what the card is in a catalogue", () => {
  const ids = async () => Object.fromEntries((await read()).items.map((item) => [item.uid, item.catalogueId ?? null]));

  it("is kept as sent, through a client that does not know it while the card is called the same", async () => {
    await put(body([{ uid: "a", catalogueId: "tmdb:movie:603" }, { uid: "b", catalogueId: "openlibrary:OL45883W" }, { uid: "c", catalogueId: "igdb:1942" }]));
    assert.deepEqual(await ids(), { a: "tmdb:movie:603", b: "openlibrary:OL45883W", c: "igdb:1942" });
    await put(body([{ uid: "a" }, { uid: "b", title: "Another book" }, { uid: "c", catalogueId: null }], { basedOn: 1, fingerprint: "theirs" }));
    assert.deepEqual(await ids(), { a: "tmdb:movie:603", b: null, c: null });
    // Outside the fingerprint: the writer's own stands.
    assert.equal((await read()).fingerprint, "theirs");
  });

  it("never keeps a board from being saved", async () => {
    for (const wrong of [5, "", "tmdb", "https://x.test/1", `tmdb:${"1".repeat(200)}`, {}]) {
      fakes.db.docs.clear();
      assert.equal((await put(body([{ uid: "a", catalogueId: wrong }]))).status, 200);
      assert.deepEqual(await ids(), { a: null });
    }
  });
});

describe("the folded corner, as the account keeps it", () => {
  const call = (method: string, segments: string[], sent?: unknown, who = me) => answered((response) => settingsRoute({ method, body: sent }, response, who, segments));

  it("is not chosen, then the later choice, beside the colour", async () => {
    const now = Date.now();
    assert.equal((await call("GET", ["settings"])).body.noteCorner, null);
    await call("PUT", ["settings", "colour"], { name: "sky", hue: null, changedAt: now });
    const off = await call("PUT", ["settings", "note-corner"], { shown: false, changedAt: now - 10 });
    assert.deepEqual([off.status, off.body.shown, off.body.landed], [200, false, true]);
    const earlier = await call("PUT", ["settings", "note-corner"], { shown: true, changedAt: now - 20 });
    assert.deepEqual(earlier.body, { ...off.body, landed: false });
    const all = (await call("GET", ["settings"])).body;
    assert.deepEqual(all.noteCorner, { shown: false, changedAt: now - 10, updatedAt: off.body.updatedAt });
    assert.equal((all.colour as { name: string }).name, "sky");
  });

  it("is refused to a guest, for another shape and by another verb", async () => {
    const guest = { ...me, isAnonymous: true } as Identity;
    assert.equal((await call("PUT", ["settings", "note-corner"], { shown: true, changedAt: 1 }, guest)).body.code, "NOT_SIGNED_IN");
    assert.equal((await call("PUT", ["settings", "note-corner"], { shown: 1, changedAt: 1 })).body.detail, "shown");
    assert.equal((await call("PUT", ["settings", "note-corner"], { shown: true })).body.detail, "changedAt");
    assert.equal((await call("GET", ["settings", "note-corner"])).status, 405);
  });
});

describe("a write's texts, decided", () => {
  it("say whether any was kept unsaid", () => {
    const stored = new Map([["a", note("one")]]);
    const kept = settleNotes([{ uid: "a" }, { uid: "b" }], stored, T0);
    assert.ok(kept.ok && kept.retained && kept.notes.size === 1);
    const said = settleNotes([{ uid: "a", note: null }, { uid: "b" }], stored, T0);
    assert.ok(said.ok && !said.retained && said.notes.size === 0);
  });
});
