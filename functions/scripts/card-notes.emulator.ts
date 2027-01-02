/** A person's own text on a card over real HTTP and Firestore (02.01.2027). Only the demo emulators are accepted. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, type CollectionReference, type DocumentReference } from "firebase-admin/firestore";
import { assertEmulatorsOnly, call, identity, passwordAccount, PROJECT } from "./seed-e2e";

const SECRET = `only mine ${Math.random().toString(36).slice(2)}`;
const AT = 1_798_850_000_000;
const TIERS = [{ label: "S", caption: null, colorLight: "#FF7777", colorDark: "#773333" }];
const note = (text: string) => ({ text, createdAt: AT, updatedAt: AT });

describe("a text of one's own on a card, under the demo emulators", () => {
  const db = getFirestore(initializeApp({ projectId: PROJECT }, "card-notes"));
  let token = "", uid = "", guest = "";
  const id = `notes-board-${Date.now().toString(36)}`;
  const board = (items: Record<string, unknown>[], more: Record<string, unknown>) => ({
    title: "Own words", tiers: [{ uid: "s", position: 0, ...TIERS[0] }], play: null, ...more,
    items: items.map((item, at) => ({ tierUid: "s", position: at, title: `Card ${String(item.uid)}`, ...item })),
  });
  const load = async () => (await call(token, "GET", `/boards/${id}`)).body as { revision: number; fingerprint: string; items: { uid: string; note?: { text: string } }[] };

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
    return found;
  }

  before(async () => {
    assertEmulatorsOnly();
    guest = (await identity("signUp", {})).idToken;
    const start = await identity("signUp", {});
    const account = await passwordAccount(start.idToken, `notes-${Date.now()}-${Math.random().toString(36).slice(2)}@e2e.test`);
    token = account.idToken;
    uid = account.localId;
  });

  it("is kept apart from the board, survives an old client and its retry, and goes when said", async () => {
    assert.equal((await call(guest, "PUT", `/boards/${id}`, board([{ uid: "a", note: note(SECRET) }], {}))).status, 403);
    assert.equal((await call(token, "PUT", `/boards/${id}`, board([{ uid: "a", note: note(SECRET) }, { uid: "b", note: note("second") }], { fingerprint: "new" }))).status, 200);
    assert.deepEqual(await holding(SECRET), [`accounts/${uid}/notes/${id}~0`]);
    const old = board([{ uid: "a" }, { uid: "b" }], { title: "Renamed", basedOn: 1, fingerprint: "old" });
    assert.equal((await call(token, "PUT", `/boards/${id}`, old)).body.revision, 2);
    assert.deepEqual(await call(token, "PUT", `/boards/${id}`, old), { status: 200, body: { uid: id, revision: 2 } });
    const kept = await load();
    assert.deepEqual(kept.items.map((item) => item.note?.text), [SECRET, "second"]);
    assert.match(kept.fingerprint, /^state-v1:/);
    const stale = await call(token, "PUT", `/boards/${id}`, board([{ uid: "a", note: null }], { basedOn: 1, fingerprint: "stale" }));
    assert.equal(stale.status, 409);
    assert.equal(JSON.stringify(stale.body.board).includes(SECRET), true);
    assert.equal((await call(token, "PUT", `/boards/${id}`, board([{ uid: "a", note: note(SECRET) }, { uid: "b", note: null }], { basedOn: 2, fingerprint: "new-2" }))).body.revision, 3);
    assert.deepEqual((await load()).items.map((item) => item.note?.text), [SECRET, undefined]);
    const index = (await call(token, "GET", "/boards")).body as { boards: { uid: string; notes?: number }[] };
    assert.equal(index.boards.find((entry) => entry.uid === id)?.notes, 1);
    assert.equal(JSON.stringify(index).includes(SECRET), false);
  });

  it("keeps a board whose texts weigh many times the board's own limit", async () => {
    const many = Array.from({ length: 600 }, (_, at) => ({ uid: `c${at}`, note: note("ж".repeat(4000)) }));
    const heavy = `${id}-heavy`;
    const saved = await call(token, "PUT", `/boards/${heavy}`, board(many, { fingerprint: "heavy" }));
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const back = (await call(token, "GET", `/boards/${heavy}`)).body as { items: { note?: { text: string } }[] };
    assert.equal(back.items.filter((item) => item.note?.text.length === 4000).length, 600);
    assert.equal((await call(token, "DELETE", `/boards/${heavy}?removal=forever`)).status, 204);
    assert.deepEqual((await db.collection(`accounts/${uid}/notes`).get()).docs.map((doc) => doc.id), [`${id}~0`]);
  });

  it("reaches nobody through a publication, an Update, a ranking or a link, sent there by mistake", async () => {
    const items = [{ title: "Dune", tierIndex: 0, note: note(SECRET) }, { title: "Alien", tierIndex: null, note: note(SECRET) }];
    const draft = { title: "Own words", category: "film_tv", tiers: TIERS, items, boardUid: id, note: SECRET };
    const published = await call(token, "POST", "/lists", draft);
    assert.equal(published.status, 201, JSON.stringify(published.body));
    const list = String(published.body.id);
    const read = await call(token, "GET", `/lists/${list}`);
    const updated = await call(token, "POST", `/lists/${list}`, { ...draft, title: "Own words again", baseRevision: read.body.revision });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    const version = Number((await call(token, "GET", `/lists/${list}`)).body.updatedAt);
    const addedCards = [{ title: "Mine", note: note(SECRET) }];
    const other = await passwordAccount((await identity("signUp", {})).idToken, `reader-${Date.now()}-${Math.random().toString(36).slice(2)}@e2e.test`);
    const ranked = await call(other.idToken, "PUT", `/lists/${list}/rankings/mine`, { tierLabels: ["S"], rows: [[0, 2]], version, addedCards });
    assert.ok(ranked.status < 300, JSON.stringify(ranked.body));
    const shared = await call(other.idToken, "PUT", `/lists/${list}/shared-cards/mine`, { addedCards: [{ key: "m", ...addedCards[0] }] });
    assert.ok(shared.status < 300, JSON.stringify(shared.body));
    for (const answer of [published, read, updated, ranked, shared, await call(guest, "GET", `/lists/${list}`), await call(guest, "GET", `/lists/${list}/rankings`)]) {
      assert.equal(JSON.stringify(answer.body).includes(SECRET), false);
    }
    assert.deepEqual(await holding(SECRET), [`accounts/${uid}/notes/${id}~0`]);
  });

  it("goes with the account", async () => {
    assert.equal((await call(token, "DELETE", "/boards/account")).status, 204);
    assert.deepEqual(await holding(SECRET), []);
    assert.equal((await db.collection(`accounts/${uid}/notes`).get()).size, 0);
  });
});
