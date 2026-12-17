import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outsideName } from "../src/pictureAttribution";
import { readUpdateKey, updatedBefore, updateKeysAfter, UPDATE_KEYS_KEPT } from "../src/listRevision";
import { pictureIdentity, sameByMeaning, type SeenList, type SentList } from "../src/sameList";
import { automaticPreviews, type DraftItem, type PublishDraft, type PublishedItem } from "../src/publishing";
import { settlePublication } from "../src/sync";

/**
 * Danylo, 14.12.2026: an Update of one's own list "may have been updated somewhere else" even after adding one
 * card. The server now answers by content: the same by meaning writes nothing, whatever base the client knew.
 */

const BUCKET = "tieryourlife.firebasestorage.app";
const TMDB = "https://image.tmdb.org/t/p/w500/poster.jpg";
const copyOf = (url: string, list = "L1") => `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/published%2F${list}%2F${outsideName(url)}_p_0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0?alt=media`;
const TIER = { label: "S", caption: null, colorLight: "#ff0000", colorDark: "#aa0000" };

function card(title: string, imageUrl: string | null, tierIndex: number | null = 0, extra: Partial<DraftItem> = {}): DraftItem {
  return { title, imageUrl, pictureId: null, tierIndex, ...extra };
}

function draftOf(items: DraftItem[], extra: Partial<PublishDraft> = {}): PublishDraft {
  return {
    title: "Films", titleLower: "films", category: "film_tv", tiers: [TIER], items,
    coverImageUrl: null, coverPictureId: null, coverImageUrls: [], coverFocus: undefined, tierColors: [], anonymous: null, ...extra,
  };
}

function sentOf(draft: PublishDraft, extra: Partial<SentList> = {}): SentList {
  return { draft, placement: { category: "film_tv", proposedSection: null, topicId: null }, anonymous: false, authorName: "Ann", ownCopies: new Map(), houseExtras: false, ...extra };
}

function seenOf(items: PublishedItem[], extra: SeenList = {}): SeenList {
  return {
    title: "Films", category: "film_tv", proposedSection: null, topicId: null, tiers: [TIER], tierColors: [], items,
    coverImageUrl: null, previewImages: automaticPreviews(items), anonymous: false, authorName: "Ann", ...extra,
  };
}

const NO_MOVES = new Map<string, string>();

describe("sameByMeaning", () => {
  const stored: PublishedItem[] = [
    { title: "Alien", imageUrl: copyOf(TMDB), tierIndex: 0, attribution: { source: "tmdb", originalUrl: TMDB } },
    { title: "Heat", imageUrl: null, tierIndex: null },
  ];

  it("takes a catalogue address and our copy of it, at any size, as one picture", () => {
    const sameAddress = sentOf(draftOf([card("Alien", TMDB), card("Heat", null, null)]));
    assert.equal(sameByMeaning(sameAddress, seenOf(stored), NO_MOVES), true);
    const otherSize = sentOf(draftOf([card("Alien", TMDB.replace("/w500/", "/w780/")), card("Heat", null, null)]));
    assert.equal(sameByMeaning(otherSize, seenOf(stored), NO_MOVES), true);
    const copySentBack = sentOf(draftOf([card("Alien", copyOf(TMDB)), card("Heat", null, null)]));
    assert.equal(sameByMeaning(copySentBack, seenOf(stored), NO_MOVES), true);
    const siteForm = `https://tieryourlife-img.web.app/img/w400/published/L1/${outsideName(TMDB)}?v=3`;
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", siteForm), card("Heat", null, null)])), seenOf(stored), NO_MOVES), true);
  });

  it("tells a card added, renamed, moved, reordered or given another picture", () => {
    const seen = seenOf(stored);
    const base = [card("Alien", TMDB), card("Heat", null, null)];
    assert.equal(sameByMeaning(sentOf(draftOf([...base, card("Ran", null, 0)])), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Aliens", TMDB), base[1]!])), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", TMDB, null), base[1]!])), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([base[1]!, base[0]!])), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", "https://image.tmdb.org/t/p/w500/other.jpg"), base[1]!])), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", null), base[1]!])), seen, NO_MOVES), false);
  });

  it("tells the title, place, tiers, cover, collage and anonymity apart", () => {
    const seen = seenOf(stored);
    const items = [card("Alien", TMDB), card("Heat", null, null)];
    const differs = (sent: SentList) => assert.equal(sameByMeaning(sent, seen, NO_MOVES), false);
    differs(sentOf(draftOf(items, { title: "Films!" })));
    differs(sentOf(draftOf(items), { placement: { category: "games", proposedSection: null, topicId: null } }));
    differs(sentOf(draftOf(items), { placement: { category: "film_tv", proposedSection: null, topicId: "t1" } }));
    differs(sentOf(draftOf(items, { tiers: [{ ...TIER, caption: "Best" }] })));
    differs(sentOf(draftOf(items, { tierColors: ["#000000"] })));
    differs(sentOf(draftOf(items, { coverImageUrl: TMDB })));
    differs(sentOf(draftOf(items, { coverImageUrls: [TMDB, "https://image.tmdb.org/t/p/w500/x.jpg"] })));
    differs(sentOf(draftOf(items), { anonymous: true }));
    differs(sentOf(draftOf(items), { authorName: "Ann B." }));
    differs(sentOf(draftOf(items), { houseExtras: true }));
  });

  it("takes a cover staff gave as no change while the author sends none, and theirs as one (17.12.2026)", () => {
    const seen = seenOf(stored, { coverImageUrl: copyOf("https://commons.wikimedia.org/wiki/Special:FilePath/Tiger.jpg?width=1200"), coverFocus: { x: 0.5, y: 0.58, zoom: 1 }, coverByStaff: true });
    const items = [card("Alien", TMDB), card("Heat", null, null)];
    assert.equal(sameByMeaning(sentOf(draftOf(items)), seen, NO_MOVES), true);
    assert.equal(sameByMeaning(sentOf(draftOf(items, { coverImageUrl: TMDB })), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf(items)), { ...seen, coverByStaff: undefined }, NO_MOVES), false);
  });

  it("follows a picture the refresh moved, and keeps a focus not sent", () => {
    const moved = "https://image.tmdb.org/t/p/w500/new.jpg";
    const seen = seenOf([{ title: "Alien", imageUrl: copyOf(moved), tierIndex: 0, pictureFocus: { x: 0.2, y: 0.3 } as never, attribution: { source: "tmdb", originalUrl: moved, formerUrls: [TMDB] } }]);
    const moves = new Map([[TMDB, copyOf(moved)]]);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", TMDB)])), seen, moves), true);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", TMDB, 0, { pictureFocus: null })])), seen, moves), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Alien", TMDB, 0, { pictureFocus: { x: 0.2, y: 0.3 } as never })])), seen, moves), true);
  });

  it("takes the author's own photo as its copy in the list's folder, and a new one as new", () => {
    const own = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/published%2FL1%2Fpic1_p_0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0?alt=media`;
    const seen = seenOf([{ title: "Me", imageUrl: own, tierIndex: 0 }]);
    const ownCopies = new Map([["pic1", "published/L1/pic1_p_0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"]]);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Me", null, 0, { pictureId: "pic1" })]), { ownCopies }), seen, NO_MOVES), true);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Me", null, 0, { pictureId: "pic2" })]), { ownCopies }), seen, NO_MOVES), false);
    assert.equal(sameByMeaning(sentOf(draftOf([card("Me", `https://tieryourlife.com/img/original/published/L1/pic1`)])), seen, NO_MOVES), true);
  });

  it("compares 2000 cards in well under 50 ms", () => {
    const many = Array.from({ length: 2000 }, (_unused, at) => `https://image.tmdb.org/t/p/w500/p${at}.jpg`);
    const seen = seenOf(many.map((url, at) => ({ title: `Card ${at}`, imageUrl: copyOf(url), tierIndex: at % 5, attribution: { source: "tmdb", originalUrl: url } })), { tiers: Array(5).fill(TIER) });
    const sent = sentOf(draftOf(many.map((url, at) => card(`Card ${at}`, url, at % 5)), { tiers: Array(5).fill(TIER) }));
    sameByMeaning(sent, seen, NO_MOVES);
    const started = performance.now();
    for (let round = 0; round < 5; round++) assert.equal(sameByMeaning(sent, seen, NO_MOVES), true);
    const each = (performance.now() - started) / 5;
    assert.ok(each < 50, `took ${each.toFixed(1)} ms`);
  });
});

describe("pictureIdentity", () => {
  it("gives a catalogue address the name its copies get", () => {
    assert.equal(pictureIdentity(TMDB)[0], outsideName(TMDB));
    assert.equal(pictureIdentity(copyOf(TMDB, "Other"))[0], outsideName(TMDB));
  });
});

describe("updateKey", () => {
  it("reads a key of 8 to 100 safe characters, and nothing else", () => {
    assert.equal(readUpdateKey({}), null);
    assert.equal(readUpdateKey({ updateKey: null }), null);
    assert.equal(readUpdateKey({ updateKey: "0f1e2d3c-4b5a-6978" }), "0f1e2d3c-4b5a-6978");
    assert.equal(readUpdateKey({ updateKey: "short" }), "invalid");
    assert.equal(readUpdateKey({ updateKey: "with space in it" }), "invalid");
    assert.equal(readUpdateKey({ updateKey: 12345678 }), "invalid");
  });

  it("remembers the last ten, and knows a press sent again with its body", () => {
    let list: { updateKeys?: unknown; updateRefused?: unknown } = {};
    for (let at = 1; at <= 12; at++) list = { updateKeys: updateKeysAfter(list, `press-000${at}`, at, `hash${at}`) };
    assert.equal((list.updateKeys as unknown[]).length, UPDATE_KEYS_KEPT);
    assert.equal(updatedBefore(list, "press-0001", "hash1"), null);
    assert.equal(updatedBefore(list, "press-0005", "hash5"), 5);
    assert.equal(updatedBefore(list, "press-00012", "hash12"), 12);
    // The same key with another body is not that press; nor is a press staff refused since; nor a body without a key.
    assert.equal(updatedBefore(list, "press-00012", "hash11"), null);
    assert.equal(updatedBefore({ ...list, updateRefused: { revision: 12, reason: "x", at: 1 } }, "press-00012", "hash12"), null);
    assert.equal(updatedBefore(list, null, "hash12"), null);
  });
});

describe("settlePublication", () => {
  const stored = { publishedId: "L1", publishedRevision: 7, topicId: "t1" };
  it("keeps what a writer leaves out while the board names the same list", () => {
    assert.deepEqual(settlePublication({}, "L1", stored), { publishedRevision: 7, topicId: "t1" });
    assert.deepEqual(settlePublication({ publishedRevision: 9 }, "L1", stored), { publishedRevision: 9, topicId: "t1" });
    assert.deepEqual(settlePublication({ publishedRevision: null, topicId: null }, "L1", stored), {});
  });
  it("forgets them for another list or none, and refuses what is not a revision or an id", () => {
    assert.deepEqual(settlePublication({}, "L2", stored), {});
    assert.deepEqual(settlePublication({ publishedRevision: 3 }, null, stored), {});
    assert.equal(settlePublication({ publishedRevision: -1 }, "L1", stored), "invalid");
    assert.equal(settlePublication({ publishedRevision: 1.5 }, "L1", stored), "invalid");
    assert.equal(settlePublication({ topicId: "a b" }, "L1", stored), "invalid");
  });
});
