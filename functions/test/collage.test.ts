import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { toSummary } from "../src/community";
import { collageArtOf, collageVersionForWrite } from "../src/collageArt";
import { warmAddresses } from "../src/pictureWarm";
import { automaticPreviews, type PublishedItem } from "../src/publishing";
import { createHash } from "node:crypto";
import { changedCollageBytes, refreshedDigest, saveRefreshedCopy, selectedByteFields } from "../src/collageRefresh";

const pictures = ["https://example.test/a.jpg", "https://example.test/b.jpg"];
const stored = {
  authorUid: "u", authorName: "A", authorPhotoUrl: null, title: "T", titleLower: "t", category: "games", tiers: [], items: [], itemCount: 0,
  collageVersion: 1, coverImageUrl: null, previewImages: pictures, tierColors: [], updatedAt: Timestamp.fromMillis(1795500000123),
};

describe("a list's collage as one picture (23.11.2026)", () => {
  it("matches Web's 1× drawing key for absent, invalid, normalized and reordered crops, including warm-up", () => {
    const base = "https://tieryourlife.com/img/collage/fixture01.webp?v=";
    const cropped = [
      { imageUrl: pictures[0], pictureFocus: { x: -1, y: 0, zoom: 1 } },
      { imageUrl: pictures[0], pictureFocus: { zoom: 2, y: 0.25, extra: 42, x: 0.5 } },
      { imageUrl: pictures[0], pictureFocus: { x: 0, y: 0, zoom: 4 } },
    ];
    for (const [data, key] of [
      [stored, "ad6205393f03f5939f7c106f5634d5db"],
      [{ ...stored, items: cropped }, "6b46032817948fa5c09734b37269a2fd"],
      [{ ...stored, previewImages: [...pictures].reverse() }, "d89c5243db1aa5c066b3cad5a8ce9f91"],
    ] as const) {
      const feed = toSummary("fixture01", data as never).collageUrl;
      const warm = collageArtOf("fixture01", data).collageUrl ?? null;
      assert.equal(feed, base + key);
      assert.deepEqual(warmAddresses([], [], warm), [feed, feed + "&s=2"]);
    }
  });

  it("keeps the same drawing through edits outside the selected six, and changes on a selected poster replacement", () => {
    const items: PublishedItem[] = Array.from({ length: 7 }, (_, at) => ({
      title: String(at), imageUrl: "https://example.test/" + at, tierIndex: null,
    }));
    const summary = (cards: PublishedItem[], time: number) => toSummary("fixture01", {
      ...stored, items: cards, title: String(time), updatedAt: Timestamp.fromMillis(time), previewImages: automaticPreviews(cards),
    } as never);
    const first = summary(items.slice(0, 6), 100);
    const seventh = summary(items, 200);
    assert.equal(first.collageUrl, seventh.collageUrl);
    assert.notEqual(first.updatedAt, seventh.updatedAt);
    const promoted = summary(items.map((card, i) => i === 6 ? { ...card, tierIndex: 0 } : card), 201);
    assert.notEqual(first.collageUrl, promoted.collageUrl);
    assert.notEqual(first.collageUrl, summary(items.map((card, i) => i === 3 ? { ...card, imageUrl: "https://example.test/new-copy" } : card), 100).collageUrl);
    const duplicate = [items[0]!, ...items];
    assert.deepEqual(automaticPreviews(duplicate), automaticPreviews(items));
  });

  it("is left out for a card with a cover of its own or fewer than two pictures", () => {
    assert.equal("collageUrl" in toSummary("l", { ...stored, coverImageUrl: "https://image.tmdb.org/t/p/w780/c.jpg" } as never), false);
    assert.equal("collageUrl" in toSummary("l", { ...stored, previewImages: [pictures[0]] } as never), false);
    assert.equal("collageUrl" in toSummary("l", { ...stored, previewImages: [pictures[0], "null"] } as never), false);
  });

  it("still counts an old list's word \"null\" as no cover", () => {
    assert.ok(toSummary("l", { ...stored, coverImageUrl: "null" } as never).collageUrl);
  });

  it("preserves the exact URL on a legacy list's first nonvisual Update and uses the new drawing after a crop", () => {
    const old = { ...stored, collageVersion: undefined };
    const marker = collageVersionForWrite(old);
    assert.deepEqual(marker, { digest: "ad6205393f03f5939f7c106f5634d5db", timestamp: 1795500000123 });
    const after = { ...old, updatedAt: Timestamp.fromMillis(2000000000000), collageVersion: marker };
    const address = collageArtOf("fixture01", old).collageUrl;
    assert.ok(address?.endsWith("?v=1795500000123"));
    assert.equal(collageArtOf("fixture01", after).collageUrl, address);
    const cropped = { ...after, items: [{ imageUrl: pictures[0], pictureFocus: { x: 0.5, y: 0.25, zoom: 2 } }] };
    assert.ok(collageArtOf("fixture01", cropped).collageUrl?.endsWith("?v=6b46032817948fa5c09734b37269a2fd"));
    assert.deepEqual(collageVersionForWrite(cropped), marker);
    assert.equal(collageVersionForWrite(null), 1);
  });

  it("versions a real byte change once and touches only collages showing that file", async () => {
    const a = Buffer.from("first poster"), b = Buffer.from("replacement");
    const md5 = (bytes: Buffer) => createHash("md5").update(bytes).digest("base64");
    const sha = createHash("sha256").update(b).digest("hex");
    assert.equal(refreshedDigest(md5(a), undefined, a), undefined);
    assert.equal(refreshedDigest(md5(a), undefined, b), sha);
    assert.equal(refreshedDigest(md5(b), sha, b), sha);
    const path = "published/fixture01/w-" + "a".repeat(32);
    const url = "https://tieryourlife.com/img/original/" + path;
    const list = { ...stored, previewImages: [url, pictures[1]] };
    const tags = new Map([[path, sha]]);
    const patch = changedCollageBytes(list, tags);
    assert.deepEqual(patch, { [url]: sha });
    assert.equal(changedCollageBytes({ ...list, collageBytes: patch }, tags), null);
    assert.equal(changedCollageBytes(stored, tags), null);
    assert.equal(changedCollageBytes({ ...list, coverImageUrl: url }, tags), null);
    assert.notEqual(collageArtOf("fixture01", list).collageUrl, collageArtOf("fixture01", { ...list, collageBytes: patch }).collageUrl);
    const noRead = async (): Promise<never> => { throw new Error("Unexpected metadata read"); };
    assert.deepEqual(await selectedByteFields(list, list, [], noRead), {});
    assert.deepEqual(await selectedByteFields(stored, list, [path], noRead), {});
    assert.deepEqual(await selectedByteFields(stored, list, [], async (paths) => {
      assert.deepEqual([...paths], [path]);
      return tags;
    }), { collageBytes: patch });
    assert.deepEqual(await selectedByteFields({ ...list, collageBytes: patch }, stored, [], noRead), { collageBytes: {} });
  });

  it("leaves a concurrent takedown or moderation metadata change alone", async () => {
    const bytes = Buffer.from("new bytes");
    const file = {
      metadata: { generation: "23", metageneration: "4", md5Hash: "old", metadata: { safeSearchEdge: "held", retiredAt: "100" } },
      save: async (_bytes: Buffer, opts: { preconditionOpts: object; metadata: { metadata: Record<string, string> } }) => {
        assert.deepEqual(opts.preconditionOpts, { ifGenerationMatch: "23", ifMetagenerationMatch: "4" });
        assert.equal(opts.metadata.metadata.safeSearchEdge, "held");
        assert.equal(opts.metadata.metadata.retiredAt, "100");
        throw Object.assign(new Error("generation changed"), { code: 412 });
      },
    };
    assert.equal(await saveRefreshedCopy(file as never, bytes, "image/jpeg", {}), null);
  });
});
