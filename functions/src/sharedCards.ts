/**
 * The cards of their own a reader's shared link shows (`/r/{code}` on the site, 26.12.2026). The site's
 * function keeps the link and the placing; the cards' words and pictures pass the same checks here as the
 * added cards of a ranking, and nothing of them appears in the list's Rankings, its counts or its figures.
 *
 * `sharedCards/{listId}_{uid}` `{uid, listId, folder, addedCards, picturesFrom, revision, updatedAt}`, server
 * only: one per person and list, so sending again replaces it. Each card carries the `key` its client gave
 * it, for a link to find its own cards by: two links of one person to one list share this document.
 * The pictures are in `published/{folder}/`, named at random: the id holds the person's uid, and a picture's
 * address must not say whose link it is.
 *
 * The site reads the document at every opening instead of keeping the cards, so what goes from here (the
 * person's own DELETE, their account's erasure, staff after a report, the list's takedown) is gone there.
 */
import { randomBytes } from "node:crypto";
import { getFirestore, type DocumentReference } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { deletePrefixesOrQueue } from "./pictureDeletions";
import { rankingIdOf } from "./rankingLikes";
import { MAX_ADDED_CARDS } from "./rankings";
import { notePurge, publishedFilesOf, realPurgeNoteTools } from "./webCdnPurge";

export const SHARED_CARDS = "sharedCards";
/** `/lists/{id}/shared-cards/mine`. */
export const SHARED_CARDS_PATH = "shared-cards";
const KEY = /^[A-Za-z0-9_-]{1,64}$/;
const FOLDER = /^shared-[0-9a-f]{32}$/;
/** A link's code, as the site's function makes them (functions/src/ranking.ts there). */
const LINK_CODE = /^[23456789abcdefghjkmnpqrstuvwxyz]{8}$/;

export function sharedCardsId(listId: string, uid: string): string {
  return rankingIdOf(listId, uid);
}

export function newSharedFolder(): string {
  return `shared-${randomBytes(16).toString("hex")}`;
}

/** The folder a stored document names, or null for anything that is not one of these folders. */
export function sharedFolderOf(value: unknown): string | null {
  return typeof value === "string" && FOLDER.test(value) ? value : null;
}

/** Each card's `key`, in order; null unless there are 1 to 50 cards, each with a key of its own. */
export function sharedKeys(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ADDED_CARDS) return null;
  const keys = raw.map((card) => (card as { key?: unknown } | null)?.key);
  if (!keys.every((key): key is string => typeof key === "string" && KEY.test(key))) return null;
  return new Set(keys).size === keys.length ? keys : null;
}

export type SharedRefusal = "not_signed_in" | "banned" | "missing";

/** Who may keep cards for a link: an account free to publish, on a list everybody can see; its author too. */
export function sharedCardsRefusal(caller: { isAnonymous: boolean; banned: boolean }, list: { underReview: boolean } | null): SharedRefusal | null {
  if (caller.isAnonymous) return "not_signed_in";
  if (caller.banned) return "banned";
  return list === null || list.underReview ? "missing" : null;
}

export interface SharedCard {
  key: string;
  title: string;
  imageUrl: string | null;
  attribution?: Record<string, unknown>;
  credit?: string;
}

/** Stored cards as they are answered. */
export function sharedCardsWire(stored: unknown): SharedCard[] {
  return (Array.isArray(stored) ? (stored as Record<string, unknown>[]) : []).map((card) => ({
    key: typeof card.key === "string" ? card.key : "",
    title: typeof card.title === "string" ? card.title : "",
    imageUrl: typeof card.imageUrl === "string" ? card.imageUrl : null,
    ...(card.attribution ? { attribution: card.attribution as Record<string, unknown> } : {}),
    ...(typeof card.credit === "string" ? { credit: card.credit } : {}),
  }));
}

/**
 * One document and its pictures, gone. The document first, so a write under way sees it is not there and
 * takes its own copies back. A folder that cannot be deleted now is kept for the retries. Staff's takedown
 * and an erasure have the site's CDN cleared of the pictures too; the person's own DELETE leaves them to
 * live out their days there, as a withdrawn ranking's do: clearing empties the whole CDN.
 */
async function removeOne(ref: DocumentReference, reason: "withdrawn" | "erased" | "takedown"): Promise<void> {
  const db = getFirestore();
  const gone = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return null;
    transaction.delete(ref);
    return { folder: sharedFolderOf(doc.get("folder")), listId: String(doc.get("listId") ?? "") };
  });
  if (gone === null || gone.folder === null) return;
  // Not being able to list them must not keep them: only the note is lost.
  const paths = reason === "withdrawn" ? [] : await publishedFilesOf(gone.folder).catch(() => []);
  await deletePrefixesOrQueue([`published/${gone.folder}/`], { listId: gone.listId, reason }, getStorage().bucket());
  if (paths.length > 0) await notePurge({ listId: gone.listId, reason, paths }, realPurgeNoteTools(), { now: reason === "takedown" });
}

/** [uid]'s cards for links to [listId]; again, nothing is left to do. */
export async function removeSharedCards(listId: string, uid: string, reason: "withdrawn" | "takedown"): Promise<void> {
  await removeOne(getFirestore().collection(SHARED_CARDS).doc(sharedCardsId(listId, uid)), reason);
}

/** Everybody's for one list (staff took it down, and its links show nothing), or one person's everywhere (their account goes). */
export async function removeSharedCardsWhere(field: "listId" | "uid", value: string, reason: "erased" | "takedown"): Promise<void> {
  const found = await getFirestore().collection(SHARED_CARDS).where(field, "==", value).select().get();
  for (const doc of found.docs) await removeOne(doc.ref, reason);
}

/** Whose link [code] is and of which list, when it can show cards of theirs; null otherwise. */
export async function ownerOfLink(code: unknown): Promise<{ listId: string; uid: string; code: string } | null> {
  if (typeof code !== "string" || !LINK_CODE.test(code)) return null;
  const db = getFirestore();
  const link = await db.collection("rankings").doc(code).get();
  const listId = link.get("listId");
  const uid = link.get("ownerUid");
  if (!link.exists || link.get("ownerAnonymous") === true || typeof listId !== "string" || typeof uid !== "string" || listId === "" || uid === "") return null;
  const cards = await db.collection(SHARED_CARDS).doc(sharedCardsId(listId, uid)).get();
  return cards.exists ? { listId, uid, code } : null;
}
