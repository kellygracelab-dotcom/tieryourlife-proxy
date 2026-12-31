import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fold, matchesSearch, missOf, parseTranslations, searchKeysFor, searchQueryOf, translationPrompt, wordsOf } from "../src/search";
import { keysTogether, sweptKeys } from "../src/sweepSearch";

describe("fold", () => {
  it("makes ё an е, é an e, and capitals small", () => {
    assert.equal(fold("Звёздные Войны"), "звездные войны");
    assert.equal(fold("Pokémon"), "pokemon");
  });
});

describe("wordsOf", () => {
  it("splits on anything not a letter or a digit", () => {
    assert.deepEqual(wordsOf("Star Wars: Episode IV"), ["star", "wars", "episode", "iv"]);
    assert.deepEqual(wordsOf("スター・ウォーズ"), ["スター", "ウォーズ"]);
  });

  it("keeps the voicing marks of kana, half-width or not", () => {
    assert.deepEqual(wordsOf("ｼﾞﾌﾞﾘ"), ["ジブリ"]);
    assert.notEqual(fold("ジブリ"), fold("シフリ"));
  });
});

describe("searchKeysFor", () => {
  it("holds every start of every word, once", () => {
    assert.deepEqual(searchKeysFor(["Star Wars", "star"]), ["s", "st", "sta", "star", "w", "wa", "war", "wars"]);
  });

  it("holds every start from the middle of an unspaced word, two letters or more", () => {
    const keys = searchKeysFor(["スタジオジブリ作品"]);
    for (const key of ["ス", "スタジオ", "ジブリ", "ジブ", "作品", "ブリ作"]) assert.ok(keys.includes(key), key);
    assert.equal(keys.includes("リ"), false);
  });

  it("starts from where an unspaced script meets another, too", () => {
    const keys = searchKeysFor(["ポケモンGO", "最終幻想7"]);
    assert.ok(keys.includes("go") && keys.includes("幻想7"));
  });

  it("gives Latin words only their starts", () => {
    assert.equal(searchKeysFor(["Ghibli"]).includes("hibli"), false);
  });

  it("stays small for a long unspaced title", () => {
    const keys = searchKeysFor([Array.from({ length: 200 }, (_, at) => String.fromCodePoint(0x4e00 + at)).join("")]);
    assert.ok(keys.length < 700, `${keys.length}`);
    assert.ok(keys.every((key) => [...key].length <= 20));
  });
});

describe("searchQueryOf", () => {
  it("asks for the longest word and keeps the rest to check", () => {
    assert.deepEqual(searchQueryOf("  wars STAR "), { key: "wars", words: ["wars", "star"] });
  });

  it("is nothing for punctuation or nothing at all", () => {
    assert.equal(searchQueryOf("!!"), null);
    assert.equal(searchQueryOf(null), null);
  });
});

describe("matchesSearch", () => {
  const keys = searchKeysFor(["Star Wars", "Звёздные войны"]);

  it("finds a word from the middle of the title", () => {
    assert.ok(matchesSearch(keys, searchQueryOf("wars")!));
  });

  it("finds a translation, ё or е", () => {
    assert.ok(matchesSearch(keys, searchQueryOf("звездные во")!));
  });

  it("wants every word typed", () => {
    assert.equal(matchesSearch(keys, searchQueryOf("star trek")!), false);
  });

  it("is never true for a document without keys", () => {
    assert.equal(matchesSearch(undefined, searchQueryOf("star")!), false);
  });

  it("finds a Japanese title by a word from its middle", () => {
    const ghibli = searchKeysFor(["Studio Ghibli Movies", "スタジオジブリ作品"]);
    assert.ok(matchesSearch(ghibli, searchQueryOf("ジブリ")!));
    assert.ok(matchesSearch(ghibli, searchQueryOf("ジブリ 作品")!));
    assert.equal(matchesSearch(ghibli, searchQueryOf("シフリ")!), false);
  });
});

describe("sweptKeys", () => {
  it("keeps the names already given and adds the model's", () => {
    const keys = sweptKeys("Studio Ghibli Movies", undefined, { ru: { "Studio Ghibli Movies": "Фильмы студии Ghibli" } }, ["Фильмы студии Гибли"]);
    for (const key of ["ghibli", "фильмы", "гибли"]) assert.ok(keys.includes(key), key);
  });

  it("keeps a topic's names", () => {
    assert.ok(sweptKeys("Pixar", { ja: "ピクサー" }, undefined, []).includes("ピクサー"));
  });
});

describe("keysTogether", () => {
  it("keeps what an earlier sweep gave, after the new keys and once", () => {
    assert.deepEqual(keysTogether(["марвел", "marvel"], ["marvel", "マーベル", 7]), ["марвел", "marvel", "マーベル"]);
    assert.deepEqual(keysTogether(["a"], undefined), ["a"]);
  });
});

describe("translationPrompt", () => {
  it("shows a spelling on a made-up name, so a copied example finds nothing", () => {
    const prompt = translationPrompt(["Pixar"]);
    assert.ok(prompt.includes("Зорвекс"));
    assert.equal(/Marvel|Марвел|Netflix/.test(prompt), false);
  });
});

describe("parseTranslations", () => {
  it("reads one array of names per title, fenced or not", () => {
    assert.deepEqual(parseTranslations('```json\n[["Star Wars","Звёздные войны"],["Pizza"]]\n```', 2), [["Star Wars", "Звёздные войны"], ["Pizza"]]);
  });

  it("refuses an answer of the wrong length or shape", () => {
    assert.equal(parseTranslations('[["a"]]', 2), null);
    assert.equal(parseTranslations("not json", 1), null);
  });

  it("drops what is not a short string", () => {
    assert.deepEqual(parseTranslations(`[["ok", 3, "${"x".repeat(201)}"]]`, 1), [["ok"]]);
  });
});

describe("missOf", () => {
  it("keeps the folded words, and nothing shorter than two letters", () => {
    assert.equal(missOf("  Звёздные   войны! "), "звездные войны");
    assert.equal(missOf("a"), null);
    assert.equal(missOf(42), null);
  });
});
