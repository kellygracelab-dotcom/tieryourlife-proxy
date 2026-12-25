import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { isAnimal, type Chosen, type EntityFacts } from "../src/pictureEntity";
import { builtInWant, hintOf, trimmedTail, type Described, type Want } from "../src/pictureIntent";
import { ANIMALS_ENOUGH, isPlantAbout, plantsStillComing, rankFor, scoreFor, sectionWant, withoutStrays } from "../src/pictureOrder";
import { goodMatches, mergeHits, quickSourcesFor, tmdbKeyOf, type PictureHit } from "../src/pictureSources";

/** Real catalogue answers of searches made with the All filter, kept by the server on 24.11.2026, eight hits each. */
interface Case {
  q: string;
  section: string | null;
  parts: { source: string; hits: PictureHit[]; twins?: Record<string, string[]>; chosen?: Chosen }[];
}
const cases = JSON.parse(readFileSync(join(__dirname, "..", "..", "test", "picture-order-cases.json"), "utf-8")) as Case[];
/** The catalogues are asked the same with the All filter whatever the board: `sourcesFor` and `askSource` look only at the filter and the text. */
const caseOf = (q: string, section: string | null) => cases.find((one) => one.q === q && one.section === section) ?? cases.find((one) => one.q === q);

/** The quick search's order, as `askCatalogues` merges the catalogues' answers. */
function ordered(q: string, want: Want | null, found: Case): PictureHit[] {
  const by = new Map(found.parts.map((part) => [part.source, part]));
  const answers = quickSourcesFor("all").map((source) => by.get(source) ?? { hits: [] as PictureHit[], twins: undefined });
  const tmdb = new Set(answers.flatMap((answer) => answer.hits).map(tmdbKeyOf).filter((key): key is string => key !== null));
  const hits = answers.map((answer) => answer.hits.filter((hit) => !(answer.twins?.[hit.id] ?? []).some((id) => tmdb.has(id))));
  const chosen = by.get("wikidata")?.chosen ?? null;
  const input = { typed: q, scope: "all" as const, want: sectionWant({ typed: q, scope: "all", want }, hits.flat()) };
  return mergeHits(q, hits, "all", rankFor(input, chosen), scoreFor(input, chosen));
}

/** The first hit as `search` gives it: the text as typed, then, finding nothing by that name, the text without its tail. */
function first(q: string, section: string | null): string | undefined {
  const want = builtInWant(section) ?? null;
  const asTyped = ordered(q, want, caseOf(q, section)!);
  if (goodMatches(q, asTyped) > 0) return asTyped[0]?.title;
  const trimmed = trimmedTail(q);
  const hinted = hintOf(q);
  const again = trimmed ? caseOf(trimmed, hinted?.kind === "type" ? hinted.type : section) : undefined;
  return again ? ordered(trimmed!, hinted ?? want, again)[0]?.title : asTyped[0]?.title;
}

describe("the order of a search made with the All filter (25.11.2026)", () => {
  it("gives the thing meant first, on a board of another kind too: real answers", () => {
    const expected: [string, string | null, string][] = [
      ["борщ блюдо", "games", "borscht"],
      ["борщ блюдо", null, "borscht"],
      ["борщ блюдо", "food", "borscht"],
      ["борщ", null, "borscht"],
      ["борщ", "games", "borscht"],
      ["борщ", "food", "borscht"],
      ["Пельмени", "food", "pelmeni"],
      ["Оливье", "food", "Olivier salad"],
      ["Наполеон", "food", "Napoleon cake"],
      ["Плов", "food", "pilaf"],
      ["Titanic", "film_tv", "Titanic"],
      ["Dracula", "film_tv", "Dracula"],
      ["Shutter Island", "film_tv", "Shutter Island"],
      ["Star Wars", "film_tv", "Star Wars"],
      ["Monster energy", null, "Monster Energy"],
      ["Dune", null, "dune"],
    ];
    assert.deepEqual(expected.map(([q, section]) => [q, section, first(q, section)]), expected);
  });

  it("lets a catalogue's section rank only when its own kind matched what was typed", () => {
    const games: Want = { kind: "scope", scope: "games" };
    const hit = (kind: PictureHit["kind"], title: string): PictureHit => ({ id: title, title, subtitle: null, imageUrl: `https://x/${title}`, thumbUrl: null, source: kind === "game" ? "igdb" : "wikidata", kind });
    assert.equal(sectionWant({ typed: "борщ", scope: "all", want: games }, [hit("thing", "борщ"), hit("game", "Soup Shooter")]), null);
    assert.deepEqual(sectionWant({ typed: "Celeste", scope: "all", want: games }, [hit("game", "Celeste"), hit("thing", "Celeste")]), games);
    // The games filter itself, and a kind of thing, stay as they were.
    assert.deepEqual(sectionWant({ typed: "борщ", scope: "games", want: games }, [hit("thing", "борщ")]), games);
    assert.deepEqual(sectionWant({ typed: "борщ", scope: "all", want: { kind: "type", type: "food" } }, []), { kind: "type", type: "food" });
  });

  it("puts a person after a thing that matches as well, but not on a board of people, music or sport", () => {
    const person: PictureHit = { id: "tmdb:1", title: "Borsch", subtitle: "Acting", imageUrl: "https://x/p", thumbUrl: null, source: "tmdb", kind: "person" };
    const thing: PictureHit = { id: "Q1", title: "Borsch", subtitle: "soup", imageUrl: "https://x/t", thumbUrl: null, source: "wikidata", kind: "thing" };
    const order = (want: Want | null) => mergeHits("Borsch", [[person], [thing]], "all", rankFor({ typed: "Borsch", scope: "all", want }), scoreFor({ typed: "Borsch", scope: "all", want })).map((one) => one.kind);
    assert.deepEqual(order(null), ["thing", "person"]);
    assert.deepEqual(order({ kind: "general" }), ["thing", "person"]);
    assert.deepEqual(order({ kind: "scope", scope: "people" }), ["person", "thing"]);
    assert.deepEqual(order({ kind: "type", type: "sport" })[0], "thing", "Wikidata's things fit sport first, as before");
    // A person matching better still comes first.
    assert.deepEqual(mergeHits("Tom Hanks", [[{ ...person, title: "Tom Hanks" }], [{ ...thing, title: "Tom Hanks filmography" }]], "all", rankFor({ typed: "Tom Hanks", scope: "all" }), scoreFor({ typed: "Tom Hanks", scope: "all" })).map((one) => one.kind), ["person", "thing"]);
  });

  it("knows a plant by Wikidata's short description, and waits for it only in All, on a board that wants no other kind", () => {
    for (const about of ["genus of plants", "species of flowering plant in the family of Asteraceae", "род растений семейства Розовые", "род деревьев и кустарников семейства Буковые", "рід рослин", "especie de planta", "genre de plantes", "Pflanzengattung", "gatunek roślin"]) assert.ok(isPlantAbout(about), about);
    for (const about of ["power plant in Ohio", "species of big cat", "2016 film", "female given name", "вид хищных млекопитающих", "", undefined]) assert.equal(isPlantAbout(about), false, String(about));
    const both = ["wikidata", "inaturalist"] as const;
    assert.equal(plantsStillComing({ scope: "all" }, both, true), true);
    assert.equal(plantsStillComing({ scope: "all" }, both, false), false);
    assert.equal(plantsStillComing({ scope: "all" }, ["inaturalist"], true), false, "Wikidata's rose is there");
    assert.equal(plantsStillComing({ scope: "all", want: { kind: "scope", scope: "games" } }, both, true), false);
    assert.equal(plantsStillComing({ scope: "games" }, both, true), false);
  });

  it("takes a kind word at the end as a hint for the second attempt only", () => {
    assert.equal(trimmedTail("борщ блюдо"), "борщ");
    assert.deepEqual(hintOf("борщ блюдо"), { kind: "type", type: "food" });
    assert.deepEqual(hintOf("Dune film"), { kind: "scope", scope: "film_tv" });
    assert.deepEqual(hintOf("лиса животное"), { kind: "scope", scope: "animals" });
    assert.equal(hintOf("Игра престолов"), null);
    assert.equal(hintOf("борщ"), null);
    assert.equal(trimmedTail("Игра престолов"), null);
  });
});

/** What iNaturalist and Wikidata answered in the Animals section on 23.12.2026, six hits each. */
const animals = JSON.parse(readFileSync(join(__dirname, "..", "..", "test", "picture-animals-cases.json"), "utf-8")) as (Case & { lang: string })[];

describe("the order of an Animals search (23.12.2026)", () => {
  const input = (q: string, language: string) => ({ typed: q, scope: "animals" as const, want: builtInWant("animals"), language });
  const shown = (one: Case & { lang: string }) => {
    const chosen = one.parts.find((part) => part.source === "wikidata")?.chosen ?? null;
    return mergeHits(one.q, one.parts.map((part) => part.hits), "animals", rankFor(input(one.q, one.lang), chosen), scoreFor(input(one.q, one.lang), chosen)) as Described[];
  };

  it("begins with iNaturalist's animals, then Wikidata's, and ends with their namesakes: 17 animals in three languages", () => {
    assert.equal(animals.length, 51);
    for (const one of animals) {
      const order = shown(one).map((hit) => (hit.source === "inaturalist" ? 0 : hit.stray ? 2 : 1));
      assert.equal(order[0], 0, `${one.lang} ${one.q}`);
      assert.deepEqual(order, [...order].sort(), `${one.lang} ${one.q}`);
    }
  });

  it("puts a match by the name shown before one by a part of another name", () => {
    const first = (q: string, lang: string) => shown(animals.find((one) => one.q === q && one.lang === lang)!)[0]?.title;
    assert.equal(first("Penguin", "en"), "Banded Penguins", "not the fruit flies iNaturalist finds by \"Penguin Fruitflies\"");
    assert.equal(first("Brown bear", "en"), "Brown Bear");
    assert.equal(first("Kingfisher", "en"), "Large Crested Kingfishers");
    assert.equal(first("Cat", "en"), "Domestic Cat", "the whole other name counts as the name");
  });

  it("puts the animals the word names before those it only stands beside, or begins (25.12.2026)", () => {
    const titles = (q: string, lang: string, count: number) => shown(animals.find((one) => one.q === q && one.lang === lang)!).slice(0, count).map((hit) => hit.title);
    assert.deepEqual(titles("Elephant", "en", 4), ["African Elephants", "African Savanna Elephant", "Elephant Weevil", "Elephant Hawkmoth"]);
    assert.deepEqual(titles("Слон", "ru", 6), ["Африканские слоны", "Саванный слон", "Морские слоны", "Северный морской слон", "Слоники-листогрызы", "Слоники листовые"]);
    assert.equal(titles("Дельфин", "ru", 6)[5], "Дельфиновые чайки", "gulls first before");
    assert.equal(titles("Лиса", "ru", 1)[0], "Обыкновенная лисица", "found by its other name, before a fish called a fox");
    assert.deepEqual(titles("Dog", "en", 3), ["Domestic Dog", "Wolves and Dogs", "Coyote"], "cicadas and ticks after");
  });

  it("reads where a language puts the animal in its name", () => {
    const order = (q: string, language: string, names: string[]) => {
      const hits = names.map((title): PictureHit => ({ id: title, title, subtitle: null, imageUrl: `https://x/${title}`, thumbUrl: null, source: "inaturalist", kind: "animal" }));
      return mergeHits(q, [hits], "animals", rankFor(input(q, language)), scoreFor(input(q, language))).map((hit) => hit.title);
    };
    assert.deepEqual(order("Hedgehog", "en", ["Hedgehog Slug", "Hedgehog Gall Wasp", "West European Hedgehog"]), ["West European Hedgehog", "Hedgehog Slug", "Hedgehog Gall Wasp"]);
    assert.deepEqual(order("Bär", "de", ["Bärtierchen", "Braunbär"]), ["Braunbär", "Bärtierchen"], "one word in German");
    assert.deepEqual(order("クマ", "ja", ["クマバチ属", "クマ属", "ツキノワグマ", "ヒグマ", "アメリカクマ"]).slice(0, 2), ["クマ属", "アメリカクマ"], "a genus is the animal with one more letter");
    assert.deepEqual(order("Oso", "es", ["Pez oso", "Hormiga de oso negro", "Oso pardo"]), ["Pez oso", "Oso pardo", "Hormiga de oso negro"], "first or last");
    assert.deepEqual(order("Лиса", "ru", ["Рыба-лиса", "Полярная лиса"]), ["Полярная лиса", "Рыба-лиса"]);
    assert.deepEqual(order("Elephant", "ru", ["Elephant Weevil", "African Elephant"]), ["African Elephant", "Elephant Weevil"], "English typed on a Russian phone");
  });

  it("leaves out what is no animal once the animals fill a screen, and on further pages", () => {
    const hits = (animalsFound: number, strays: number) => [
      ...Array.from({ length: animalsFound }, (_, at) => ({ id: `a${at}` })),
      ...Array.from({ length: strays }, (_, at) => ({ id: `s${at}`, stray: true })),
    ] as unknown as Described[];
    assert.equal(withoutStrays(hits(ANIMALS_ENOUGH, 3), 1).length, ANIMALS_ENOUGH);
    assert.equal(withoutStrays(hits(ANIMALS_ENOUGH - 1, 3), 1).length, ANIMALS_ENOUGH + 2, "a few animals: the rest stays below");
    assert.equal(withoutStrays(hits(1, 3), 2).length, 1);
  });

  it("knows an animal by its class or, where Wikidata classes only a common name, by its description", () => {
    const facts = (classes: number[], about: string): EntityFacts => ({ id: "Q1", classes, supers: [], jobs: [], performers: [], sitelinks: 1, names: ["x"], about, pictured: true, ids: {} });
    const TAXON = 16521;
    const COMMON_NAME = 55983715;
    assert.equal(isAnimal(facts([TAXON], "species of mammal")), true);
    assert.equal(isAnimal(facts([TAXON], "species of plant, commonly used as a stimulant")), false);
    assert.equal(isAnimal(facts([COMMON_NAME], "small domesticated carnivorous mammal")), true);
    assert.equal(isAnimal(facts([515], "town in Tasmania, Australia")), false);
    assert.equal(isAnimal(facts([11424], "2022 film about a dog and other animals")), false, "a film about animals is a film");
  });
});
