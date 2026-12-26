import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { copyFolderOf, pictureDocOf, shownPictures } from "../src/pictureCopyUpkeep";
import { addressOf, foreignCopyOf, sourcesInNames } from "../src/publishedPictures";
import { contributesPublicly } from "../src/rulesConsent";
import { movesLists } from "../src/community";
import { newSharedFolder, ownerOfLink, removeSharedCards, removeSharedCardsOf, removeSharedCardsWhere, SHARED_CARDS, sweepSharedCards, UNLINKED_KEEP_MS, sharedCardsRefusal, sharedCardsWire, sharedFolderOf, sharedKeys } from "../src/sharedCards";

const LIST = "AbCdEfGhIjKlMnOpQrSt";
const FOLDER = `shared-${"0123456789abcdef".repeat(2)}`;

describe("what a shared link's own cards are", () => {
  it("each card has a key of its own, one to fifty of them", () => {
    assert.deepEqual(sharedKeys([{ key: "a" }, { key: "B-2_c" }]), ["a", "B-2_c"]);
    for (const wrong of [undefined, null, {}, [], [{}], [null], [{ key: "" }], [{ key: " a" }], [{ key: "a\nb" }], [{ key: "a\u0000b" }], [{ key: "a\u2028b" }], [{ key: "a\ud800b" }], [{ key: 1 }], [{ key: "x".repeat(101) }], [{ key: "a" }, { key: "a" }], Array.from({ length: 51 }, (_, at) => ({ key: `k${at}` }))]) {
      assert.equal(sharedKeys(wrong), null, JSON.stringify(wrong)?.slice(0, 60));
    }
  });

  it("takes the uid of any card a board holds: a search's, a photograph's or a pasted one's", () => {
    const uids = ["tmdb:603", "web:1f2e", "igdb:119133", "wikidata:Q42", "steam:620", "anilist:21", "anilist:c40", "openlibrary:OL45883W", "inaturalist:41944", "deezer:a27", "card17", "0b9d1c1e-52c4-4b0e-9a55-6f0c5a3c2d11", "x".repeat(100)];
    assert.deepEqual(sharedKeys(uids.map((key) => ({ key }))), uids);
  });

  it("an account free to publish, on a list everybody sees", () => {
    const free = { isAnonymous: false, banned: false };
    const list = { underReview: false };
    assert.equal(sharedCardsRefusal(free, list), null);
    assert.equal(sharedCardsRefusal({ isAnonymous: true, banned: false }, list), "not_signed_in");
    assert.equal(sharedCardsRefusal({ isAnonymous: false, banned: true }, list), "banned");
    assert.equal(sharedCardsRefusal(free, null), "missing");
    assert.equal(sharedCardsRefusal(free, { underReview: true }), "missing");
  });

  it("its folder is named at random, by nobody", () => {
    const one = newSharedFolder();
    assert.equal(sharedFolderOf(one), one);
    assert.notEqual(newSharedFolder(), one);
    for (const wrong of [undefined, "", "shared-", "shared-xyz", `ranking-${LIST}_me`, `${one}/..`]) assert.equal(sharedFolderOf(wrong), null);
  });

  it("answers only what a card is", () => {
    assert.deepEqual(sharedCardsWire([{ key: "a", title: "Lion", imageUrl: null, credit: "Ana", extra: 1 }]), [{ key: "a", title: "Lion", imageUrl: null, credit: "Ana" }]);
    assert.deepEqual(sharedCardsWire(undefined), []);
  });

  it("is a public contribution, and moves no list between sections", () => {
    assert.equal(contributesPublicly("PUT", [LIST, "shared-cards", "mine"]), true);
    assert.equal(contributesPublicly("DELETE", [LIST, "shared-cards", "mine"]), false);
    assert.equal(movesLists("PUT", [LIST, "shared-cards", "mine"], null, false), false);
  });

  it("the picture upkeep reads it as a ranking's added cards, in its own folder", () => {
    const ref = { id: `${LIST}_me`, parent: { id: SHARED_CARDS } } as unknown as DocumentReference;
    const data = { folder: FOLDER, addedCards: [{ key: "a", title: "Lion", imageUrl: null }] };
    assert.equal(pictureDocOf(ref), "ranking");
    assert.equal(copyFolderOf(ref, data), `published/${FOLDER}/`);
    assert.deepEqual([shownPictures(data, "ranking").items.length, shownPictures(data, "ranking").itemsField], [1, "addedCards"]);
  });

  it("a picture taken from a ranking's folder does not carry its reader's uid on", () => {
    const uid = "Reader0123456789abcdefghijkl";
    const copy = foreignCopyOf(FOLDER, addressOf("b", `published/ranking-${LIST}_${uid}/photo1`));
    assert.equal(copy?.to, `published/${FOLDER}/ranking-photo1`);
    const again = foreignCopyOf(FOLDER, addressOf("b", `published/${LIST}/ranking-${LIST}_${uid}-photo1`));
    assert.equal(again?.to, `published/${FOLDER}/${LIST}-ranking-photo1`);
    assert.deepEqual(sourcesInNames([`ranking-${LIST}-photo1`, `${FOLDER}-${LIST}-photo1`]), [LIST]);
  });
});

describe("taking a shared link's own cards away", () => {
  let fakes: Fakes;
  const seed = (id: string, listId: string, uid: string, folder: string) => fakes.db.seed(`${SHARED_CARDS}/${id}`, { uid, listId, folder, addedCards: [{ key: "a", title: "x", imageUrl: null }], picturesFrom: [], revision: 1 });
  const notes = () => [...fakes.db.docs.entries()].filter(([path]) => path.startsWith("webCdnPurges/")).map(([, note]) => [note.reason, note.paths]);
  beforeEach(() => {
    fakes = install();
    mock.method(globalThis, "fetch", async () => new Response("{}"));
  });
  afterEach(() => {
    mock.restoreAll();
    fakes.restore();
  });

  it("the person's own DELETE takes the document and its folder, once; a photograph among them leaves a note for the CDN", async () => {
    seed(`${LIST}_me`, LIST, "me", FOLDER);
    fakes.files.push(`published/${FOLDER}/p1`);
    await removeSharedCards(LIST, "me", "withdrawn");
    await removeSharedCards(LIST, "me", "withdrawn");
    assert.equal(fakes.db.get(`${SHARED_CARDS}/${LIST}_me`), undefined);
    assert.equal(fakes.log.filter((line) => line === `deleteFiles published/${FOLDER}/`).length, 1);
    assert.deepEqual(notes(), [["withdrawn", [`published/${FOLDER}/p1`]]]);
  });

  it("a link that showed only catalogue pictures clears no CDN", async () => {
    seed(`${LIST}_me`, LIST, "me", FOLDER);
    const art = `w-${"0123456789abcdef".repeat(2)}`;
    fakes.files.push(`published/${FOLDER}/${art}`, `published/${FOLDER}/w400/${art}_p_01234567-89ab-cdef-0123-456789abcdef`, `published/${FOLDER}/${LIST}-${art}`);
    await removeSharedCards(LIST, "me", "withdrawn");
    assert.ok(fakes.log.includes(`deleteFiles published/${FOLDER}/`));
    assert.deepEqual(notes(), []);
  });

  describe("with a guest swept after thirty days", () => {
    const OTHER = "ZyXwVuTsRqPoNmLkJiHg";
    const folderOf = (at: number) => `shared-${String(at).repeat(32)}`;
    const link = (code: string, listId: string, ownerUid: string) => {
      const data = { listId, ownerUid, rows: [{ cards: [0, 1] }], snapshot: { items: [{ title: "Lion" }] }, sharedCards: { id: `${listId}_${ownerUid}`, revision: 1, keys: ["a"] } };
      fakes.db.seed(`rankings/${code}`, data);
      return data;
    };
    const kept = (...ids: string[]) => ids.map((id) => fakes.db.get(`${SHARED_CARDS}/${id}`) !== undefined);

    it("their cards and pictures go though a link still names them; the link stays as it is", async () => {
      seed(`${LIST}_guest`, LIST, "guest", FOLDER);
      seed(`${LIST}_somebody`, LIST, "somebody", folderOf(1));
      fakes.files.push(`published/${FOLDER}/p1`);
      const before = link("guestlnk", LIST, "guest");
      assert.equal(await removeSharedCardsOf(["guest", "guest-without-any"]), 1);
      assert.deepEqual(kept(`${LIST}_guest`, `${LIST}_somebody`), [false, true]);
      assert.deepEqual(fakes.log.filter((line) => line.startsWith("deleteFiles")), [`deleteFiles published/${FOLDER}/`]);
      assert.deepEqual(notes(), [["erased", [`published/${FOLDER}/p1`]]]);
      assert.deepEqual(fakes.db.get("rankings/guestlnk"), before);
    });

    it("a link the guest took to an account before keeps the account's cards", async () => {
      seed(`${LIST}_account`, LIST, "account", FOLDER);
      const before = link("claimedl", LIST, "account");
      assert.equal(await removeSharedCardsOf(["guest"]), 0);
      assert.deepEqual(kept(`${LIST}_account`), [true]);
      assert.deepEqual(fakes.db.get("rankings/claimedl"), before);
      assert.ok(!fakes.log.some((line) => line.startsWith("deleteFiles")));
    });

    it("cards behind two links go for both lists, and both links stay", async () => {
      seed(`${LIST}_guest`, LIST, "guest", folderOf(2));
      seed(`${OTHER}_guest`, OTHER, "guest", folderOf(3));
      // Two links to one list share one set; the third is to another list.
      for (const [code, listId] of [["linkonea", LIST], ["linktwob", LIST], ["linkthre", OTHER]] as const) link(code, listId, "guest");
      assert.equal(await removeSharedCardsOf(["guest"]), 2);
      assert.deepEqual(kept(`${LIST}_guest`, `${OTHER}_guest`), [false, false]);
      assert.deepEqual(fakes.log.filter((line) => line.startsWith("deleteFiles")).sort(), [`deleteFiles published/${folderOf(2)}/`, `deleteFiles published/${folderOf(3)}/`]);
      assert.ok(["linkonea", "linktwob", "linkthre"].every((code) => fakes.db.get(`rankings/${code}`) !== undefined));
    });

    it("more guests than one question to Firestore holds", async () => {
      const guests = Array.from({ length: 65 }, (_, at) => `g${at}`);
      guests.forEach((uid) => seed(`${LIST}_${uid}`, LIST, uid, newSharedFolder()));
      assert.equal(await removeSharedCardsOf(guests), 65);
    });
  });

  it("the nightly look takes what no link names after a day, and nothing else", async () => {
    const now = Date.now();
    const folderOf = (at: number) => `shared-${String(at).repeat(32)}`;
    const at = (id: string, folder: string, ageMs: number) => fakes.db.seed(`${SHARED_CARDS}/${id}`, { uid: id, listId: LIST, folder, addedCards: [], revision: 1, updatedAt: Timestamp.fromMillis(now - ageMs) });
    at("linked", folderOf(1), 3 * UNLINKED_KEEP_MS);
    at("young", folderOf(2), UNLINKED_KEEP_MS - 60_000);
    at("nobodys", folderOf(3), UNLINKED_KEEP_MS + 60_000);
    fakes.db.seed("rankings/abcdefgh", { listId: LIST, ownerUid: "linked", sharedCards: { id: "linked", revision: 1, keys: [] } });
    fakes.db.seed("rankings/oldlinka", { listId: LIST, ownerUid: "nobodys" });
    assert.deepEqual(await sweepSharedCards(now), { looked: 2, removed: 1 });
    assert.deepEqual(["linked", "young", "nobodys"].map((id) => fakes.db.get(`${SHARED_CARDS}/${id}`) !== undefined), [true, true, false]);
    assert.deepEqual(fakes.log.filter((line) => line.startsWith("deleteFiles")), [`deleteFiles published/${folderOf(3)}/`]);
  });

  it("an erased person's go everywhere, nobody else's, with a note for the CDN", async () => {
    const other = `shared-${"f".repeat(32)}`;
    seed(`${LIST}_me`, LIST, "me", FOLDER);
    seed(`${LIST}_you`, LIST, "you", other);
    fakes.files.push(`published/${FOLDER}/p1`);
    await removeSharedCardsWhere("uid", "me", "erased");
    assert.equal(fakes.db.get(`${SHARED_CARDS}/${LIST}_me`), undefined);
    assert.ok(fakes.db.get(`${SHARED_CARDS}/${LIST}_you`));
    assert.ok(!fakes.log.includes(`deleteFiles published/${other}/`));
    assert.deepEqual(notes(), [["erased", [`published/${FOLDER}/p1`]]]);
  });

  it("finds whose link a code is, only when it can show their cards", async () => {
    seed(`${LIST}_me`, LIST, "me", FOLDER);
    fakes.db.seed("rankings/abcdefgh", { listId: LIST, ownerUid: "me", ownerAnonymous: false });
    fakes.db.seed("rankings/guestabc", { listId: LIST, ownerUid: "me", ownerAnonymous: true });
    fakes.db.seed("rankings/otherabc", { listId: LIST, ownerUid: "you", ownerAnonymous: false });
    fakes.db.seed("rankings/freedabc", { listId: LIST, ownerUid: null, ownerAnonymous: true });
    assert.deepEqual(await ownerOfLink("abcdefgh"), { listId: LIST, uid: "me", code: "abcdefgh" });
    for (const none of ["guestabc", "otherabc", "freedabc", "missingx", "../../ab", "", null, 5]) assert.equal(await ownerOfLink(none), null, String(none));
  });
});
