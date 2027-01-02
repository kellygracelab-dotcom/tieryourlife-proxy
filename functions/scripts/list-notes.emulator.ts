/** The card texts an author shows on a published list, over real HTTP and Firestore (02.01.2027). Only the demo emulators are accepted. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, type CollectionReference, type DocumentReference } from "firebase-admin/firestore";
import { assertEmulatorsOnly, call, identity, ownerToken, passwordAccount, PROJECT, type Answer } from "./seed-e2e";

const mark = Math.random().toString(36).slice(2);
const TIERS = [{ label: "S", caption: null, colorLight: "#FF7777", colorDark: "#773333" }];
type Notes = { version: number; show: boolean; hidden: string[]; notes: { at: number; card?: string; text: string }[]; waiting: { at: number; card: string; text: string }[] | null };

describe("the card texts a published list shows, under the demo emulators", () => {
  const db = getFirestore(initializeApp({ projectId: PROJECT }, "list-notes"));
  const approval = db.doc("config/feedApproval");
  let guest = "", owner = "", author = "", authorUid = "", reader = "";

  const person = async (name: string) => passwordAccount((await identity("signUp", {})).idToken, `${name}-${Date.now()}-${Math.random().toString(36).slice(2)}@e2e.test`);
  const card = (title: string) => ({ title, tierIndex: 0 });
  const list = (title: string, titles: string[], more: Record<string, unknown> = {}) => ({ title: `${title} ${mark}`, category: "film_tv", tiers: TIERS, items: titles.map(card), ...more });
  const one = (at: number, uid: string, text: string) => ({ at, card: uid, text });
  async function publish(body: Record<string, unknown>): Promise<{ id: string; body: Record<string, unknown> }> {
    const answer = await call(author, "POST", "/lists", body);
    assert.equal(answer.status, 201, JSON.stringify(answer.body));
    return { id: String(answer.body.id), body: answer.body };
  }
  const read = async (token: string, id: string) => (await call(token, "GET", `/lists/${id}`)).body;
  async function update(id: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const answer = await call(author, "POST", `/lists/${id}`, { ...body, baseRevision: (await read(author, id)).revision });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    return answer.body;
  }
  const notesOf = async (token: string, id: string) => (await call(token, "GET", `/lists/${id}/notes`)).body as unknown as Notes;
  const choose = (id: string, body: unknown, token = author) => call(token, "PUT", `/lists/${id}/notes`, body);
  const seen = async (id: string) => (await notesOf(guest, id)).notes.map(({ at, text }) => [at, text]);

  /** Every document that holds [text], by path, wherever it is. */
  async function holding(text: string): Promise<string[]> {
    const found: string[] = [];
    const walk = async (at: CollectionReference | undefined): Promise<void> => {
      const refs: DocumentReference[] = at ? await at.listDocuments() : [];
      const collections = at ? (await Promise.all(refs.map((ref) => ref.listCollections()))).flat() : await db.listCollections();
      for (const doc of refs.length > 0 ? await db.getAll(...refs) : []) if (JSON.stringify(doc.data() ?? null).includes(text)) found.push(doc.ref.path);
      for (const collection of collections) await walk(collection);
    };
    await walk(undefined);
    return found.sort();
  }

  before(async () => {
    assertEmulatorsOnly();
    guest = (await identity("signUp", {})).idToken;
    owner = await ownerToken();
    const account = await person("shows");
    [author, authorUid] = [account.idToken, account.localId];
    reader = (await person("reads")).idToken;
  });
  after(async () => {
    await approval.delete();
  });

  it("go to whoever opens the list, and to no other path, document or answer", async () => {
    const secret = `seen in one place only ${mark}`;
    const draft = list("Shown texts", ["Dune", "Alien"]);
    const { id, body } = await publish({ ...draft, notes: { show: true, cards: [one(0, "a", secret)] } });
    assert.deepEqual(body.notes, { version: 1, show: true, cards: [0], hidden: [] });
    const opened = await call(guest, "GET", `/lists/${id}`);
    assert.deepEqual(opened.body.notes, { version: 1, cards: [0] });
    assert.equal(opened.body.ownNotes, undefined, "the choice itself is its author's");
    assert.deepEqual((await read(author, id)).ownNotes, { version: 1, show: true });
    assert.deepEqual(await notesOf(guest, id), { version: 1, notes: [{ at: 0, text: secret }] });
    assert.deepEqual(await notesOf(owner, id), { version: 1, notes: [{ at: 0, text: secret }] });
    assert.deepEqual(await notesOf(author, id), { version: 1, show: true, hidden: [], notes: [one(0, "a", secret)], waiting: null });
    assert.deepEqual(await holding(secret), [`listNotes/${id}~s0`]);

    // Every other way a list travels: its text is in none of the answers, and none of them stored it.
    const version = Number(opened.body.updatedAt);
    const rows = { tierLabels: ["S"], rows: [[0, 1]], version };
    const paths: Record<string, Answer> = {
      "the list, its page and link preview": opened,
      "the author's own reading": await call(author, "GET", `/lists/${id}`),
      "the feed": await call(guest, "GET", "/lists"),
      "Popular": await call(guest, "GET", "/lists?sort=popular"),
      "fresh": await call(guest, "GET", "/lists?fresh=1"),
      "the author's page": await call(guest, "GET", `/lists?author=${authorUid}`),
      "search by title": await call(guest, "GET", `/lists?q=${encodeURIComponent(`Shown texts ${mark}`)}`),
      "search by the text": await call(guest, "GET", `/lists?q=${encodeURIComponent(secret.slice(0, 20))}`),
      "my lists": await call(author, "GET", "/lists/mine"),
      "a person's ranking": await call(reader, "PUT", `/lists/${id}/rankings/mine`, rows),
      "the list's rankings": await call(guest, "GET", `/lists/${id}/rankings`),
      "cards for an /r/ link": await call(reader, "PUT", `/lists/${id}/shared-cards/mine`, { addedCards: [{ key: "m", title: "Mine" }] }),
      "a saved copy": await call(reader, "POST", `/lists/${id}/taken`, {}),
      "the category asked of the machine": await call(author, "POST", "/lists/classify", { title: draft.title, items: draft.items, notes: { cards: [one(0, "a", secret)] } }),
      "a report": await call(reader, "POST", `/lists/${id}/report`, { reason: "spam" }),
      "the reports": await call(owner, "GET", "/lists/reports"),
      "the approvals": await call(owner, "GET", "/lists/admin/approvals"),
      "the statistics": await call(owner, "GET", "/lists/admin/stats"),
      "a list's figures": await call(owner, "GET", `/lists/admin/list-stats/${id}`),
      "a refusal": await call(author, "POST", `/lists/${id}`, { ...draft, baseRevision: 1, notes: { cards: [one(0, "a", secret), one(0, "b", secret)] } }),
      "a stale Update": await call(author, "POST", `/lists/${id}`, { ...draft, title: "Stale", baseRevision: 99, notes: { cards: [one(0, "a", secret)] } }),
    };
    for (const [path, answer] of Object.entries(paths)) assert.equal(JSON.stringify(answer.body).includes(secret), false, path);
    assert.equal(paths["a refusal"]!.status, 400);
    assert.match(String(paths["a refusal"]!.body.detail), /^notes/);
    for (const path of ["a person's ranking", "a saved copy", "a report"]) assert.ok(paths[path]!.status < 300, `${path}: ${JSON.stringify(paths[path]!.body)}`);
    const row = (paths["the reports"]!.body.reports as { listId: string; noteCards: number }[] | undefined)?.find((found) => found.listId === id);
    assert.equal(row?.noteCards, 1, "staff see how many cards have one");
    assert.deepEqual(await holding(secret), [`listNotes/${id}~s0`]);
  });

  it("show nothing by themselves: no switch, no naming, or a text among the cards", async () => {
    const secret = `never named ${mark}`;
    const quiet = list("Quiet texts", ["Dune"]);
    const { id, body } = await publish({ ...quiet, notes: { cards: [one(0, "a", secret)] } });
    assert.equal(body.notes, undefined);
    assert.equal((await read(author, id)).ownNotes, undefined, "no choice made yet");
    await update(id, { ...quiet, title: `Quiet again ${mark}`, items: [{ ...card("Dune"), note: { text: secret } }], notes: { show: true, cards: [one(0, "a", secret)] } });
    assert.deepEqual(await holding(secret), []);
    const no = await choose(id, { show: false });
    assert.deepEqual([no.status, no.body], [200, { version: 1, show: false, hidden: [] }]);
    assert.deepEqual((await read(author, id)).ownNotes, { version: 1, show: false }, "a no is remembered, so nobody asks again");
    assert.equal((await read(guest, id)).ownNotes, undefined);
    assert.deepEqual((await publish({ ...list("Said no", ["Dune"]), notes: { show: false, cards: [] } })).body.notes, { version: 1, show: false, cards: [], hidden: [] }, "a no in the first window is a choice too");
    const unsaid = await publish(list("Only hidden", ["Dune"]));
    assert.deepEqual((await choose(unsaid.id, { hide: ["a"] })).body, { version: 1, show: null, hidden: ["a"] }, "hiding a card is not a no");
  });

  it("survive an old client's Update with the cards that stay, which adds none and resets nothing", async () => {
    const { id } = await publish({ ...list("Old client", ["Dune", "Alien", "Heat"]), notes: { show: true, cards: [one(0, "a", "on Dune"), one(1, "b", "on Alien"), one(2, "c", "on Heat")] } });
    assert.equal((await choose(id, { hide: ["c"] })).status, 200);
    const answer = await update(id, list("Old client", ["Heat", "New", "Dune"]));
    assert.deepEqual(answer.notes, { version: 3, show: true, cards: [2], hidden: ["c"] });
    assert.deepEqual(await seen(id), [[2, "on Dune"]]);
    const own = await notesOf(author, id);
    assert.deepEqual([own.show, own.hidden], [true, ["c"]]);
    assert.equal((await update(id, list("Old client", ["Heat", "New", "Dune"]))).outcome, "unchanged");
  });

  it("are an Update by themselves, and the same ones again are not", async () => {
    const body = list("Only texts", ["Dune", "Alien"]);
    const { id } = await publish({ ...body, notes: { show: true, cards: [one(0, "a", "first")] } });
    const corrected = await update(id, { ...body, notes: { cards: [one(0, "a", "second"), one(1, "b", "another")] } });
    assert.equal(corrected.outcome, "updated");
    assert.equal(corrected.revision, 2);
    assert.deepEqual(await seen(id), [[0, "second"], [1, "another"]]);
    const again = await update(id, { ...body, notes: { cards: [one(0, "a", "second"), one(1, "b", "another")] } });
    assert.deepEqual([again.outcome, again.revision, (again.notes as { cards: number[] }).cards], ["unchanged", 2, [0, 1]]);
    await update(id, { ...body, notes: { cards: [one(1, "b", "another")], hide: ["a"] } });
    assert.deepEqual(await seen(id), [[1, "another"]]);
    assert.deepEqual((await notesOf(author, id)).hidden, ["a"]);
  });

  it("are closed at once, the list itself untouched; of two devices the one that closes wins", async () => {
    const body = list("Two devices", ["Dune", "Alien"]);
    const { id } = await publish({ ...body, notes: { show: true, cards: [one(0, "a", "on Dune"), one(1, "b", "on Alien")] } });
    const before = await read(guest, id);
    assert.deepEqual((await choose(id, { hide: ["a"] })).body, { version: 2, show: true, hidden: ["a"] });
    assert.deepEqual(await seen(id), [[1, "on Alien"]]);
    const stale = await choose(id, { unhide: ["a"], version: 1 });
    assert.deepEqual([stale.status, stale.body.code, stale.body.version, stale.body.hidden], [409, "NOTES_CHANGED", 2, ["a"]]);
    await update(id, { ...body, notes: { cards: [one(0, "a", "on Dune"), one(1, "b", "on Alien")] } });
    assert.deepEqual(await seen(id), [[1, "on Alien"]], "an Update by a device that did not know");
    assert.deepEqual((await choose(id, { show: false })).body, { version: 3, show: false, hidden: ["a"] });
    assert.deepEqual(await seen(id), []);
    const now = await read(guest, id);
    assert.deepEqual([now.revision, now.updatedAt, now.notes], [before.revision, before.updatedAt, undefined]);
    await update(id, { ...body, notes: { show: true, cards: [one(1, "b", "on Alien")] } });
    assert.deepEqual(await seen(id), [], "show in an Update opens nothing");
    assert.equal((await choose(id, { show: true, unhide: ["a"], version: 3 })).status, 200);
    assert.deepEqual(await seen(id), [], "open again, and still nothing until an Update names them");
    await update(id, { ...body, notes: { cards: [one(0, "a", "on Dune")] } });
    assert.deepEqual(await seen(id), [[0, "on Dune"]]);
  });

  it("are their author's to choose", async () => {
    const { id } = await publish({ ...list("Not yours", ["Dune"]), notes: { show: true, cards: [one(0, "a", "mine")] } });
    for (const [token, status, code] of [[guest, 403, "NOT_SIGNED_IN"], [reader, 403, "NOT_YOURS"], [owner, 403, "NOT_YOURS"]] as const) {
      const refused = await choose(id, { show: false }, token);
      assert.deepEqual([refused.status, refused.body.code], [status, code]);
    }
    assert.equal((await choose(id, { show: true })).status, 400);
    assert.equal((await choose("AbCdEfGhIjKlMnOpQrSt", { show: false })).status, 404);
    assert.equal((await call(guest, "GET", "/lists/AbCdEfGhIjKlMnOpQrSt/notes")).status, 404);
    assert.deepEqual(await seen(id), [[0, "mine"]]);
  });

  it("wait with a doubtful Update, are read by staff, and a text closed meanwhile never comes out", async () => {
    await approval.set({ on: true });
    try {
      const body = list("Held texts", ["Dune", "Alien", "Heat"]);
      const doubtful = `doubtful ${mark} e2e-worth-a-look`;
      const { id } = await publish({ ...body, notes: { show: true, cards: [one(0, "a", "calm one")] } });
      assert.equal((await call(owner, "POST", `/lists/${id}/approve`, {})).status, 204);
      const held = await update(id, { ...body, notes: { cards: [one(0, "a", "calm two"), one(1, "b", doubtful), one(2, "c", "to be hidden")] } });
      assert.equal(held.updateUnderReview, true);
      assert.deepEqual((held.notes as { cards: number[] }).cards, [0, 1, 2]);
      assert.deepEqual(await seen(id), [[0, "calm one"]], "people read the approved texts");
      assert.deepEqual((await read(guest, id)).notes, { version: 2, cards: [0] });
      assert.deepEqual(((await read(author, id)).notes as { cards: number[] }).cards, [0, 1, 2]);
      assert.equal((await notesOf(author, id)).waiting?.length, 3);
      assert.equal((await notesOf(owner, id) as Partial<Notes>).waiting, undefined);
      const queue = (await call(owner, "GET", "/lists/admin/updates")).body;
      assert.equal(JSON.stringify(queue).includes(doubtful), false);
      assert.deepEqual((queue.updates as { id: string; why: { texts: unknown; words: unknown } }[]).find((row) => row.id === id)?.why, { texts: { sexual: 0.7, unchecked: false }, words: null, pictures: [] });
      const both = (await call(owner, "GET", `/lists/admin/updates/${id}`)).body.notes as { before: unknown[]; after: { at: number; was: string | null }[] };
      assert.deepEqual(both.before, [{ at: 0, text: "calm one" }]);
      assert.deepEqual(both.after.map(({ at, was }) => [at, was]), [[0, "calm one"], [1, null], [2, null]]);
      assert.deepEqual(await holding(doubtful), [`listNotes/${id}~w0`]);

      assert.equal((await choose(id, { hide: ["c"] })).status, 200);
      assert.deepEqual(((await read(author, id)).notes as { cards: number[] }).cards, [0, 1]);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/approve`, {})).status, 204);
      assert.deepEqual(await seen(id), [[0, "calm two"], [1, doubtful]]);
      assert.deepEqual(await holding("to be hidden"), []);
      assert.equal((await notesOf(author, id)).waiting, null);

      const second = await update(id, { ...body, notes: { cards: [one(0, "a", `again ${doubtful}`)] } });
      assert.equal(second.updateUnderReview, true);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/refuse`, { reason: "Not this" })).status, 204);
      assert.deepEqual(await holding(`again ${doubtful}`), []);
      assert.deepEqual(await seen(id), [[0, "calm two"], [1, doubtful]]);

      // An old client replaces the one that waits: what waited is dropped, what people see stays.
      assert.equal((await update(id, { ...body, notes: { cards: [one(0, "a", `third ${doubtful}`)] } })).updateUnderReview, true);
      await update(id, list("Held texts, calmly", ["Alien", "Dune"]));
      assert.deepEqual(await holding(`third ${doubtful}`), []);
      assert.deepEqual(await seen(id), [[0, doubtful], [1, "calm two"]]);

      // Switched off while one waits: gone from both.
      assert.equal((await update(id, { ...body, notes: { cards: [one(0, "a", `fourth ${doubtful}`)] } })).updateUnderReview, true);
      assert.equal((await choose(id, { show: false })).status, 200);
      assert.deepEqual(await holding(doubtful), []);
      assert.equal((await call(owner, "POST", `/lists/admin/updates/${id}/approve`, {})).status, 204);
      assert.deepEqual(await seen(id), []);
    } finally {
      await approval.delete();
    }
  });

  it("of a new list put it before staff, and are not read by others while it is hidden", async () => {
    const { id } = await publish({ ...list("Queue texts", ["Dune"]), notes: { show: true, cards: [one(0, "a", "e2e-worth-a-look and more")] } });
    const rows = (await call(owner, "GET", "/lists/reports")).body.reports as { listId: string; noteCards: number; notes: string[] }[];
    const row = rows.find((found) => found.listId === id);
    assert.deepEqual([row?.noteCards, row?.notes], [1, ["Card texts"]]);
    await db.doc(`publishedLists/${id}`).update({ underReview: true });
    assert.equal((await call(guest, "GET", `/lists/${id}/notes`)).status, 404);
    assert.equal((await call(reader, "GET", `/lists/${id}/notes`)).status, 404);
    assert.equal((await notesOf(owner, id)).notes.length, 1);
    assert.equal((await notesOf(author, id)).notes.length, 1);
    assert.equal((await call(owner, "POST", `/lists/${id}/takedown`, {})).status, 204);
    assert.deepEqual(await holding("e2e-worth-a-look and more"), []);
  });

  it("go with the card, the list and the account; published again, the list shows none", async () => {
    const text = `soon gone ${mark}`;
    const body = list("Goes away", ["Dune", "Alien"]);
    const first = await publish({ ...body, notes: { show: true, cards: [one(0, "a", text), one(1, "b", `kept ${text}`)] } });
    await update(first.id, { ...list("Goes away", ["Alien"]), notes: { cards: [one(0, "b", "kept")] } });
    assert.deepEqual(await holding(text), []);
    assert.equal((await call(author, "DELETE", `/lists/${first.id}`)).status, 204);
    assert.equal((await db.collection("listNotes").where("listId", "==", first.id).get()).size, 0);
    const second = await publish(body);
    assert.equal((await read(author, second.id)).ownNotes, undefined);
    await publish({ ...body, title: `The last ${mark}`, notes: { show: true, cards: [one(0, "a", text)] } });
    assert.equal((await call(author, "DELETE", "/boards/account")).status, 204);
    assert.deepEqual(await holding(text), []);
    assert.equal((await db.collection("listNotes").where("authorUid", "==", authorUid).get()).size, 0);
  });
});
