import { copyNameOf, outsideName, sizelessAddress } from "./pictureAttribution";
import { bucketPathOf } from "./publicMedia";
import { automaticPreviews, type PublishDraft, type PublishedItem } from "./publishing";

/**
 * Whether an Update says the same as the list its author sees (14.12.2026, Danylo: an Update of a published
 * list goes through with one press): the same title, place, tiers and cards in their order, cover and collage.
 * Pictures are compared by what they are, not by the address they are shown at now: a catalogue address, any
 * size of it and every copy of it are one picture, an address the list's pictures moved from is the one they
 * moved to, and the author's own photograph is its copy in the list's folder. When it is not sure, it says
 * "not the same": that only costs a write, or a comparison the author is shown.
 */

/** A list as its author sees it, as stored (`publishedLists/{id}`, with a waiting Update over it). */
export interface SeenList {
  title?: unknown;
  category?: unknown;
  proposedSection?: unknown;
  topicId?: unknown;
  tiers?: unknown;
  tierColors?: unknown;
  items?: unknown;
  coverImageUrl?: unknown;
  coverFocus?: unknown;
  /** The cover is one staff gave the list (`PUT /lists/editorial/{id}/cover`), not the author's. */
  coverByStaff?: unknown;
  previewImages?: unknown;
  anonymous?: unknown;
  authorName?: unknown;
}

/** What an Update would store, as far as the server has worked it out before any picture is copied. */
export interface SentList {
  draft: PublishDraft;
  /** The section, the author's proposed one and the topic the list would have, staff moves held. */
  placement: { category: string; proposedSection: string | null; topicId: string | null };
  anonymous: boolean;
  authorName: string;
  /** The author's own photographs (`pictureId`) the list's folder already holds a copy of, by id: the copy's path. */
  ownCopies: ReadonlyMap<string, string>;
  /** A house edit that sends credits or a source the list does not show is never the same (they are not compared). */
  houseExtras: boolean;
}

/** Old address → the one a card's picture moved to (`attribution.formerUrls`, `currentAddresses`). */
export type Moves = ReadonlyMap<string, string>;

const SITE_PICTURE = /^https:\/\/(?:www\.)?(?:tieryourlife\.com|tieryourlife\.web\.app|tieryourlife\.firebaseapp\.com|tieryourlife-img\.web\.app)\/img\/(?:original|w\d{2,4})\/((?:published|avatars|sections|topics)\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]+)(?:[?#]|$)/;
const SIZED_SUFFIX = /_p_[a-f0-9-]{36}$/;

/**
 * What a picture is, whichever of its addresses was given: `[key, catalogueKey]`. Two pictures are one when
 * their keys are equal, or when both have a catalogue key and those are. The key is a copy's name (`w-{32 hex}`,
 * which is also the name every copy of a catalogue or outside address gets), else the bucket path of our own
 * file without an attempt's suffix, else the copy name the address would get. The catalogue key is the
 * catalogue address without its size.
 */
export function pictureIdentity(url: string, originalUrl?: string | null): [string, string | null] {
  const copy = copyNameOf(url);
  const path = copy === null ? SITE_PICTURE.exec(url)?.[1] ?? bucketPathOf(url) ?? storagePathOf(url) : null;
  // A copy shown at one of the site's addresses is still the copy: its `w-` name.
  const named = path === null ? null : /\/(w-[0-9a-f]{32})(?:_p_[a-f0-9-]{36})?$/.exec(path)?.[1] ?? null;
  const key = copy ?? named ?? (path !== null ? `s:${path.replace(SIZED_SUFFIX, "")}` : outsideName(url));
  const catalogue = originalUrl ?? (copy === null && path === null ? url : null);
  return [key, catalogue === null ? null : `o:${sizelessAddress(catalogue)}`];
}

const STORAGE_FILE = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?#]+)/;

/** The path of a file in any bucket's Storage address (the emulator's included); null for any other address. */
function storagePathOf(url: string): string | null {
  const encoded = STORAGE_FILE.exec(url)?.[1];
  if (encoded === undefined) return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

function samePicture(a: [string, string | null] | null, b: [string, string | null] | null): boolean {
  if (a === null || b === null) return a === b;
  return a[0] === b[0] || (a[1] !== null && a[1] === b[1]);
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const focusOf = (value: unknown): string => (value && typeof value === "object" ? JSON.stringify(value) : "null");

/** A stored card's picture: its address, and the catalogue address its copy was made from. */
function storedPicture(card: Record<string, unknown>): [string, string | null] | null {
  const url = text(card.imageUrl);
  if (url === null) return null;
  const attribution = card.attribution as { originalUrl?: unknown } | undefined;
  return pictureIdentity(url, text(attribution?.originalUrl));
}

/** A sent picture: an address (moved on where the list's moved), else the author's own photo's copy, else a new one. */
function sentPicture(url: string | null, pictureId: string | null, originalUrl: string | null | undefined, moves: Moves, ownCopies: ReadonlyMap<string, string>): [string, string | null] | null {
  if (url !== null) return pictureIdentity(moves.get(url) ?? url, originalUrl ?? null);
  if (pictureId === null) return null;
  const copy = ownCopies.get(pictureId);
  return copy === undefined ? [`new:${pictureId}`, null] : [`s:${copy.replace(SIZED_SUFFIX, "")}`, null];
}

function sameTiers(sent: PublishDraft["tiers"], stored: unknown): boolean {
  if (!Array.isArray(stored) || stored.length !== sent.length) return false;
  return sent.every((tier, at) => {
    const one = (stored[at] ?? {}) as Record<string, unknown>;
    return tier.label === one.label && (tier.caption ?? null) === (text(one.caption) ?? null) && tier.colorLight === one.colorLight && tier.colorDark === one.colorDark;
  });
}

/** Whether [sent] says the same as [seen], the list as its author sees it. Linear in the cards. */
export function sameByMeaning(sent: SentList, seen: SeenList, moves: Moves): boolean {
  const { draft } = sent;
  if (sent.houseExtras) return false;
  if (draft.title !== seen.title || sent.authorName !== seen.authorName) return false;
  if (sent.anonymous !== (seen.anonymous === true)) return false;
  if (sent.placement.category !== seen.category) return false;
  if (sent.placement.proposedSection !== (text(seen.proposedSection) ?? null)) return false;
  if (sent.placement.topicId !== (text(seen.topicId) ?? null)) return false;
  if (!sameTiers(draft.tiers, seen.tiers)) return false;
  if (JSON.stringify(draft.tierColors) !== JSON.stringify(Array.isArray(seen.tierColors) ? seen.tierColors : [])) return false;

  const items = Array.isArray(seen.items) ? (seen.items as Record<string, unknown>[]) : [];
  if (items.length !== draft.items.length) return false;
  for (let at = 0; at < items.length; at++) {
    const card = draft.items[at]!;
    const stored = (items[at] ?? {}) as Record<string, unknown>;
    if (card.title !== stored.title) return false;
    if ((card.tierIndex ?? null) !== (typeof stored.tierIndex === "number" ? stored.tierIndex : null)) return false;
    const picture = sentPicture(card.imageUrl, card.pictureId, card.sent?.originalUrl, moves, sent.ownCopies);
    const before = storedPicture(stored);
    if (!samePicture(picture, before)) return false;
    // Not sent: the focus the same picture had stays (`keptPictureFocus`).
    if (picture !== null && card.pictureFocus !== undefined && focusOf(card.pictureFocus) !== focusOf(stored.pictureFocus)) return false;
  }

  const cover = sentPicture(draft.coverImageUrl, draft.coverPictureId, null, moves, sent.ownCopies);
  // A cover staff gave the list is not one its author sends: an author with none of their own changed nothing.
  const storedCover = cover === null && seen.coverByStaff === true ? null : text(seen.coverImageUrl);
  if (!samePicture(cover, storedCover === null ? null : pictureIdentity(storedCover))) return false;
  if (cover !== null && draft.coverFocus !== undefined && focusOf(draft.coverFocus) !== focusOf(seen.coverFocus)) return false;

  // The collage: the pictures chosen, in their order, or none chosen and the cards' art as it falls.
  const shown = (Array.isArray(seen.previewImages) ? seen.previewImages : []).filter((url): url is string => typeof url === "string").map((url) => pictureIdentity(url));
  const wanted = draft.coverImageUrls.length > 0
    ? draft.coverImageUrls.map((url) => pictureIdentity(moves.get(url) ?? url))
    : automaticPreviews(items as unknown as PublishedItem[]).map((url) => pictureIdentity(url));
  return shown.length === wanted.length && shown.every((one, at) => samePicture(one, wanted[at]!));
}
