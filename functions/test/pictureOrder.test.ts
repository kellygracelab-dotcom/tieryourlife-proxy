import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { isAnimal, type Chosen, type EntityFacts } from "../src/pictureEntity";
import { builtInWant, hintOf, trimmedTail, type Described, type Want } from "../src/pictureIntent";
import { animalsSoFar, isPlantAbout, namesPlant, plantsOf, rankFor, scoreFor, sectionWant, withoutStrays } from "../src/pictureOrder";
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

  it("knows a plant by Wikidata's short description, and looks for it only in All, on a board that wants no other kind", () => {
    for (const about of ["genus of plants", "species of flowering plant in the family of Asteraceae", "род растений семейства Розовые", "род деревьев и кустарников семейства Буковые", "рід рослин", "especie de planta", "genre de plantes", "Pflanzengattung", "gatunek roślin"]) assert.ok(isPlantAbout(about), about);
    for (const about of ["power plant in Ohio", "species of big cat", "2016 film", "female given name", "вид хищных млекопитающих", "", undefined]) assert.equal(isPlantAbout(about), false, String(about));
    assert.equal(namesPlant({ scope: "all" }, [], null, true), true);
    assert.equal(namesPlant({ scope: "all" }, [], null, false), false);
    assert.equal(namesPlant({ scope: "all", want: { kind: "scope", scope: "games" } }, [], null, true), false);
    assert.equal(namesPlant({ scope: "games" }, [], null, true), false);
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

  it("shows of iNaturalist's animals so far only what stays above the ones still coming (25.12.2026)", () => {
    const soFar = (q: string, language: string, names: string[], waiting: string[]) => {
      const taxa = names.map((title): PictureHit => ({ id: title, title, subtitle: null, imageUrl: "", thumbUrl: null, source: "inaturalist", kind: "animal" }));
      const shown = animalsSoFar(input(q, language), taxa, new Set(names.filter((name) => !waiting.includes(name))));
      return shown && [...shown];
    };
    const hedgehogs = ["Hedgehog Slug", "Common Hedgehog", "Amur Hedgehog", "Hedgehog Gall Wasp", "Long-eared Hedgehog"];
    assert.deepEqual(soFar("Hedgehog", "en", hedgehogs, ["Amur Hedgehog"]), ["Common Hedgehog", "Long-eared Hedgehog"], "no slug above a hedgehog to come");
    assert.deepEqual(soFar("Hedgehog", "en", hedgehogs, ["Hedgehog Slug"])?.length, 4, "every hedgehog is there: the wasps too");
    assert.deepEqual(soFar("Brown bear", "en", ["Brown Bear", "Kodiak Brown Bear", "Brown Alder Case-bearer"], ["Kodiak Brown Bear"]), ["Brown Bear"], "one is enough");
    assert.equal(soFar("Brown bear", "en", ["Brown Bear", "Kodiak Brown Bear"], ["Brown Bear"]), null, "not without the bear itself");
    assert.equal(soFar("Видра", "uk", ["Видра", "Видра канадська"], ["Видра"]), null);
    assert.equal(soFar("Zzqx", "en", ["Something else"], []), null, "nothing called so");
    assert.equal(soFar("Zzqx", "en", [], []), null);
  });

  it("leaves out what is no animal wherever there is an animal, and on further pages", () => {
    const hits = (animalsFound: number, strays: number) => [
      ...Array.from({ length: animalsFound }, (_, at) => ({ id: `a${at}` })),
      ...Array.from({ length: strays }, (_, at) => ({ id: `s${at}`, stray: true })),
    ] as unknown as Described[];
    assert.equal(withoutStrays(hits(12, 3), 1).length, 12);
    assert.equal(withoutStrays(hits(1, 3), 1).length, 1, "a short answer, but an honest one");
    assert.equal(withoutStrays(hits(0, 3), 1).length, 3, "better than an empty screen");
    assert.equal(withoutStrays(hits(0, 3), 2).length, 0);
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

/** What the catalogues answered in All on 25.12.2026; `waiting`: iNaturalist's still without a picture at the quick answer. */
const plants = JSON.parse(readFileSync(join(__dirname, "..", "..", "test", "picture-plants-cases.json"), "utf-8")) as { q: string; lang: string; parts: { source: string; hits: PictureHit[]; chosen?: Chosen; waiting?: string[] }[] }[];

describe("a plant's name in All (25.12.2026)", () => {
  const of = (q: string) => {
    const one = plants.find((held) => held.q === q)!;
    const inaturalist = one.parts.find((part) => part.source === "inaturalist")!;
    return { one, taxa: inaturalist.hits, waiting: inaturalist.waiting ?? [], chosen: one.parts.find((part) => part.source === "wikidata")?.chosen ?? null };
  };
  const whole = (q: string, want: Want | null = null) => {
    const { one, chosen } = of(q);
    const input = { typed: q, scope: "all" as const, want, language: one.lang };
    const hits = one.parts.map((part) => part.hits);
    const found = plantsOf(input, hits.flat(), chosen);
    return { found, titles: mergeHits(q, hits, "all", rankFor(input, chosen, found?.first), scoreFor(input, chosen)).map((hit) => hit.title) };
  };
  /** A quick answer's plants while iNaturalist is late: [ready] of its taxa have pictures, Wikidata is there or not. */
  const quick = (q: string, ready: (hit: PictureHit) => boolean, wikidata: boolean) => {
    const { one, taxa, chosen } = of(q);
    const hits = one.parts.flatMap((part) => (part.source === "inaturalist" ? part.hits.filter(ready) : part.source === "wikidata" && !wikidata ? [] : part.hits));
    const { itself } = plantsOf({ typed: q, scope: "all", language: one.lang }, hits, wikidata ? chosen : null, true, taxa)!;
    return hits.filter((hit) => itself.has(hit.id)).map((hit) => hit.title);
  };

  it("begins with the plant itself, the flower Wikidata calls so and its genus, then those called so; the rest follows", () => {
    assert.deepEqual(whole("Rose").titles.slice(0, 6), ["Roses", "Rosa", "rose", "Sweet-brier", "Multiflora rose", "Shrubby Rock-roses"], "the garden rose above a rock-rose");
    assert.deepEqual(whole("Tulip").titles.slice(0, 6), ["Tulips", "Tulipa", "tulip", "Garden Tulip", "Wild Tulip", "Duc van Thol-Tulip"]);
    assert.ok(whole("Tulip").titles.includes("Tulip"), "the manga and the films are still there");
  });

  it("shows the plants that are ready, even one, and none that is only called so before them", () => {
    const { waiting } = of("Rose");
    // Both catalogues late, as on the site at 20:03 UTC: the genus is read from iNaturalist's names alone.
    assert.deepEqual(quick("Rose", (hit) => hit.title === "Sweet-brier" || hit.title === "Roseroots" || hit.title === "Guelder-rose", false), ["Sweet-brier"]);
    assert.deepEqual(quick("Rose", (hit) => !waiting.includes(hit.id), false), ["Roses", "Sweet-brier", "Multiflora rose"]);
    assert.deepEqual(quick("Rose", () => false, true).sort(), ["Rosa", "rose"], "Wikidata's alone");
    assert.deepEqual(quick("Rose", (hit) => hit.title === "Guelder-rose", false), [], "a guelder-rose would stand above the roses");
    assert.ok(quick("Tulip", () => false, true).length >= 4);
  });

  it("takes those called so for the plant where the word names a family", () => {
    const orchid = (title: string, latin: string): PictureHit => ({ id: title, title, subtitle: latin, imageUrl: "https://x/" + title, thumbUrl: null, source: "inaturalist", kind: "plant" });
    const found = plantsOf({ typed: "Orchid", scope: "all", language: "en" }, [orchid("Sun Orchids", "Thelymitra"), orchid("Orchid Trees", "Bauhinia")], null, true);
    assert.deepEqual([...found!.itself], ["Sun Orchids"]);
  });

  it("leaves a board that wants something else alone, and takes no power plant for a flower", () => {
    assert.equal(whole("Tulip", { kind: "scope", scope: "games" }).found, null);
    assert.equal(whole("Tulip", { kind: "general" }).found?.first.size, 6);
    const station: PictureHit = { id: "wikidata:Q1", title: "Rose", subtitle: "power plant in Ohio", imageUrl: "https://x/1", thumbUrl: null, source: "wikidata", kind: "thing" };
    assert.equal(plantsOf({ typed: "Rose", scope: "all" }, [{ ...station, id: "wikidata:Q2", subtitle: "genus of plants" }, station], null)?.first.has(station.id), false);
  });
});
