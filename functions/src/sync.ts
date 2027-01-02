/**
 * Rules for the copy of a board an account keeps. Pure, like `publishing.ts`:
 * `boards.ts` turns these decisions into Firestore writes. Not the published
 * snapshot: this is the board itself, pool and trash included, with the
 * identifiers that let a second device recognise a board it has seen.
 */

/**
 * Firestore's ceiling is a megabyte per document. A count of cards cannot
 * express weight: two hundred cards with long addresses outweigh a thousand short ones.
 */
import { readAttribution, type PictureAttribution } from "./pictureAttribution";
import { chosenPictures } from "./publishing";
import { createHash } from "node:crypto";
import { MAX_CREDIT_LENGTH } from "./pictureCredit";
import { originAfterWrite, sourceIndexAfterWrite, type OriginMetadata } from "./boardOrigin";
import { FOCUS_RANGE, readFocus, type CoverFocus } from "./coverFocus";
import type { CardNotes } from "./cardNotes";
export { MAX_CREDIT_LENGTH } from "./pictureCredit";

export const MAX_BOARD_BYTES = 700_000;
/** Live cards only; the trash has its own allowance on top, so emptying it is never what a save waits for. */
export const MAX_ITEMS_PER_BOARD = 2000;
export const MAX_TRASHED_ITEMS_PER_BOARD = 2000;
/** Nineteen ranked tiers and the pool. */
export const MAX_TIERS_PER_BOARD = 20;
/**
 * Someone with two hundred boards is not backing up a hobby any more. High
 * enough that nobody honest meets it, low enough that an account cannot be
 * turned into free storage.
 */
export const MAX_BOARDS_PER_ACCOUNT = 200;
export const MAX_TITLE_LENGTH = 80;
export const MAX_CAPTION_LENGTH = 60;
export const MAX_URL_LENGTH = 2000;
/** Long enough for any digest a device might use to stand for a board. */
export const MAX_FINGERPRINT_LENGTH = 128;
/** How many boards an index page names before the caller asks for more. */
export const BOARD_PAGE_SIZE = 100;

/**
 * Where a board came from, shown on the copy kept after a conflict: "from
 * Pixel 7" is the only thing that tells two versions of the same board apart.
 */
export const MAX_DEVICE_NAME_LENGTH = 40;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const DISPLAY_MODES = ["WRAP", "HORIZONTAL_SCROLL", "FLAT_RANKED"] as const;
const ITEM_SOURCES = ["MANUAL", "TMDB", "GENERATED"] as const;

export interface StoredTier {
  uid: string;
  position: number;
  label: string;
  caption: string | null;
  colorLight: string;
  colorDark: string;
  isPool: boolean;
}

export interface StoredItem {
  uid: string;
  /**
   * A picture of this person's own, kept in their account. The id is the
   * file's own name, which means the same thing on a second phone; the path
   * around it does not, so only this travels.
   */
  pictureId: string | null;
  /** The tier it sits in, by the tier's own uid rather than a row number. */
  tierUid: string;
  position: number;
  title: string;
  imageUrl: string | null;
  source: string;
  /** When it went to the trash, or null while it is on the board. */
  deletedAt: number | null;
  /** Who the picture's license asks to be named; absent when nobody, so a board without one is stored as it always was. */
  credit?: string;
  sourceIndex?: number;
  /** The picture's source and whom it names, as a search gave it (`pictureAttribution.ts`); absent when the client sent none. */
  attribution?: PictureAttribution;
  /** Which part of the card's picture shows (`coverFocus.ts`); absent for the default. */
  pictureFocus?: CoverFocus;
  /**
   * What the card is in a catalogue ("tmdb:movie:603"), as the search it was added from named it (02.01.2027):
   * the card's own, where `attribution` is its picture's. Outside the fingerprint and never published.
   */
  catalogueId?: string;
}

export interface StoredBoard extends OriginMetadata {
  /**
   * The device's own stand-in for these contents; opaque here, only handed
   * back. Lets a phone whose database returned from a system backup tell "the
   * same board twice" from "two afternoons", which a revision number cannot.
   */
  fingerprint: string | null;
  title: string;
  displayMode: string;
  category: string | null;
  coverImageUrl: string | null;
  /** The owner's own photograph as the whole cover, a file in their `users/{uid}/pictures/`; absent when there is none. */
  coverPictureId?: string;
  /** The pictures chosen for the cover collage, in their order; empty when the cards' art decides. */
  coverImageUrls: string[];
  /** Which part of the single cover (`coverImageUrl` or `coverPictureId`) shows (`coverFocus.ts`); absent for the centre. */
  coverFocus?: CoverFocus;
  authorName: string | null;
  publishedId: string | null;
  /**
   * The published list's revision this board was last sent at or found the same as (14.12.2026): the
   * `baseRevision` of its next Update, on whichever device it is opened. Absent when not known.
   */
  publishedRevision?: number;
  /** The topic the published list has, as its last answer said; absent for none or not known. */
  topicId?: string;
  /** When the whole board went to the trash, or null while it is in use. */
  deletedAt: number | null;
  tiers: StoredTier[];
  items: StoredItem[];
  /** A game of play mode under way on this board; absent when there is none. */
  play?: Play;
  /** The author publishes this board without their name; absent, rather than false, when they do not. */
  anonymous?: true;
  /**
   * The star (23.11.2026): when the owner added the board to their favourites, or null after they took it
   * out; absent on a board no device has starred since the field existed. Not an edit: outside the
   * fingerprint, it never makes a board look changed to publish.
   */
  favouritedAt?: number | null;
  /** When the star last changed, on the device that changed it: the later change wins. Present with `favouritedAt`. */
  favouriteChangedAt?: number;
}

/** A board's star as stored. */
export interface Favourite {
  favouritedAt: number | null;
  favouriteChangedAt: number;
}

/**
 * The games: Losers stay ("swiss"), King of the hill, Bracket, and since 15.11.2026 the smart game, which asks only
 * about cards that could still change tier and stays within Losers stay's duels. A client that does not know a kind
 * reads the board's game as none and sends it back as it came (Android 521 and 530 keep it as raw JSON).
 */
export const PLAY_KINDS = ["swiss", "hill", "bracket", "smart", "quick", "place", "edges"] as const;
export type PlayKind = (typeof PLAY_KINDS)[number];

/**
 * The kinds of 23.12.2026: Quick sort ("quick": a tier for each card, then duels inside the first), "place" (the new
 * cards into a ranked board) and "edges" (the cards at the tiers' edges). Each names its tiers in `into`.
 */
const INTO_KINDS: readonly PlayKind[] = ["quick", "place", "edges"];

/** A cloud game can contain every live card of a supported board. */
export const MIN_PLAY_CARDS = 2;
export const MAX_PLAY_CARDS = MAX_ITEMS_PER_BOARD;
/** Swiss rounds plus one refine round, each asking at most floor(n / 2) duels. */
export const MAX_PLAY_HISTORY = (32 - Math.clz32(MAX_PLAY_CARDS - 1) + 3) * Math.floor(MAX_PLAY_CARDS / 2);
const MAX_PLAY_SCOPE = 64;
/** Quick sort's tiers are its buttons: two to six. */
const MIN_QUICK_TIERS = 2;
const MAX_QUICK_TIERS = 6;
/** A card Quick sort was told to skip: it stays in Cards left. */
const QUICK_SKIP = -1;

/** A game nobody has touched for a month is not coming back; it stops travelling. */
export const PLAY_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** One answer: the two cards, by their place in `ids`, and which went on, or null for a skip. */
export type PlayOutcome = [number, number, number | null];

/**
 * A game as the engine needs it to resume anywhere: what kind, which cards in
 * which order, the seed, and every answer so far. See docs/play-mode-spec.md
 * in the app.
 */
export interface Play {
  kind: PlayKind;
  count: number;
  seed: number;
  refine: boolean;
  ids: string[];
  history: PlayOutcome[];
  /**
   * Quick sort only, and always there: the answers so far, one a card in the order the seed shuffles them: a place in
   * `into`, or -1 for a skip. Its duels start once every card has one.
   */
  sorted?: number[];
  round: number;
  startedAt: number;
  /**
   * The smart game, and always there: how many tiers it sorts the cards into, 1 to `count`, fixed when it
   * starts (the board's tiers then; `count` for a game kept in one tier), as the seed is, so a tier edited
   * mid-game or a board not yet synced cannot give two devices different next pairs. The kinds of 23.12.2026 have it
   * too, as many as `into` names. Absent for the other kinds.
   */
  tiers?: number;
  /** "edges" only, and always there: how many of `ids` are each `into` tier's, from the top. */
  groups?: number[];
  /** The tiers the cards were drawn from, by uid; absent when the game is over the whole board. */
  scope?: string[];
  /** The result goes back into the one tier it came from rather than across the board; only ever true. */
  keepTier?: true;
  /** "Place into" (23.12.2026): the tiers the result goes into, by uid from the top; absent for all of them. Never with `keepTier`. */
  into?: string[];
  /** The cards that do not reach the last `into` tier stay in Cards left; only ever true, and only with `into`. */
  leaveRest?: true;
}

const INT32_MIN = -(2 ** 31);
const INT32_MAX = 2 ** 31 - 1;

const isInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function playOutcome(value: unknown, count: number): PlayOutcome | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [first, second, winner] = value;
  if (!isInteger(first, 0, count - 1) || !isInteger(second, 0, count - 1) || first === second) return null;
  if (winner !== null && winner !== first && winner !== second) return null;
  return [first, second, winner];
}

/**
 * A game, read strictly: every field present and of its kind, the cards two
 * to the board's live-card limit with `count` saying as many, every answer naming
 * two different cards of them and a winner that is one of the two or nobody.
 * Anything else is no game at all, and the board is kept without it.
 */
export function readPlay(value: unknown): Play | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const kind = PLAY_KINDS.find((known) => known === source.kind);
  if (!kind || typeof source.refine !== "boolean") return null;
  if (!Array.isArray(source.ids) || source.ids.length < MIN_PLAY_CARDS || source.ids.length > MAX_PLAY_CARDS) return null;
  const ids = source.ids.map(uid);
  if (ids.some((id) => id === null) || new Set(ids).size !== ids.length) return null;
  if (!isInteger(source.count, MIN_PLAY_CARDS, MAX_PLAY_CARDS) || source.count !== ids.length) return null;
  if (!isInteger(source.seed, INT32_MIN, INT32_MAX)) return null;
  if (!isInteger(source.round, 0, MAX_PLAY_HISTORY)) return null;
  if (!isInteger(source.startedAt, 1, Number.MAX_SAFE_INTEGER)) return null;
  if (!Array.isArray(source.history) || source.history.length > MAX_PLAY_HISTORY) return null;
  const count = source.count;
  const history = source.history.map((one) => playOutcome(one, count));
  if (history.some((one) => one === null)) return null;
  const scope = playScope(source);
  if (scope === null) return null;
  const target = playTarget(source, kind);
  if (target === null) return null;
  // Required for the smart game; another kind's is not part of it and is left out, as any unknown key is.
  if (kind === "smart" && !isInteger(source.tiers, 1, count)) return null;
  const answers = kindAnswers(source, kind, count, history.length, target.into?.length ?? 0);
  if (answers === null) return null;
  return {
    kind,
    count,
    seed: source.seed,
    refine: source.refine,
    ids: ids as string[],
    history: history as PlayOutcome[],
    ...(answers.sorted === undefined ? {} : { sorted: answers.sorted }),
    round: source.round,
    startedAt: source.startedAt,
    ...(kind === "smart" || INTO_KINDS.includes(kind) ? { tiers: source.tiers as number } : {}),
    ...(answers.groups === undefined ? {} : { groups: answers.groups }),
    ...scope,
    ...target,
  };
}

/**
 * Where the result goes (23.12.2026): one to sixty-four distinct tier uids, or none for the whole board, which the
 * kinds of that day must name. `leaveRest` is an extra group cut below them, so only the older kinds, which cut the
 * cards into groups, have it, and only with `into`; a result kept in the tier it came from names no other. Null when
 * these are there and contradict each other: dropping one would put the cards elsewhere than the person chose.
 */
function playTarget(source: Record<string, unknown>, kind: PlayKind): Pick<Play, "into" | "leaveRest"> | null {
  const leaveRest = source.leaveRest === undefined || source.leaveRest === null || source.leaveRest === false ? false : source.leaveRest;
  if (typeof leaveRest !== "boolean") return null;
  if (source.into === undefined || source.into === null) return leaveRest || INTO_KINDS.includes(kind) ? null : {};
  if (!Array.isArray(source.into) || source.into.length < 1 || source.into.length > MAX_PLAY_SCOPE) return null;
  const tiers = source.into.map(uid);
  if (tiers.some((tier) => tier === null) || new Set(tiers).size !== tiers.length) return null;
  if (source.keepTier === true || (leaveRest && INTO_KINDS.includes(kind))) return null;
  return leaveRest ? { into: tiers as string[], leaveRest: true } : { into: tiers as string[] };
}

/**
 * What only the kinds of 23.12.2026 have, null when it is wrong; nothing for the older kinds. How many duels each
 * may ask, and that Quick sort's are inside the first tier, is the clients' engine (the shuffle is theirs): a game
 * refused here keeps the whole board from syncing.
 */
function kindAnswers(source: Record<string, unknown>, kind: PlayKind, count: number, duels: number, into: number): Pick<Play, "sorted" | "groups"> | null {
  if (!INTO_KINDS.includes(kind)) return {};
  if (source.tiers !== into || source.refine !== false || source.round !== 0) return null;
  if (kind === "quick") {
    const { sorted } = source;
    if (into < MIN_QUICK_TIERS || into > MAX_QUICK_TIERS) return null;
    if (!Array.isArray(sorted) || sorted.length > count || !sorted.every((one) => isInteger(one, QUICK_SKIP, into - 1))) return null;
    return duels > 0 && sorted.length < count ? null : { sorted: [...(sorted as number[])] };
  }
  // A ranked board: two tiers with cards in them, at least.
  if (into < 2) return null;
  // The new cards, one at least, then a typical card of each tier.
  if (kind === "place") return count > into ? {} : null;
  const { groups } = source;
  if (!Array.isArray(groups) || groups.length !== into || !groups.every((one) => isInteger(one, 1, count))) return null;
  return (groups as number[]).reduce((sum, one) => sum + one, 0) === count ? { groups: [...(groups as number[])] } : null;
}

/**
 * A game's scope, read as strictly as the rest: one to sixty-four distinct
 * tier uids, or none at all for the whole board. Keeping the result in its
 * tier only means something for a game drawn from exactly one tier, so it is
 * kept only then, and only as true. Null when the scope is there and wrong.
 */
function playScope(source: Record<string, unknown>): Pick<Play, "scope" | "keepTier"> | null {
  if (source.scope === undefined || source.scope === null) return {};
  if (!Array.isArray(source.scope) || source.scope.length < 1 || source.scope.length > MAX_PLAY_SCOPE) return null;
  const tiers = source.scope.map(uid);
  if (tiers.some((tier) => tier === null) || new Set(tiers).size !== tiers.length) return null;
  const scope = tiers as string[];
  return source.keepTier === true && scope.length === 1 ? { scope, keepTier: true } : { scope };
}

/**
 * Firestore keeps no array inside an array, so the answers are stored flat,
 * three numbers each, a skip's winner as -1; and with them when this
 * service last stored the game, which is what its month is counted from.
 */
export interface StoredPlay extends Omit<Play, "history"> {
  history: number[] | string;
  /** Internal only. The API always reads/writes the original outcome triples. */
  historyEncoding?: "u16le-v1";
  touchedAt: number;
}

/** A game kept, and when it was last written by this service. */
export interface KeptPlay {
  play: Play;
  touchedAt: number;
}

/** A game as stored, stamped with the server's own time of this write. */
export function playToDocument(play: Play, touchedAt: number): StoredPlay {
  if (play.history.length > 2000) {
    const bytes = Buffer.alloc(play.history.length * 6);
    play.history.forEach(([first, second, winner], at) => {
      bytes.writeUInt16LE(first, at * 6);
      bytes.writeUInt16LE(second, at * 6 + 2);
      bytes.writeUInt16LE(winner ?? 65535, at * 6 + 4);
    });
    return { ...play, history: bytes.toString("base64"), historyEncoding: "u16le-v1", touchedAt };
  }
  return {
    ...play,
    history: play.history.flatMap(([first, second, winner]) => [first, second, winner ?? -1]),
    touchedAt,
  };
}

/**
 * A stored game read back, or nothing when what is stored is not one any
 * more. One stored before the stamp existed counts from when it started.
 */
export function playFromDocument(stored: unknown): KeptPlay | null {
  if (typeof stored !== "object" || stored === null) return null;
  const { history: encoded, historyEncoding, touchedAt, ...rest } = stored as {
    history?: unknown; historyEncoding?: unknown; touchedAt?: unknown;
  };
  const history: unknown[] = [];
  if (historyEncoding === "u16le-v1" && typeof encoded === "string") {
    if (encoded.length > MAX_PLAY_HISTORY * 8) return null;
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.length % 6 !== 0 || bytes.toString("base64") !== encoded) return null;
    for (let at = 0; at < bytes.length; at += 6) {
      const winner = bytes.readUInt16LE(at + 4);
      history.push([bytes.readUInt16LE(at), bytes.readUInt16LE(at + 2), winner === 65535 ? null : winner]);
    }
  } else if (historyEncoding === undefined && Array.isArray(encoded)) {
    if (encoded.length % 3 !== 0 || encoded.length > MAX_PLAY_HISTORY * 3) return null;
    for (let at = 0; at < encoded.length; at += 3) {
      history.push([encoded[at], encoded[at + 1], encoded[at + 2] === -1 ? null : encoded[at + 2]]);
    }
  } else {
    return null;
  }
  const play = readPlay({ ...rest, history });
  if (play === null) return null;
  return { play, touchedAt: typeof touchedAt === "number" && Number.isFinite(touchedAt) ? touchedAt : play.startedAt };
}

/** A game still worth handing back: one written within the last month. */
export function livePlay(kept: KeptPlay | null, nowMs: number): Play | null {
  if (kept === null) return null;
  return nowMs - kept.touchedAt <= PLAY_LIFETIME_MS ? kept.play : null;
}

/** A game a client that leaves `play` out cannot have read: too large for it, or of a kind newer than it. */
function outlivesOmission(play: Play): boolean {
  return play.count > 64 || play.history.length > 2000 || INTO_KINDS.includes(play.kind);
}

/** Legacy clients can omit games they cannot decode; updated clients explicitly send null to finish one. */
export function playAfterWrite(source: Record<string, unknown>, previous: Play | null): Play | null {
  if (!Object.hasOwn(source, "play") && previous !== null && outlivesOmission(previous)) return previous;
  return readPlay(source.play);
}

/** A legacy writer's hash omits retained state. Make the full content visible to upgraded clients. */
export function preservedPlayFingerprint(
  source: Record<string, unknown>,
  board: StoredBoard,
  play: Play | null,
  /** The cards' texts after this write, and whether the writer left any of them out (`cardNotes.ts`). */
  { notes, retained: retainedNotes }: { notes: CardNotes; retained: boolean } = { notes: new Map(), retained: false },
): string | null {
  const preservedGame = !Object.hasOwn(source, "play") && play !== null && outlivesOmission(play);
  const metadata = ["origin", "takenFrom", "rankingChoice", "coverFocus"] as const;
  const sent = (source.items as Record<string, unknown>[] | undefined) ?? [];
  const sentItems = new Map(sent.map((item) => [item.uid, item.sourceIndex]));
  const sentFocus = new Map(sent.map((item) => [item.uid, JSON.stringify(item.pictureFocus ?? null)]));
  const retainedMetadata = metadata.some((key) => JSON.stringify(source[key] ?? null) !== JSON.stringify(board[key] ?? null)) ||
    board.items.some((item) => item.sourceIndex !== undefined && sentItems.get(item.uid) !== item.sourceIndex) ||
    board.items.some((item) => item.pictureFocus !== undefined && sentFocus.get(item.uid) !== JSON.stringify(item.pictureFocus));
  if (!preservedGame && !retainedMetadata && !retainedNotes) return board.fingerprint;
  // The star is no part of what the board shows: never in a fingerprint (23.11.2026).
  const { fingerprint: _opaque, play: _sent, favouritedAt: _star, favouriteChangedAt: _starChanged, ...content } = board;
  const texts = [...notes].map(([id, note]) => [id, note.text]).sort(([a], [b]) => (a < b ? -1 : 1));
  return `${preservedGame ? "game-v1" : "state-v1"}:${createHash("sha256").update(JSON.stringify({ ...content, play, ...(texts.length === 0 ? {} : { texts }) })).digest("hex")}`;
}

export type StoreRejection =
  | { reason: "not_signed_in" }
  | { reason: "too_many_boards" }
  | { reason: "too_large"; detail: string }
  | { reason: "invalid"; detail: string };

export type StoreDecision = { ok: true; board: StoredBoard } | { ok: false } & StoreRejection;

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  if (collapsed.length === 0) return null;
  return collapsed.slice(0, maxLength);
}

/**
 * A picture the account can still find later. A file on the old phone cannot
 * be one, so it is dropped rather than rejected -- the board comes back
 * without that card's art, which beats not coming back.
 */
function keepableImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.toLowerCase().startsWith("https://")) return null;
  return trimmed.length > MAX_URL_LENGTH ? null : trimmed;
}

/**
 * Only ever compared and used to address a file, so the check is that it could
 * be a file name at all. Anything with a slash or a dot leading somewhere is
 * refused outright: this string is concatenated into a storage path.
 */
function pictureId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 100) return null;
  return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : null;
}

function timestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
}

/**
 * Uids are made on the device and only ever compared, never parsed, so the
 * check is that one is present and small rather than that it is a UUID. A
 * board written by a future version with a different id scheme should still
 * come back.
 */
export function uid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 100 ? trimmed : null;
}

/** How a board is laid out. "RANKED" is what the first builds called the flat ranked list. */
export function displayModeOf(value: unknown): string {
  if (value === "RANKED") return "FLAT_RANKED";
  return DISPLAY_MODES.find((known) => known === value) ?? "WRAP";
}

export function cleanDeviceName(value: unknown): string | null {
  return cleanText(value, MAX_DEVICE_NAME_LENGTH);
}

export interface StoreInput {
  body: unknown;
  isAnonymous: boolean;
  /** How many boards the account already keeps, excluding the one being written. */
  boardsAlreadyKept: number;
  /** The server's time: a game cannot have started after it. */
  nowMs: number;
  /** The cover picture already kept for this board, if any. */
  storedCoverPictureId?: string | null;
  /** The cover focus already kept for this board, if any. */
  storedCoverFocus?: CoverFocus | null;
  /** Each stored card's picture focus, by the card's uid. */
  storedPictureFocus?: ReadonlyMap<string, CoverFocus>;
  storedOrigin?: OriginMetadata;
  storedSourceIndexes?: ReadonlyMap<string, number>;
  /** Each stored card's `catalogueId`, with the title it was kept under, by the card's uid. */
  storedCatalogueIds?: ReadonlyMap<string, { id: string; title: string }>;
  /** The star already kept for this board, if any. */
  storedFavourite?: Favourite | null;
  /** What this board knew of its published list: kept while a write leaves it out and names the same list. */
  storedPublication?: { publishedId: string | null; publishedRevision?: number; topicId?: string };
}

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * The star a write keeps (23.11.2026). A writer that leaves `favouriteChangedAt` out (every client from
 * before it) keeps the stored star; one that sends it sends `favouritedAt` too, a time or null. Of the
 * stored star and the sent one, the later `favouriteChangedAt` wins, the sent one on a tie: a device
 * that was offline cannot undo a newer star from another.
 */
export function settleFavourite(source: Record<string, unknown>, stored: Favourite | null): Favourite | null | "invalid" {
  if (source.favouriteChangedAt === undefined) return source.favouritedAt === undefined ? stored : "invalid";
  const changedAt = source.favouriteChangedAt;
  const at = source.favouritedAt;
  if (!isTime(changedAt) || !(at === null || isTime(at))) return "invalid";
  if (stored !== null && stored.favouriteChangedAt > changedAt) return stored;
  return { favouritedAt: at === null ? null : Math.floor(at), favouriteChangedAt: Math.floor(changedAt) };
}

const TOPIC_ID = /^[A-Za-z0-9_-]{1,100}$/;

/**
 * What a board keeps of its published list (14.12.2026): `publishedRevision` and `topicId` as sent, `null` for
 * none; left out, what was kept while the board names the same list, so a writer that does not know them
 * cannot wipe them, and a board published again as another list does not carry the old one's.
 */
export function settlePublication(
  source: Record<string, unknown>,
  publishedId: string | null,
  stored: { publishedId: string | null; publishedRevision?: number; topicId?: string },
): { publishedRevision?: number; topicId?: string } | "invalid" {
  const same = publishedId !== null && stored.publishedId === publishedId;
  const revision = source.publishedRevision;
  const topic = source.topicId;
  if (revision !== undefined && revision !== null && !(typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0)) return "invalid";
  if (topic !== undefined && topic !== null && !(typeof topic === "string" && TOPIC_ID.test(topic))) return "invalid";
  if (publishedId === null) return {};
  const keptRevision = revision === undefined ? (same ? stored.publishedRevision : undefined) : revision ?? undefined;
  const keptTopic = topic === undefined ? (same ? stored.topicId : undefined) : topic ?? undefined;
  return { ...(keptRevision === undefined ? {} : { publishedRevision: keptRevision }), ...(keptTopic === undefined ? {} : { topicId: keptTopic }) };
}

/**
 * A writer that does not know the field leaves it out, and must not wipe the
 * cover by doing so: absent keeps what is stored, unless it chose another
 * cover, by address or as a collage. An id that could not be a file name is
 * dropped, as an item's is, and counts as absent.
 */
export function settleCoverPicture(
  source: Record<string, unknown>,
  collage: readonly string[],
  stored: string | null,
): string | null {
  if (source.coverPictureId === null) return null;
  const sent = pictureId(source.coverPictureId);
  if (sent !== null) return sent;
  const choseAnother = keepableImageUrl(source.coverImageUrl) !== null || collage.length >= 2;
  return choseAnother ? null : stored;
}

/**
 * The focus a write keeps for its single cover: the one sent, none for null,
 * and for a writer that leaves the field out (every client from before it)
 * the stored one while the board still has a single cover. A writer that
 * changes the cover sends the field, null for the centre.
 */
export function settleCoverFocus(
  source: Record<string, unknown>,
  board: Pick<StoredBoard, "coverImageUrl" | "coverPictureId">,
  stored: CoverFocus | null,
): CoverFocus | null | "invalid" {
  if (source.coverFocus !== undefined) return readFocus(source.coverFocus);
  const singleCover = board.coverImageUrl !== null || board.coverPictureId !== undefined;
  return singleCover ? stored : null;
}

/**
 * The focus a card keeps for its picture, by the cover's rule: the one sent,
 * none for null, and for a writer that leaves the field out the stored one
 * while the card still has a picture. A card without a picture has none.
 */
export function settlePictureFocus(
  item: Record<string, unknown>,
  hasPicture: boolean,
  stored: CoverFocus | null,
): CoverFocus | null | "invalid" {
  const sent = item.pictureFocus === undefined ? undefined : readFocus(item.pictureFocus);
  if (sent === "invalid") return sent;
  if (!hasPicture) return null;
  return sent === undefined ? stored : sent;
}

const CATALOGUE_ID = /^[a-z]{2,20}(:[a-z]{2,20})?:[A-Za-z0-9_-]{1,60}$/;

/**
 * What the card is in a catalogue: as sent, none for null, and for a writer that leaves the field out the
 * stored one while the card is still called the same. Only a help for later, so one that is no such id is
 * dropped rather than keeping the board from syncing.
 */
export function settleCatalogueId(item: Record<string, unknown>, title: string, stored: { id: string; title: string } | undefined): string | null {
  if (item.catalogueId === undefined) return stored !== undefined && stored.title === title ? stored.id : null;
  return typeof item.catalogueId === "string" && CATALOGUE_ID.test(item.catalogueId) ? item.catalogueId : null;
}

export function decideStore({
  body,
  isAnonymous,
  boardsAlreadyKept,
  nowMs,
  storedCoverPictureId = null,
  storedCoverFocus = null,
  storedPictureFocus = new Map(),
  storedOrigin = {},
  storedSourceIndexes = new Map(),
  storedCatalogueIds = new Map(),
  storedFavourite = null,
  storedPublication = { publishedId: null },
}: StoreInput): StoreDecision {
  // An anonymous identity lives in the install, so keeping its boards would be
  // a backup whose key is destroyed by the very thing it protects against.
  if (isAnonymous) {
    return { ok: false, reason: "not_signed_in" };
  }
  if (boardsAlreadyKept >= MAX_BOARDS_PER_ACCOUNT) {
    return { ok: false, reason: "too_many_boards" };
  }

  const source = body as Record<string, unknown> | null;
  if (!source || typeof source !== "object") {
    return { ok: false, reason: "invalid", detail: "Body must be an object" };
  }
  const origin = originAfterWrite(source, storedOrigin);
  if (origin === null) return { ok: false, reason: "invalid", detail: "Invalid board origin or ranking choice" };
  const sameOriginVersion = JSON.stringify(storedOrigin.origin ?? null) === JSON.stringify(origin.origin ?? null) && storedOrigin.takenFrom === origin.takenFrom;

  const title = cleanText(source.title, MAX_TITLE_LENGTH);
  if (!title) {
    return { ok: false, reason: "invalid", detail: "A board needs a title" };
  }

  const rawTiers = Array.isArray(source.tiers) ? source.tiers : null;
  if (!rawTiers || rawTiers.length === 0) {
    return { ok: false, reason: "invalid", detail: "A board needs at least one tier" };
  }
  if (rawTiers.length > MAX_TIERS_PER_BOARD) {
    return { ok: false, reason: "too_large", detail: "Too many tiers" };
  }

  const tiers: StoredTier[] = [];
  const tierUids = new Set<string>();
  for (const raw of rawTiers) {
    const tier = raw as Record<string, unknown>;
    const tierUid = uid(tier.uid);
    const label = cleanText(tier.label, MAX_TITLE_LENGTH);
    const colorLight = typeof tier.colorLight === "string" ? tier.colorLight : "";
    const colorDark = typeof tier.colorDark === "string" ? tier.colorDark : "";
    if (!tierUid) {
      return { ok: false, reason: "invalid", detail: "A tier needs an id" };
    }
    if (tierUids.has(tierUid)) {
      return { ok: false, reason: "invalid", detail: "Two tiers share an id" };
    }
    if (!label || !HEX_COLOR.test(colorLight) || !HEX_COLOR.test(colorDark)) {
      return { ok: false, reason: "invalid", detail: "A tier needs a label and two hex colours" };
    }
    tierUids.add(tierUid);
    tiers.push({
      uid: tierUid,
      position: Math.max(0, Math.trunc(Number(tier.position) || 0)),
      label,
      caption: cleanText(tier.caption, MAX_CAPTION_LENGTH),
      colorLight,
      colorDark,
      isPool: tier.isPool === true,
    });
  }

  // An empty board is worth keeping. Someone who made the tiers, named them,
  // and got as far as the shop is exactly the person whose work should
  // survive; refusing until there is a first card would drop it.
  const rawItems = Array.isArray(source.items) ? source.items : [];
  if (rawItems.length > MAX_ITEMS_PER_BOARD + MAX_TRASHED_ITEMS_PER_BOARD) {
    return { ok: false, reason: "too_large", detail: "Too many items" };
  }

  const items: StoredItem[] = [];
  const itemUids = new Set<string>();
  for (const raw of rawItems) {
    const item = raw as Record<string, unknown>;
    const itemUid = uid(item.uid);
    const tierUid = uid(item.tierUid);
    const itemTitle = cleanText(item.title, MAX_TITLE_LENGTH);
    if (!itemUid) {
      return { ok: false, reason: "invalid", detail: "An item needs an id" };
    }
    if (itemUids.has(itemUid)) {
      return { ok: false, reason: "invalid", detail: "Two items share an id" };
    }
    // A card pointing at a tier that is not here would come back as a card
    // nobody can see, which reads as data loss rather than as a bad write.
    if (!tierUid || !tierUids.has(tierUid)) {
      return { ok: false, reason: "invalid", detail: "An item names a tier that is not on the board" };
    }
    const itemPictureId = pictureId(item.pictureId);
    const itemImageUrl = keepableImageUrl(item.imageUrl);
    if (!itemTitle && itemPictureId === null && itemImageUrl === null) {
      return { ok: false, reason: "invalid", detail: "An item needs a title or a picture" };
    }
    itemUids.add(itemUid);
    const credit = cleanText(item.credit, MAX_CREDIT_LENGTH);
    const attribution = itemImageUrl === null ? null : readAttribution(item.attribution);
    const sourceIndex = sourceIndexAfterWrite(item, sameOriginVersion ? storedSourceIndexes.get(itemUid) : undefined);
    if (sourceIndex === "invalid") return { ok: false, reason: "invalid", detail: "Invalid sourceIndex" };
    const pictureFocus = settlePictureFocus(item, itemPictureId !== null || itemImageUrl !== null, storedPictureFocus.get(itemUid) ?? null);
    if (pictureFocus === "invalid") return { ok: false, reason: "invalid", detail: `items[].pictureFocus: ${FOCUS_RANGE}` };
    const catalogueId = settleCatalogueId(item, itemTitle ?? "", storedCatalogueIds.get(itemUid));
    items.push({
      uid: itemUid,
      pictureId: itemPictureId,
      tierUid,
      position: Math.max(0, Math.trunc(Number(item.position) || 0)),
      title: itemTitle ?? "",
      imageUrl: itemImageUrl,
      source: ITEM_SOURCES.find((known) => known === item.source) ?? "MANUAL",
      deletedAt: timestamp(item.deletedAt),
      ...(credit ? { credit } : {}),
      ...(sourceIndex === null ? {} : { sourceIndex }),
      ...(attribution ? { attribution } : {}),
      ...(pictureFocus === null ? {} : { pictureFocus }),
      ...(catalogueId === null ? {} : { catalogueId }),
    });
  }
  const trashed = items.filter((item) => item.deletedAt !== null).length;
  if (items.length - trashed > MAX_ITEMS_PER_BOARD) {
    return { ok: false, reason: "too_large", detail: "Too many items" };
  }
  if (trashed > MAX_TRASHED_ITEMS_PER_BOARD) {
    return { ok: false, reason: "too_large", detail: "Too many items in the trash" };
  }

  const board: StoredBoard = {
    ...origin,
    fingerprint: cleanText(source.fingerprint, MAX_FINGERPRINT_LENGTH),
    title,
    displayMode: displayModeOf(source.displayMode),
    category: cleanText(source.category, MAX_TITLE_LENGTH),
    coverImageUrl: keepableImageUrl(source.coverImageUrl),
    // The account's copy is the owner's own backup: their own pictures stay in it.
    coverImageUrls: chosenPictures(source.coverImageUrls, { ownFolder: "keep" }),
    authorName: cleanText(source.authorName, MAX_TITLE_LENGTH),
    publishedId: cleanText(source.publishedId, MAX_TITLE_LENGTH),
    deletedAt: timestamp(source.deletedAt),
    tiers,
    items,
  };
  // Added only when there is one, so a board without a game or the flag is
  // stored and handed back exactly as it always was.
  if (source.anonymous === true) board.anonymous = true;
  const coverPictureId = settleCoverPicture(source, board.coverImageUrls, storedCoverPictureId);
  if (coverPictureId !== null) board.coverPictureId = coverPictureId;
  const coverFocus = settleCoverFocus(source, board, storedCoverFocus);
  if (coverFocus === "invalid") return { ok: false, reason: "invalid", detail: `coverFocus: ${FOCUS_RANGE}` };
  if (coverFocus !== null) board.coverFocus = coverFocus;
  const publication = settlePublication(source, board.publishedId, storedPublication);
  if (publication === "invalid") return { ok: false, reason: "invalid", detail: "publishedRevision: a whole number from 0 or null; topicId: an id or null" };
  Object.assign(board, publication);
  const favourite = settleFavourite(source, storedFavourite);
  if (favourite === "invalid") return { ok: false, reason: "invalid", detail: "favouritedAt: a time in ms or null, with favouriteChangedAt: a time in ms" };
  if (favourite !== null) Object.assign(board, favourite);
  if (Buffer.byteLength(JSON.stringify(board), "utf8") > MAX_BOARD_BYTES) {
    return { ok: false, reason: "too_large", detail: "The board is too heavy to keep" };
  }
  const play = readPlay(source.play);
  // Keep every valid game. The storage adapter puts it in a separate private
  // document when it would otherwise exceed the board's unchanged size limit.
  if (play !== null) {
    const kept = { ...play, startedAt: Math.min(play.startedAt, nowMs) };
    board.play = kept;
  }

  return { ok: true, board };
}

/**
 * Whether a write may land on what is already there. If the account has moved
 * on since the revision the device worked from, two people edited the board
 * apart and there is no merge -- the order of cards is the content -- so the
 * write is refused and the caller is handed what is stored. A first write says
 * nothing: the same board arriving on a second device is not a conflict.
 *
 * The revision alone cannot tell the two apart: a phone that uploads a board
 * and dies before writing down the revision it was given comes back saying the
 * old number, and judged on numbers it kept a second copy of its own board per
 * crash. The fingerprint settles it: the same content as stored is that lost
 * receipt, and only a number is handed back.
 */
export type WriteVerdict = "create" | "update" | "conflict" | "already";

export interface StoredWrite {
  revision: number;
  fingerprint: string | null;
}

export function decideWrite(stored: StoredWrite | null, basedOn: unknown, fingerprint: string | null): WriteVerdict {
  if (stored === null) {
    return "create";
  }
  if (typeof basedOn === "number" && basedOn === stored.revision) {
    return "update";
  }
  // Only a fingerprint that exists on both sides says anything. Two boards
  // that have never been fingerprinted are not thereby the same board.
  if (fingerprint !== null && fingerprint === stored.fingerprint) {
    return "already";
  }
  return "conflict";
}
