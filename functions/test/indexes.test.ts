import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

interface IndexField {
  fieldPath: string;
  order?: string;
}

interface Index {
  collectionGroup: string;
  fields: IndexField[];
}

// Compiled to functions/lib-test/test, three levels below the repository root.
const indexes = (JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "firestore.indexes.json"), "utf-8")) as {
  indexes: Index[];
}).indexes;

function declared(collectionGroup: string, fields: [string, string][]): boolean {
  return indexes.some(
    (index) =>
      index.collectionGroup === collectionGroup &&
      index.fields.length === fields.length &&
      index.fields.every((field, at) => field.fieldPath === fields[at][0] && field.order === fields[at][1]),
  );
}

describe("indexes the section counts need", () => {
  // A range on updatedAt reads the index ascending; the descending one the feed uses does not serve it,
  // and without it GET lists/sections answered 503 for everybody.
  it("counts a section's lists of the week", () => {
    assert.ok(declared("publishedLists", [["category", "ASCENDING"], ["updatedAt", "ASCENDING"]]));
  });

  it("counts the ones of them under review", () => {
    assert.ok(
      declared("publishedLists", [
        ["category", "ASCENDING"],
        ["underReview", "ASCENDING"],
        ["updatedAt", "ASCENDING"],
      ]),
    );
  });
});

describe("indexes the owner's list of anonymous lists needs", () => {
  it("reads the anonymous lists newest first", () => {
    assert.ok(declared("publishedLists", [["anonymous", "ASCENDING"], ["updatedAt", "DESCENDING"]]));
  });
});

describe("indexes a search by topic needs (31.12.2026)", () => {
  it("reads the topics' lists in Popular's order", () => {
    assert.ok(declared("publishedLists", [["topicId", "ASCENDING"], ["popularKey", "DESCENDING"]]));
  });

  it("reads the approved topics holding a word, the most followed first", () => {
    assert.ok(indexes.some((index) => index.collectionGroup === "topics" && index.fields.map((field) => field.fieldPath).join() === "searchKeys,status,followerCount"));
  });
});

describe("indexes Popular reads with its ties newest first (23.11.2026)", () => {
  // Without one the feed answers 503 for that filter: the emulator needs none, so only this test sees it.
  for (const equal of [[], [["category", "ASCENDING"]], [["authorUid", "ASCENDING"]], [["topicId", "ASCENDING"]], [["authorUid", "ASCENDING"], ["category", "ASCENDING"]]] as [string, string][][]) {
    it(`orders by takes, then by the last save${equal.length ? `, within ${equal.map(([field]) => field).join(" and ")}` : ""}`, () => {
      assert.ok(declared("publishedLists", [...equal, ["takeCount", "DESCENDING"], ["updatedAt", "DESCENDING"]]));
    });
  }
});
