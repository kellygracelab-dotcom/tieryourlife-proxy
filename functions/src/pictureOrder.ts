/**
 * The order a picture search's hits are shown in, as one pure function the search and its tests share
 * (moved from `pictureSearch.ts`, 25.11.2026). What a list wants ranks first (`pictureIntent.ts`), then how
 * well a title or other name matches what was typed, then each catalogue's own order.
 *
 * 25.11.2026 (Coordinator, from Danylo: "борщ блюдо" with the All filter showed two artists on top):
 * - searched with the All filter on a board of a catalogue's section, the section ranks only when its own
 *   kind matched what was typed: borscht on a games board is no game, so nothing is put below games;
 * - of hits matching equally, people come after things, unless the board is of people, music or sport.
 */

import { entityKey, type Chosen } from "./pictureEntity";
import { wantRank, wantScore, type Described, type Want } from "./pictureIntent";
import { hitScore, matchScore, OWN_KINDS, type PictureHit, type PictureScope, type PictureSource } from "./pictureSources";
import { wordsOf } from "./search";

export interface OrderInput {
  typed: string;
  scope: PictureScope;
  want?: Want | null;
  /** The language the names are in; English when not said. */
  language?: string;
}

/**
 * What the board's section says about [hits] searched with [input]. With the All filter, a catalogue's
 * section speaks only when its own kind is among the hits by the name typed; otherwise nothing.
 */
export function sectionWant(input: OrderInput, hits: readonly PictureHit[]): Want | null {
  const want = input.want ?? null;
  if (input.scope !== "all" || want?.kind !== "scope") return want;
  const own = OWN_KINDS[want.scope] ?? [];
  return hits.some((hit) => own.includes(hit.kind) && hitScore(hit, input.typed) < 3) ? want : null;
}

/** What the hits are ranked for: the list's want, or, where it says nothing, what its chosen item implies. */
function rankingWant(want: Want | null, chosen: Chosen | null): Want | null {
  return want === null && chosen?.implied ? { kind: "type", type: chosen.implied } : want;
}

/**
 * How a search ranks hits for what its list wants. The [chosen] item's pictures come before all: its
 * catalogue's first, then its own from Commons (stage 2).
 */
export function rankFor(input: OrderInput, chosen: Chosen | null = null, plants: ReadonlyMap<string, number> = new Map()): (hit: PictureHit) => number {
  const want = rankingWant(input.want ?? null, chosen);
  const keys = new Set(chosen?.keys ?? []);
  // The item's own Wikidata picture comes first where it shows a kind, or where nothing else does ("all"):
  // an animals list keeps iNaturalist's "Octopus" above Wikidata's "Octopoda".
  const lifted = (hit: PictureHit) => hit.source !== "wikidata" || hit.kind !== "thing" || input.scope === "all";
  return (hit) => (keys.has(entityKey(hit)) && lifted(hit) ? (hit.source === "wikidata" ? -1 : -2) : plants.has(hit.id) ? -0.9 + plants.get(hit.id)! / 100 : wantRank(hit, input.scope, want) + ((hit as Described).stray ? 1 : 0));
}

/** Whether a person ranks after a thing that matches as well: everywhere but on a board of people, music or sport. */
function personLater(hit: PictureHit, want: Want | null): boolean {
  if (hit.kind !== "person" && hit.kind !== "artist") return false;
  if (want?.kind === "scope" && (want.scope === "people" || want.scope === "music")) return false;
  return !(want?.kind === "type" && want.type === "sport");
}

/** Languages whose names end with the animal: "African Elephant", "Afrikanischer Elefant". In the others it stands first or last: "Слон африканский", "Африканский слон". */
const ANIMAL_LAST = new Set(["en", "de", "nl", "sv", "da", "nb", "no", "fi", "hu", "tr", "az", "kk", "hi", "ja", "ko", "zh"]);
/** Languages that write a name as one word: "Braunbär", "アフリカゾウ". */
const ONE_WORD = new Set(["de", "nl", "sv", "da", "nb", "no", "fi", "ja", "ko", "zh"]);

/** The language of the names a search finds: English typed on a Russian phone finds English names. */
function namesLanguage(input: OrderInput): string {
  const language = (input.language ?? "en").split("-")[0]!;
  return ["ru", "uk", "be", "bg", "sr", "mk"].includes(language) && !/\p{Script=Cyrillic}/u.test(input.typed) ? "en" : language;
}

/** Whether [held] is the typed [word], or its plural: "elephants", "foxes", "пингвины". */
function isWord(held: string, word: string): boolean {
  return held === word || (word.length > 2 && held.startsWith(word) && (held.length === word.length + 1 || held === `${word}es`));
}

/** Where the typed words stand in an animal's name: they are the animal itself, they are whole words beside it, or neither. */
function placeIn(name: string, typed: string, language: string): "animal" | "beside" | null {
  const wanted = wordsOf(typed);
  // Japanese and Chinese write a genus as the animal and one more letter: "クマ属" are bears.
  const all = wordsOf(language === "ja" || language === "zh" ? name.replace(/[属屬科目]$/u, "") : name);
  if (wanted.length === 0 || all.length === 0) return null;
  const same = (words: readonly string[]) => words.length === wanted.length && wanted.every((word) => words.some((held) => isWord(held, word)));
  const last = all.slice(-wanted.length);
  if (ANIMAL_LAST.has(language)) {
    if (same(last)) return "animal";
    if (ONE_WORD.has(language) && wanted.length === 1 && wanted[0]!.length > 1 && last[0]!.endsWith(wanted[0]!)) return "animal";
  } else {
    // "Рыба-лиса" is a fish and "Орёл-карлик" an eagle: of a hyphened word, its first part.
    const heads = name.split(/\s+/).flatMap((word) => wordsOf(word).slice(0, 1));
    if (same(heads.slice(0, wanted.length)) || same(heads.slice(-wanted.length))) return "animal";
  }
  return wanted.every((word) => all.some((held) => isWord(held, word))) ? "beside" : null;
}

/**
 * How an animals search's hit matches what was typed, lower first (25.12.2026). The animal called so; then
 * the animals the word names, "African Elephant" before "Elephant Weevil"; then those another name of theirs
 * names; then a name with the word beside another animal; then words that only begin so ("Elephantulus"),
 * and other names that hold it. Before, "Elephant" began with a weevil and "Dolphin" in Russian with gulls.
 */
function animalScore(hit: PictureHit, typed: string, language: string): number {
  const title = matchScore(hit.title, typed);
  const alias = hit.alias ? matchScore(hit.alias, typed) : 3;
  const place = placeIn(hit.title, typed, language);
  if (title === 0 || (alias === 0 && place === "animal")) return 0;
  if (place === "animal") return 1;
  if (alias === 0) return 1.25;
  if (hit.alias && placeIn(hit.alias, typed, language) === "animal") return 1.5;
  if (place === "beside") return 2;
  return Math.min(title, alias) < 3 ? 2.5 : 3;
}

/**
 * An animals search without the pubs, villages and teams of the same name (25.12.2026): "Видра" in
 * Ukrainian showed six otters, then villages. They stay only where a first page has nothing else.
 */
export function withoutStrays<T extends PictureHit>(hits: readonly T[], page: number): T[] {
  const animals = hits.filter((hit) => !(hit as Described).stray);
  return page > 1 || animals.length > 0 ? animals : [...hits];
}

/** The animal itself, by its name or another name of its: see `animalScore`. */
const NAMED = 1.5;
/** Called so by the name shown, or by the whole of another. */
const CALLED_SO = 1.25;

/**
 * What a quick animals search shows of what iNaturalist has so far (25.12.2026). [taxa] is all it found, in
 * its order; [ready] has pictures, the rest is still coming and will stand below what is shown. So null, to
 * wait, unless the animal that would come first is ready; and while another the word names is coming, those
 * named alone: three hedgehogs once came below a slug, wasps and fish.
 */
export function animalsSoFar(input: OrderInput, taxa: readonly PictureHit[], ready: ReadonlySet<string>): Set<string> | null {
  const language = namesLanguage(input);
  const scored = taxa.map((hit) => ({ id: hit.id, score: animalScore(hit, input.typed, language) }));
  const best = scored.reduce<{ id: string; score: number } | null>((first, one) => (first === null || one.score < first.score ? one : first), null);
  if (best === null || best.score > NAMED || !ready.has(best.id)) return null;
  const named = scored.filter((one) => one.score <= NAMED).map((one) => one.id);
  return named.every((id) => ready.has(id)) ? new Set(ready) : new Set(named.filter((id) => ready.has(id)));
}

/** How a hit stands among those of its rank, lower first: its match, then a person after a thing. */
export function scoreFor(input: OrderInput, chosen: Chosen | null = null): (hit: PictureHit) => number {
  const want = rankingWant(input.want ?? null, chosen);
  const language = namesLanguage(input);
  const match = input.scope === "animals" ? (hit: PictureHit, typed: string) => animalScore(hit, typed, language) : hitScore;
  return (hit) => wantScore(hit, want, match(hit, input.typed)) * 2 + (personLater(hit, want) ? 1 : 0);
}

/** Wikidata's short descriptions of a plant's genus, species or family, in the languages most searches come in. */
const PLANT_ABOUT = new RegExp([
  "\\b(genus|species|family|tribe)\\b.*\\b(plants?|trees?)\\b",
  "(род|вид|семейство).*(растени|деревьев|кустарник)",
  "(рід|вид|родина).*(рослин|дерев)",
  "(género|especie|familia|gênero|espécie|família)\\b.*\\bplantas?\\b",
  "(genre|espèce|famille)\\b.*\\bplantes?\\b",
  "(genere|specie|famiglia)\\b.*\\bpiant[ae]\\b",
  "Pflanzen(gattung|art|familie)|(Gattung|Art|Familie)\\b.*Pflanze",
  "(rodzaj|gatunek|rodzina)\\b.*roślin",
].join("|"), "iu");

/** Whether a description says a plant: "genus of plants", "род растений"; a power plant is none. */
export function isPlantAbout(about: unknown): boolean {
  return typeof about === "string" && PLANT_ABOUT.test(about);
}

/** Whether the board leaves room for a plant: it wants nothing, anything, or nature. */
function openToPlants(want: Want | null): boolean {
  return want === null || want.kind === "general" || (want.kind === "scope" && want.scope === "animals");
}

const isPlant = (hit: PictureHit): boolean => hit.kind === "plant" || (hit.source === "wikidata" && hit.kind === "thing" && isPlantAbout(hit.subtitle));

/**
 * Whether what was typed names a plant first of all: the item chosen for it is one, or, with none chosen,
 * Wikidata's first is. [heard]: Wikidata's search said so before its whole answer came.
 */
export function namesPlant(input: Pick<OrderInput, "scope" | "want">, hits: readonly PictureHit[], chosen: Chosen | null, heard = false): boolean {
  if (input.scope !== "all" || !openToPlants(input.want ?? null)) return false;
  if (chosen !== null) {
    const keys = new Set(chosen.keys);
    return hits.some((hit) => keys.has(entityKey(hit)) && isPlant(hit));
  }
  const first = hits.find((hit) => hit.source === "wikidata");
  return first === undefined ? heard : isPlant(first);
}

/** Pictures of the plant itself an All search begins with. */
export const PLANTS_FIRST = 6;

/** What Wikidata calls the flower itself, where the species have items of their own: "common idea of a plant", "popular flower from Tulipa species". */
const FLOWER_ABOUT = /\b(plants?|flowers?|trees?|shrubs?|plantas?|flor(es)?|plantes?|fleurs?|piant[ae]|fior[ei])\b|растени|цвет(ок|ка|ы|ков)|рослин|квіт|pflanze|blume|roślin|kwiat/iu;
const NO_FLOWER = /\b(power|factory|industrial|treatment)\b/iu;

/** The plants of a search that names one, by id: [first] to begin with, each with its place, [itself] those of them that are that plant, not only called so. */
export interface Plants {
  first: Map<string, number>;
  itself: Set<string>;
}

/**
 * The hits an All search for a plant begins with (Coordinator and QA, 25.12.2026): "Tulip" showed one tulip,
 * then manga, a game and films. The plant chosen, the flower Wikidata calls by the very word, others of the
 * genus, then those only called so ("Guelder-rose"), each species once; not a roseroot, nor one a name in
 * another language brought. The rest of the search follows as before. [taxa]: all iNaturalist found, those
 * without a picture yet too, as they may tell the genus. Null when the word names no plant.
 */
export function plantsOf(input: OrderInput, hits: readonly PictureHit[], chosen: Chosen | null, heard = false, taxa: readonly PictureHit[] = []): Plants | null {
  if (!namesPlant(input, hits, chosen, heard)) return null;
  const language = namesLanguage(input);
  const keys = new Set(chosen?.keys ?? []);
  const called = (hit: PictureHit) => animalScore(hit, input.typed, language);
  const exactly = (hit: PictureHit) => matchScore(hit.title, input.typed) === 0 || (hit.alias !== undefined && matchScore(hit.alias, input.typed) === 0);
  const latinOf = (hit: PictureHit) => (hit.source === "inaturalist" ? hit.subtitle ?? hit.title : hit.title).toLowerCase();
  const genusOf = (hit: PictureHit) => latinOf(hit).split(" ")[0]!;
  const known = [...hits, ...taxa].filter(isPlant);
  const genera = new Set(known.filter((hit) => keys.has(entityKey(hit)) || (hit.source === "inaturalist" && exactly(hit))).map(genusOf));
  // "Orchid" is a family: no genus is it, and those called so are the orchids.
  const kin = known.some((hit) => hit.source === "inaturalist" && genera.has(genusOf(hit)));
  const flower = (hit: PictureHit) => hit.source === "wikidata" && hit.kind === "thing" && matchScore(hit.title, input.typed) === 0 && FLOWER_ABOUT.test(hit.subtitle ?? "") && !NO_FLOWER.test(hit.subtitle ?? "");
  const score = (hit: PictureHit) => {
    if (keys.has(entityKey(hit))) return 0;
    if (flower(hit)) return 0.5;
    if (!isPlant(hit)) return Infinity;
    return genera.has(genusOf(hit)) ? 1 : 2 + called(hit);
  };
  const taken = new Set<string>();
  const first = hits
    .map((hit, order) => ({ hit, order, score: score(hit) + (hit.source === "inaturalist" ? 0 : 0.1) }))
    .filter((one) => one.score <= 2.1 + CALLED_SO)
    .sort((left, right) => left.score - right.score || left.order - right.order)
    .filter(({ hit }) => {
      const name = latinOf(hit);
      return !taken.has(name) && taken.add(name);
    })
    .slice(0, PLANTS_FIRST);
  return { first: new Map(first.map(({ hit }, at) => [hit.id, at])), itself: new Set(first.filter((one) => !kin || one.score < 2).map(({ hit }) => hit.id)) };
}
