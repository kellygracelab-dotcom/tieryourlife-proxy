/**
 * Staff's marks on a published list and the order of Popular (Marketing's decision 17.12.2026,
 * `_coordination/marketing-feed-curation-2026-12-17/DECISION.md`; the Designer's BRIEF v2 in
 * `_coordination/designer-feed-admin-2026-12-17/`). Fields of `publishedLists/{id}`, written by staff or the
 * daily score and never by a publication, so an Update or a republish keeps them and they never move the
 * list's `revision`:
 *
 * - `offNew: true` «Remove from New»: not in `?fresh=1`; everywhere else as before. Staff.
 * - `offHome: true` «Keep off the home page»: not in New, not on the feed's top, not in the Community feed
 *   without a filter (and so not on the website's first screen); still in its section, topic, search,
 *   Following, its author's profile and by its link. Nothing on the list says so. Staff, at approval or later.
 * - `staffPick: true` «Staff pick»: a chip everybody sees, the first place among equals in Popular. A person's
 *   list only, never one kept off the home page. Staff.
 * - `houseShelf: 1–9999`: a house list's place among the house's equals in Popular, hidden. The owner (Marketing's number).
 * - `popularScore`, `popularPlace`, `popularKey`: the daily score (src/popularScore.ts) and the order Popular reads.
 */

import { EDITORIAL_UID } from "./editorial";
import { FRESH_MIN_CARDS, FRESH_MIN_PREVIEWS, FRESH_PICTURE_SHARE } from "./freshRow";

export const SHELF_MAX = 9999;

/** Points: each person who took the list, each published ranking of it, each 20 openings up to 3. */
export const SCORE_TOOK = 3;
export const SCORE_RANKING = 5;
export const SCORE_OPENINGS_PER_POINT = 20;
export const SCORE_OPENINGS_MAX = 3;
/** The days a score counts, ending with the last whole UTC day. */
export const SCORE_DAYS = 30;

export interface Marked {
  authorUid?: string;
  offNew?: boolean;
  offHome?: boolean;
  staffPick?: boolean;
  houseShelf?: number;
}

export const isHouse = (list: Pick<Marked, "authorUid">): boolean => list.authorUid === EDITORIAL_UID;

/** The score from a list's last SCORE_DAYS days. */
export function scoreOf(days: { opened: number; took: number; rankings: number }): number {
  return SCORE_TOOK * days.took + SCORE_RANKING * days.rankings + Math.min(SCORE_OPENINGS_MAX, Math.floor(days.opened / SCORE_OPENINGS_PER_POINT));
}

export interface Showcase {
  items?: unknown[];
  coverImageUrl?: string | null;
  previewImages?: string[];
}

const isWebPicture = (value: unknown): boolean => typeof value === "string" && value.startsWith("https://");

/** Whether a list looks like a shop window, by New's numbers: 8 cards, 80% with a picture, a cover or 4 collage pictures. */
export function looksLikeShowcase(list: Showcase): boolean {
  const items = Array.isArray(list.items) ? list.items : [];
  if (items.length < FRESH_MIN_CARDS) return false;
  const pictured = items.filter((item) => isWebPicture((item as { imageUrl?: unknown } | null)?.imageUrl)).length;
  if (pictured < FRESH_PICTURE_SHARE * items.length) return false;
  return isWebPicture(list.coverImageUrl) || (list.previewImages ?? []).filter(isWebPicture).length >= FRESH_MIN_PREVIEWS;
}

/**
 * Among equal scores: a Staff pick (3), a house list with a shelf (2), a list that looks like a shop window (1),
 * the rest (0). A Staff pick on a house list or a list kept off the home page does not count.
 */
export function tieGroupOf(list: Marked & Showcase): 0 | 1 | 2 | 3 {
  if (list.staffPick === true && !isHouse(list) && list.offHome !== true) return 3;
  if (isHouse(list) && validShelf(list.houseShelf)) return 2;
  return looksLikeShowcase(list) ? 1 : 0;
}

export function validShelf(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= SHELF_MAX;
}

const pad = (n: number, width: number) => String(Math.max(0, Math.floor(n))).padStart(width, "0");

/**
 * The order of Popular as one string, the greatest first: the score, then the tie group, then a lower shelf,
 * then the newer first publication (never an edit). Fixed widths, so strings order as the numbers do.
 */
export function popularKeyOf(score: number, list: Marked & Showcase, publishedAtMs: number): string {
  const group = tieGroupOf(list);
  const shelf = group === 2 ? SHELF_MAX + 1 - (list.houseShelf as number) : 0;
  return `${pad(Math.min(score, 99_999_999), 8)}.${group}.${pad(shelf, 5)}.${pad(publishedAtMs / 1000, 11)}`;
}

/** The score a stored key starts with, or 0. */
export function scoreOfKey(key: unknown): number {
  return typeof key === "string" && /^\d{8}\./.test(key) ? Number(key.slice(0, 8)) : 0;
}

// ---------------------------------------------------------------- words of adult topics

export type AdultTopic = "alcohol" | "tobacco" | "drugs" | "gambling";

/**
 * Whole words (any case) that suggest a list is about an adult topic, in the app's languages. A hint for the
 * moderator, never a decision; energy drinks are not in it (Marketing, 17.12.2026). Words that mean something
 * else too are left out (Polish «ale», «droga», «wina»; «вина», guilt; «азарт», «ставки»; «sake», «slots», the surname Kumar). Scripts without
 * spaces (Japanese) are matched as parts of the text.
 */
const WORDS: Record<AdultTopic, string[]> = {
  alcohol: [
    "alcohol", "alcoholic", "booze", "beer", "beers", "lager", "ipa", "stout", "brewery", "breweries", "wine", "wines", "champagne", "prosecco",
    "vodka", "whisky", "whiskey", "whiskies", "bourbon", "scotch", "rum", "gin", "tequila", "mezcal", "brandy", "cognac", "liqueur", "liqueurs", "liquor",
    "absinthe", "cider", "mead", "vermouth", "cocktail", "cocktails", "martini", "mojito", "sangria",
    "пиво", "пива", "піва", "пивко", "пивце", "пивний", "пивные", "пивной", "пивні", "вино", "горілка", "горілки", "водка", "водки", "віскі", "виски", "ром",
    "джин", "текіла", "текила", "коньяк", "бренді", "бренди", "лікер", "лікери", "ликер", "ликеры", "сидр", "шампанське", "шампанское", "коктейль",
    "коктейлі", "коктейли", "алкоголь", "алкогольні", "алкогольные", "алкогольний", "алкогольный", "наливка", "наливки", "самогон", "медовуха",
    "bier", "biere", "wein", "weine", "schnaps", "sekt", "cerveza", "cervezas", "vino", "vinos", "bière", "bières", "vin", "vins", "piwo", "piwa", "wódka",
    "wodka", "wino", "cerveja", "cervejas", "vinho", "vinhos", "cachaça", "bira", "biralar", "şarap", "rakı", "بيرة", "نبيذ", "كحول",
  ],
  tobacco: [
    "tobacco", "cigarette", "cigarettes", "cigar", "cigars", "vape", "vapes", "vaping", "nicotine", "hookah", "shisha", "snus", "juul",
    "тютюн", "табак", "сигарета", "сигарети", "сигареты", "сигара", "сигари", "сигары", "вейп", "вейпи", "вейпы", "нікотин", "никотин", "кальян", "кальяни", "кальяны",
    "zigarette", "zigaretten", "zigarre", "tabak", "cigarrillo", "cigarrillos", "tabaco", "papieros", "papierosy", "cigarro", "cigarros", "sigara", "nargile", "تبغ", "سجائر",
  ],
  drugs: [
    "drug", "drugs", "cannabis", "marijuana", "cocaine", "heroin", "lsd", "mdma", "ecstasy", "psychedelic", "psychedelics", "narcotic", "narcotics", "opium", "ketamine",
    "наркотик", "наркотики", "наркотиків", "наркотиков", "канабіс", "каннабис", "марихуана", "марихуани", "кокаїн", "кокаин", "героїн", "героин", "мефедрон",
    "droge", "drogen", "drogas", "drogue", "drogues", "narkotyki", "uyuşturucu", "مخدرات",
  ],
  gambling: [
    "gambling", "casino", "casinos", "poker", "betting", "roulette", "blackjack", "bookmaker", "bookmakers",
    "азартні", "азартные", "казино", "покер", "рулетка", "букмекер", "букмекери", "букмекеры",
    "glücksspiel", "apuestas", "apuesta", "casinò", "kasyno", "apostas", "bahis", "قمار",
  ],
};
const SPACELESS: Record<AdultTopic, string[]> = {
  alcohol: ["ビール", "ワイン", "日本酒", "焼酎", "ウイスキー", "お酒"],
  tobacco: ["タバコ", "煙草"],
  drugs: ["大麻", "麻薬"],
  gambling: ["ギャンブル", "カジノ", "パチンコ"],
};
const INDEX = new Map<string, AdultTopic>();
for (const [topic, words] of Object.entries(WORDS) as [AdultTopic, string[]][]) for (const word of words) INDEX.set(word, topic);

export interface AdultHint {
  topic: AdultTopic;
  word: string;
}

/** The first adult topic the [texts] name, or null. Each text is the list's title, a card's title or its topic's name. */
export function adultHintOf(texts: readonly unknown[]): AdultHint | null {
  for (const text of texts) {
    if (typeof text !== "string" || text === "") continue;
    const lower = text.toLocaleLowerCase();
    for (const token of lower.split(/[^\p{L}\p{N}]+/u)) {
      const topic = INDEX.get(token);
      if (topic !== undefined) return { topic, word: token };
    }
    for (const [topic, words] of Object.entries(SPACELESS) as [AdultTopic, string[]][]) {
      const word = words.find((one) => lower.includes(one));
      if (word !== undefined) return { topic, word };
    }
  }
  return null;
}

/** The texts of a list a hint looks at. */
export function hintTextsOf(list: { title?: unknown; topicName?: unknown; items?: unknown[] }): unknown[] {
  return [list.title, list.topicName, ...(Array.isArray(list.items) ? list.items.map((item) => (item as { title?: unknown } | null)?.title) : [])];
}

export type MarkProblem = "body" | "offNew" | "offHome" | "staffPick" | "houseShelf";

export interface MarkChange {
  offNew?: boolean;
  offHome?: boolean;
  staffPick?: boolean;
  /** null: none. */
  houseShelf?: number | null;
}

/** What staff sent for one list, or what is wrong with it. */
export function readMarkBody(body: unknown): MarkChange | { invalid: MarkProblem } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { invalid: "body" };
  const sent = body as Record<string, unknown>;
  const change: MarkChange = {};
  for (const name of ["offNew", "offHome", "staffPick"] as const) {
    if (!(name in sent)) continue;
    if (typeof sent[name] !== "boolean") return { invalid: name };
    change[name] = sent[name] as boolean;
  }
  if ("houseShelf" in sent) {
    if (sent.houseShelf !== null && !validShelf(sent.houseShelf)) return { invalid: "houseShelf" };
    change.houseShelf = sent.houseShelf as number | null;
  }
  if (Object.keys(change).length === 0) return { invalid: "body" };
  return change;
}

export type MarkRefusal = "HOUSE_LIST" | "NOT_HOUSE" | "OFF_HOME";

/**
 * The list's marks after [change], or why not: a Staff pick is for a person's list on the home page; a shelf
 * for a house list. Keeping a list off the home page takes its Staff pick away.
 */
export function marksAfter(list: Marked, change: MarkChange): { marks: Required<Pick<Marked, "offNew" | "offHome" | "staffPick">> & { houseShelf: number | null } } | { refused: MarkRefusal } {
  const offHome = change.offHome ?? list.offHome === true;
  let staffPick = change.staffPick ?? list.staffPick === true;
  if (change.staffPick === true && isHouse(list)) return { refused: "HOUSE_LIST" };
  if (change.staffPick === true && offHome) return { refused: "OFF_HOME" };
  if (offHome) staffPick = false;
  if (change.houseShelf !== undefined && change.houseShelf !== null && !isHouse(list)) return { refused: "NOT_HOUSE" };
  const houseShelf = change.houseShelf !== undefined ? change.houseShelf : validShelf(list.houseShelf) ? list.houseShelf : null;
  return { marks: { offNew: change.offNew ?? list.offNew === true, offHome, staffPick, houseShelf } };
}
