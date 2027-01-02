import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import type { Transaction } from "firebase-admin/firestore";
import { MAX_NOTE_LENGTH, MAX_NOTES_PART_BYTES } from "../src/cardNotes";
import {
  chargeTexts,
  checkTexts,
  chosen,
  LIST_NOTES,
  listNotesNow,
  markTextsJudged,
  MAX_HIDDEN,
  nextListNotes,
  NO_LIST_NOTES,
  notesInAnswer,
  notesOnList,
  questionsOf,
  readChoice,
  readListNotes,
  readSentNotes,
  removeListNotes,
  sameCards,
  sameListNotes,
  settleListNotes,
  textsForStaff,
  textsToAsk,
  UNITS_PER_DAY,
  UNITS_PER_MONTH,
  unitsOf,
  writeListNotes,
  type ListNotes,
  type SentNotes,
  type ShownText,
} from "../src/listNotes";
import { asAuthorSees, authorMarks, holdsUpdate, readPendingUpdate, whyOf, type PendingUpdate } from "../src/updateReview";
import { install, type Fakes } from "./fakeFirebase";

/** The texts an author shows on a published list's cards (02.01.2027, `card-text-public-2027-01-02/CONTRACT.md`). */

const text = (at: number, card: string, words = `words of ${card}`): ShownText => ({ at, card, text: words });
const sent = (cards: ShownText[], over: Partial<SentNotes> = {}): SentNotes => ({ cards, hide: [], ...over });
const notes = (over: Partial<ListNotes> = {}): ListNotes => ({ version: 3, show: true, hidden: [], shown: [], waiting: null, ...over });
const card = (title: string, imageUrl: string | null = null) => ({ title, imageUrl });
const settle = (before: ListNotes, one: SentNotes | null, previousItems: unknown[] = [], nextItems: unknown[] = []) =>
  settleListNotes({ before, sent: one, isNew: false, previousItems, nextItems });

describe("what a publication says of its cards' texts", () => {
  it("is nothing from a client from before them, and is read strictly otherwise", () => {
    assert.deepEqual(readSentNotes(undefined, 2), { ok: true, value: null });
    assert.deepEqual(readSentNotes(null, 2), { ok: true, value: null });
    assert.deepEqual(readSentNotes({ show: true, cards: [{ at: 1, card: " b ", text: " as\n it is " }, { at: 0, card: "a", text: " \n" }], hide: ["c", "c"] }, 2), {
      ok: true,
      value: { show: true, cards: [{ at: 1, card: "b", text: " as\n it is " }], hide: ["c"] },
    });
    for (const bad of [
      "text", [], {}, { cards: {} }, { cards: [null] }, { cards: [], show: "yes" }, { cards: [], hide: "a" }, { cards: [], hide: [1] },
      { cards: [text(2, "a")] }, { cards: [text(-1, "a")] }, { cards: [{ ...text(0, "a"), at: 0.5 }] },
      { cards: [text(0, "a"), text(0, "b")] }, { cards: [text(0, "a"), text(1, "a")] },
      { cards: [{ at: 0, card: "", text: "x" }] }, { cards: [{ at: 0, card: "a" }] }, { cards: [text(0, "a", "x".repeat(MAX_NOTE_LENGTH + 1))] },
    ]) {
      const read = readSentNotes(bad, 2);
      assert.equal(read.ok, false, JSON.stringify(bad).slice(0, 60));
      if (!read.ok) {
        assert.equal(read.reason, "invalid");
        assert.match(read.detail, /^notes/);
      }
    }
    const heavy = readSentNotes({ cards: Array.from({ length: 300 }, (_, at) => text(at, `c${at}`, "ж".repeat(4000))) }, 300);
    assert.equal(!heavy.ok && heavy.reason, "too_large");
    assert.equal(readSentNotes({ cards: Array.from({ length: 200 }, (_, at) => text(at, `c${at}`, "ж".repeat(4000))) }, 200).ok, true);
  });

  it("shows nothing of a new list unless it says so", () => {
    const publish = (one: SentNotes | null) => settleListNotes({ before: NO_LIST_NOTES, sent: one, isNew: true, previousItems: [], nextItems: [] });
    assert.deepEqual(publish(null), { show: null, hidden: [], texts: [] });
    assert.deepEqual(publish(sent([text(0, "a")])).texts, []);
    assert.deepEqual(publish(sent([text(0, "a")], { show: false })), { show: false, hidden: [], texts: [] }, "a no given, and remembered");
    assert.deepEqual(publish(sent([text(0, "a"), text(1, "b")], { show: true, hide: ["b"] })), { show: true, hidden: ["b"], texts: [text(0, "a")] });
  });

  it("never opens what the server has closed: show in an Update is not read, a hidden card stays hidden", () => {
    assert.deepEqual(settle(notes({ show: false }), sent([text(0, "a")], { show: true })), { show: false, hidden: [], texts: [] });
    assert.deepEqual(settle(notes({ hidden: ["a"] }), sent([text(0, "a"), text(1, "b")])).texts, [text(1, "b")]);
    assert.deepEqual(settle(notes({ hidden: ["a"] }), sent([text(1, "b")], { hide: ["b", "c"] })), { show: true, hidden: ["a", "b", "c"], texts: [] });
  });

  it("is the whole set: a card left out of it shows no text any more", () => {
    assert.deepEqual(settle(notes({ shown: [text(0, "a"), text(1, "b")] }), sent([text(0, "a")])).texts, [text(0, "a")]);
  });
});

describe("an Update of a client from before shown texts", () => {
  const before = notes({ shown: [text(0, "a"), text(2, "c")], waiting: [text(0, "a", "not seen by anybody yet"), text(1, "b")] });
  const items = [card("Dune"), card("Alien"), card("Heat")];

  it("keeps what people see with the cards that stay, wherever they went, and adds nothing that waited", () => {
    const moved = [card("Heat"), card("New"), card("Dune")];
    assert.deepEqual(settle(before, null, items, moved), { show: true, hidden: [], texts: [text(0, "c"), text(2, "a")] });
    assert.deepEqual(settle(before, null, items, [card("Alien")]).texts, []);
  });

  it("tells a card by title and picture, then by either alone, and never guesses between two", () => {
    const at = (previous: unknown[], next: unknown[]) => [...sameCards(previous, next)].sort(([a], [b]) => a - b);
    const [one, two] = ["https://a.example/1.jpg", "https://a.example/2.jpg"];
    assert.deepEqual(at([card("Dune", one), card("Dune", two)], [card("Dune", two), card("Dune", one)]), [[0, 1], [1, 0]]);
    assert.deepEqual(at([card("Dune", one)], [card("Dune", two)]), [[0, 0]], "another picture");
    assert.deepEqual(at([card("Dune", one)], [card("Dune (2021)", one)]), [[0, 0]], "another name");
    assert.deepEqual(at([card("", one), card("", two)], [card("", two)]), [[1, 0]], "photographs without names");
    assert.deepEqual(at([card("Dune", one)], [card("Dune", two), card("Dune", null)]), [], "two it could be");
    assert.deepEqual(at([card("Dune"), card("Dune")], [card("Dune"), card("Dune")]), [[0, 0], [1, 1]]);
    assert.deepEqual(at([card("Dune"), card("Alien"), card("Dune")], [card("Alien"), card("Dune")]), [[1, 0]], "one of two twins is gone");
    assert.deepEqual(at([card(""), card("Alien")], [card("Alien"), card("")]), [[1, 0]], "nothing to tell it by");
    assert.deepEqual(at([card("Dune", one)], [card("Alien", two)]), []);
  });

  it("knows a catalogue picture by its own copy", () => {
    const poster = "https://image.tmdb.org/t/p/w780/abc.jpg";
    const copy = `https://firebasestorage.googleapis.com/v0/b/b/o/${encodeURIComponent(`published/L/w-${"a".repeat(32)}`)}?alt=media`;
    assert.deepEqual([...sameCards([{ title: "Old", imageUrl: copy, attribution: { originalUrl: poster } }], [{ title: "New", imageUrl: poster }])], [[0, 0]]);
  });
});

describe("whether an Update changes the texts", () => {
  const before = notes({ shown: [text(0, "a")] });
  it("does not without the field, nor with the same; does with a new, corrected or missing one and with a card newly hidden", () => {
    assert.equal(sameListNotes(before, null, []), true);
    assert.equal(sameListNotes(before, sent([text(0, "a")]), [text(0, "a")]), true);
    assert.equal(sameListNotes(before, sent([]), [text(0, "a"), text(1, "b")]), false);
    assert.equal(sameListNotes(before, sent([]), [text(0, "a", "corrected")]), false);
    assert.equal(sameListNotes(before, sent([]), []), false);
    assert.equal(sameListNotes(before, sent([], { hide: ["b"] }), [text(0, "a")]), false);
    assert.equal(sameListNotes(notes({ hidden: ["b"], shown: [text(0, "a")] }), sent([], { hide: ["b"] }), [text(0, "a")]), true);
  });
  it("is asked against the Update that waits, when one does", () => {
    const waits = { ...before, waiting: [text(0, "a", "waiting")] };
    assert.equal(sameListNotes(waits, sent([]), [text(0, "a", "waiting")]), true);
    assert.equal(sameListNotes(waits, sent([]), [text(0, "a")]), false);
  });
});

describe("the author's choice by itself", () => {
  const less = (off: boolean, hide: string[] = []) => ({ kind: "less", off, hide }) as const;
  const more = (on: boolean, version: number, unhide: string[] = []) => ({ kind: "more", on, unhide, version }) as const;

  it("is either to show less or to show more, the second with a version", () => {
    assert.deepEqual(readChoice({ show: false }), { ok: true, value: less(true) });
    assert.deepEqual(readChoice({ hide: ["a"] }), { ok: true, value: less(false, ["a"]) });
    assert.deepEqual(readChoice({ show: true, version: 0 }), { ok: true, value: more(true, 0) });
    assert.deepEqual(readChoice({ unhide: ["a"], version: 4 }), { ok: true, value: more(false, 4, ["a"]) });
    for (const bad of [null, {}, [], "x", { show: 1 }, { show: true }, { unhide: ["a"] }, { show: true, version: "1" }, { show: true, version: -1 }, { show: true, hide: ["a"], version: 1 }, { show: false, unhide: ["a"], version: 1 }, { hide: [""] }]) {
      assert.equal(readChoice(bad).ok, false, JSON.stringify(bad));
    }
  });

  it("closes whatever the sender knew, and opens only over the version it saw", () => {
    const before = notes({ hidden: ["a"] });
    assert.deepEqual(chosen(before, less(true)), { show: false, hidden: ["a"] });
    assert.deepEqual(chosen(before, less(false, ["a", "b"])), { show: true, hidden: ["a", "b"] });
    assert.deepEqual(chosen(before, more(false, 3, ["a"])), { show: true, hidden: [] });
    assert.equal(chosen(before, more(false, 2, ["a"])), "changed");
    assert.equal(chosen(notes({ show: false }), more(true, 2)), "changed");
    assert.deepEqual(chosen(before, more(true, 1)), { show: true, hidden: ["a"] }, "open already: the same answer again");
    assert.deepEqual(chosen(NO_LIST_NOTES, more(true, 0)), { show: true, hidden: [] });
    assert.equal(chosen(before, less(false, Array.from({ length: MAX_HIDDEN }, (_, at) => `c${at}`))), "full");
  });

  it("takes what it closes from what people see and from the Update that waits", () => {
    const before = notes({ shown: [text(0, "a"), text(1, "b")], waiting: [text(0, "a", "new"), text(1, "b")] });
    const hidden = nextListNotes(before, { ...before, hidden: ["a"] });
    assert.deepEqual(hidden, { version: 4, show: true, hidden: ["a"], shown: [text(1, "b")], waiting: [text(1, "b")] });
    const off = nextListNotes(before, { ...before, show: false });
    assert.deepEqual([off.shown, off.waiting], [[], []]);
    assert.deepEqual(nextListNotes(off, { ...off, show: true }).shown, [], "shown again only by an Update");
    assert.equal(nextListNotes(before, { ...before }), before, "nothing moved, so the version did not");
  });

  it("remembers a no given before anything was shown; hiding a card alone is not one", () => {
    const after = (before: ListNotes, choice: Parameters<typeof chosen>[1]) => nextListNotes(before, { ...before, ...(chosen(before, choice) as Pick<ListNotes, "show" | "hidden">) });
    const no = after(NO_LIST_NOTES, less(true));
    assert.deepEqual(notesOnList(no), { version: 1, show: false, cards: [] });
    assert.equal(after(no, less(true)), no);
    const hid = after(NO_LIST_NOTES, less(false, ["a"]));
    assert.deepEqual([hid.version, hid.show, hid.hidden], [1, null, ["a"]]);
    assert.deepEqual(nextListNotes(hid, { ...hid, shown: [text(1, "b")] }).shown, [], "unsaid shows nothing");
    assert.equal(nextListNotes(NO_LIST_NOTES, { ...NO_LIST_NOTES }), NO_LIST_NOTES);
  });

  it("gives staff an Update's texts beside what people see on the same card now, wherever it moved", () => {
    const waits = notes({ hidden: ["h"], shown: [text(0, "a", "before"), text(1, "b")], waiting: [text(1, "a", "after"), text(0, "b"), text(2, "c")] });
    assert.deepEqual(textsForStaff(waits), [{ at: 1, text: "after", was: "before" }, { at: 0, text: "words of b", was: "words of b" }, { at: 2, text: "words of c", was: null }]);
    assert.deepEqual(notesInAnswer(waits), { notes: { version: 3, show: true, cards: [0, 1, 2], hidden: ["h"] } });
    assert.deepEqual(notesInAnswer(NO_LIST_NOTES), {});
  });
});

describe("where they are kept", () => {
  let fakes: Fakes;
  beforeEach(() => {
    fakes = install();
    mock.method(console, "warn", () => undefined);
  });
  afterEach(() => {
    fakes.restore();
    mock.restoreAll();
  });
  const write = (next: Omit<ListNotes, "version">) => fakes.db.runTransaction(async (raw) => {
    const transaction = raw as unknown as Transaction;
    const before = await readListNotes(transaction, "L");
    const after = nextListNotes(before, next);
    writeListNotes(transaction, "L", "me", before, after);
    return after;
  });
  const kept = () => [...fakes.db.docs.keys()].filter((path) => path.startsWith(LIST_NOTES)).sort();

  it("come back as written, in as many documents as they need, and a smaller set leaves none behind", async () => {
    const many = Array.from({ length: 200 }, (_, at) => text(at, `c${at}`, "ж".repeat(4000)));
    const first = await write({ show: true, hidden: ["x"], shown: many, waiting: [text(0, "c0", "\ud83d half")] });
    assert.deepEqual(await listNotesNow("L"), first);
    assert.deepEqual(kept(), ["listNotes/L", "listNotes/L~s0", "listNotes/L~s1", "listNotes/L~s2", "listNotes/L~w0"]);
    for (const path of kept()) assert.ok(Buffer.byteLength(JSON.stringify(fakes.db.get(path)), "utf8") < MAX_NOTES_PART_BYTES * 1.3, path);
    const second = await write({ show: true, hidden: [], shown: [text(5, "c5")], waiting: null });
    assert.equal(second.version, 2);
    assert.deepEqual(await listNotesNow("L"), second);
    assert.deepEqual(kept(), ["listNotes/L", "listNotes/L~s0"]);
    assert.deepEqual(notesOnList(second), { version: 2, show: true, cards: [5] });
    await write({ show: false, hidden: [], shown: second.shown, waiting: null });
    assert.deepEqual(kept(), ["listNotes/L"]);
  });

  it("are nothing for a list nobody chose anything for, and nothing is written for it", async () => {
    const same = await write({ show: null, hidden: [], shown: [], waiting: null });
    assert.equal(same, NO_LIST_NOTES);
    assert.deepEqual(kept(), []);
    assert.equal(notesOnList(same), undefined);
  });

  it("are never taken for none when they cannot be read, nor quoted in the error", async () => {
    await write({ show: true, hidden: [], shown: [text(0, "a", "SECRET")], waiting: null });
    fakes.db.seed("listNotes/L~s0", { listId: "L", texts: '[[0,"a","SECRET' });
    await assert.rejects(listNotesNow("L"), (error: Error) => !error.message.includes("SECRET"));
    await fakes.db.doc("listNotes/L~s0").delete();
    await assert.rejects(listNotesNow("L"));
  });

  it("are asked about again until the check's word on them is filed", async () => {
    const first = await write({ show: true, hidden: [], shown: [text(0, "a")], waiting: null, unjudged: true });
    assert.equal(first.unjudged, true);
    assert.deepEqual(await listNotesNow("L"), first);
    assert.deepEqual(textsToAsk(first, sent([]), [text(0, "a"), text(1, "b")]), ["words of a", "words of b"]);
    assert.deepEqual(textsToAsk(first, null, []), ["words of a"], "an old client's Update too");
    await markTextsJudged("L", first.version + 1);
    assert.equal((await listNotesNow("L")).unjudged, true, "the word on another version");
    await markTextsJudged("L", first.version);
    const judged = await listNotesNow("L");
    assert.equal(judged.unjudged, undefined);
    assert.deepEqual(textsToAsk(judged, sent([]), [text(0, "a"), text(1, "b")]), ["words of b"]);
    assert.deepEqual(textsToAsk(judged, null, []), []);
  });

  it("go with their list, and only with theirs", async () => {
    await write({ show: true, hidden: [], shown: [text(0, "a")], waiting: [text(0, "a", "b")] });
    fakes.db.seed("listNotes/M", { listId: "M" });
    await removeListNotes("L");
    await removeListNotes("L");
    assert.deepEqual(kept(), ["listNotes/M"]);
  });

  it("are counted for the day and the month, and past either nobody is asked", async () => {
    const now = Date.UTC(2027, 0, 2, 12);
    assert.equal(await chargeTexts("me", UNITS_PER_DAY - 1, now), true);
    assert.equal(await chargeTexts("me", 2, now), false);
    assert.equal(await chargeTexts("me", 1, now), true);
    assert.equal(fakes.db.get("projectSpend/2027-01")?.cardTexts, UNITS_PER_DAY);
    fakes.db.seed("projectSpend/2027-01", { cardTexts: UNITS_PER_MONTH - 1, vision: 7 });
    assert.equal(await chargeTexts("other", 2, now), false);
    assert.equal(await chargeTexts("third", 1, now), true);
    assert.deepEqual(fakes.db.get("projectSpend/2027-01"), { cardTexts: UNITS_PER_MONTH, vision: 7 });
  });
});

describe("the words' check of texts", () => {
  const calm = { sexual: 0.1, derogatory: 0.9, profanity: 0.9 };
  const tools = (ask: (text: string) => Promise<typeof calm | null>, charge = async () => true, waitMs = 1000) => ({ ask, charge, waitMs });
  beforeEach(() => void mock.method(console, "warn", () => undefined));
  afterEach(() => mock.restoreAll());

  it("costs 4000 units for a hundred cards of 4000 characters, and a short list's are asked together", () => {
    assert.equal(unitsOf(questionsOf(Array.from({ length: 100 }, () => "ж".repeat(4000)))), 4000);
    assert.deepEqual(questionsOf(["one", "two"]), ["one\ntwo"]);
    assert.equal(unitsOf(["😀".repeat(100)]), 1, "characters, not UTF-16 units");
    const long = questionsOf(["a".repeat(12_000), "tail"]);
    assert.deepEqual(long.map((one) => one.length), [5000, 5000, 2005]);
  });

  it("says nothing of calm words, whatever else they score, and asks nothing about too few", async () => {
    let asked = 0;
    const ask = async () => ((asked += 1), calm);
    assert.equal(await checkTexts("me", ["a perfectly ordinary thought"], tools(ask)), null);
    assert.equal(await checkTexts("me", [], tools(ask)), null);
    assert.equal(await checkTexts("me", ["too short"], tools(ask)), null);
    assert.equal(asked, 1);
  });

  it("gives the highest score among the questions, and says when one had no answer, no time or no room", async () => {
    const texts = ["x".repeat(5000), `bad ${"x".repeat(4000)}`];
    const score = async (one: string) => (one.startsWith("bad") ? { ...calm, sexual: 0.7 } : calm);
    assert.deepEqual(await checkTexts("me", texts, tools(score)), { sexual: 0.7, unchecked: false });
    assert.deepEqual(await checkTexts("me", texts, tools(async (one) => (one.startsWith("bad") ? null : calm))), { sexual: null, unchecked: true });
    assert.deepEqual(await checkTexts("me", texts, tools(score, async () => false)), { sexual: null, unchecked: true });
    assert.deepEqual(await checkTexts("me", texts, tools(() => new Promise(() => undefined), undefined, 5)), { sexual: null, unchecked: true });
    assert.deepEqual(await checkTexts("me", texts, tools(async () => Promise.reject(new Error("x")))), { sexual: null, unchecked: true });
  });

  it("holds an Update, for words or for want of a check, and tells staff which; names alone are judged as before", () => {
    const base = { on: true, staff: false, house: false, approved: {}, wording: calm, edgeNames: [] };
    assert.equal(holdsUpdate(base), false);
    assert.equal(holdsUpdate({ ...base, texts: null }), false);
    assert.equal(holdsUpdate({ ...base, texts: { sexual: 0.7, unchecked: false } }), true);
    assert.equal(holdsUpdate({ ...base, texts: { sexual: null, unchecked: true } }), true);
    assert.equal(holdsUpdate({ ...base, staff: true, texts: { sexual: 0.7, unchecked: false } }), false);
    assert.deepEqual(whyOf(calm, []), { texts: null, words: null, pictures: [] });
    assert.deepEqual(whyOf(calm, [], { sexual: 0.7, unchecked: false }).texts, { sexual: 0.7, unchecked: false });
  });
});

describe("the list its author sees while an Update waits", () => {
  const pending = { listId: "L", authorUid: "me", revision: 6, sentKey: "", approvedRevision: 5, list: { title: "New" }, cleared: [], why: { words: null, pictures: [] }, edgeNames: [], sawMovedByStaff: null } as PendingUpdate;
  it("marks the cards of the waiting version", () => {
    const list = { title: "Old", cardNotes: { version: 4, show: true, cards: [0, 1] } };
    assert.deepEqual(asAuthorSees(list, { ...pending, noteCards: [2] }).cardNotes, { version: 4, show: true, cards: [2] });
    assert.deepEqual(asAuthorSees(list, pending).cardNotes.cards, []);
    assert.equal("cardNotes" in asAuthorSees({ title: "Old" }, { ...pending, noteCards: [2] }), false);
    assert.deepEqual(readPendingUpdate({ ...pending, noteCards: [2] })?.noteCards, [2]);
  });
  it("tells them their choice, and nobody anything when there is none", () => {
    assert.deepEqual(authorMarks({ cardNotes: { version: 4, show: false } }), { ownNotes: { version: 4, show: false } });
    assert.deepEqual(authorMarks({}), {});
  });
});
