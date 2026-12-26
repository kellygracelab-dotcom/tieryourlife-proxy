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
 * When a person's last link to a list goes, the site's function deletes the document itself, and the
 * `sharedCardsGone` trigger (src/sharedCardsJobs.ts) clears its pictures; `sweepSharedCards` finds what no link names.
 */
import { randomBytes } from "node:crypto";
import { getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { deletePrefixesOrQueue } from "./pictureDeletions";
import { pictureNameOf } from "./publishedPictures";
import { rankingIdOf } from "./rankingLikes";
import { MAX_ADDED_CARDS } from "./rankings";
import { uid as cardUid } from "./sync";
import { notePurge, publishedFilesOf, realPurgeNoteTools } from "./webCdnPurge";

export const SHARED_CARDS = "sharedCards";
/** `/lists/{id}/shared-cards/mine`. */
export const SHARED_CARDS_PATH = "shared-cards";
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

/** Line breaks, control characters and broken halves of a character: no card's uid has them. */
const UNREADABLE = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u;

/**
 * A card's key is its uid on its board, read by the board's rule: a card found by a search is `tmdb:603`.
 * The website's function keeps the same rule for the keys a link names.
 */
function isKey(value: unknown): value is string {
  return typeof value === "string" && cardUid(value) === value && !UNREADABLE.test(value);
}

/** Each card's `key`, in order; null unless there are 1 to 50 cards, each with a key of its own. */
export function sharedKeys(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ADDED_CARDS) return null;
  const keys = raw.map((card) => (card as { key?: unknown } | null)?.key);
  if (!keys.every(isKey)) return null;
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

type Leaving = "withdrawn" | "erased" | "takedown";

/** A copy of a catalogue's or another site's picture, however many copies away; anything else is somebody's photograph. */
const NOBODYS_OWN = /(?:^|-)w-[0-9a-f]{32}(?:_p_[0-9a-f-]{36})?$/;

/**
 * The pictures of a document that is gone. A folder that cannot be deleted now is kept for the retries. The
 * site's CDN keeps its smaller copies for days, so a note has it cleared: at once for staff's takedown; with
 * the hourly look for an erasure, and for a link its person ended when a photograph was among them. Clearing
 * empties the whole CDN, so a link that showed only catalogue pictures leaves them to live out their days.
 */
export async function clearSharedFolder(data: Record<string, unknown> | undefined, reason: Leaving): Promise<void> {
  const folder = sharedFolderOf(data?.folder);
  if (folder === null) return;
  const listId = String(data?.listId ?? "");
  // Not being able to list them must not keep them: only the note is lost.
  const paths = await publishedFilesOf(folder).catch(() => [] as string[]);
  await deletePrefixesOrQueue([`published/${folder}/`], { listId, reason }, getStorage().bucket());
  if (paths.length === 0 || (reason === "withdrawn" && paths.every((path) => NOBODYS_OWN.test(pictureNameOf(path))))) return;
  await notePurge({ listId, reason, paths }, realPurgeNoteTools(), { now: reason === "takedown" });
}

/**
 * One document and its pictures, gone. The document first, so a write under way sees it is not there and
 * takes its own copies back. Its deletion also starts `sharedCardsGone`, which finds the folder empty or
 * finishes what a run stopped here left.
 */
async function removeOne(ref: DocumentReference, reason: Leaving): Promise<void> {
  const gone = await getFirestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (doc.exists) transaction.delete(ref);
    return doc.data();
  });
  await clearSharedFolder(gone, reason);
}

/** Cards nobody's link names are left alone this long: the link they were kept for may still be on its way. */
export const UNLINKED_KEEP_MS = 24 * 60 * 60 * 1000;
const CHECKED_AT_ONCE = 20;

/**
 * Cards no link shows, gone after a day (nightly, `sweepGuests`): the link was never kept after them, or it
 * went while the site could not tell whether they were being kept for another. The site's links name them in
 * `rankings/{code}.sharedCards.id`. Asked again in the transaction that deletes them.
 */
export async function sweepSharedCards(nowMs: number): Promise<{ looked: number; removed: number }> {
  const db = getFirestore();
  const before = Timestamp.fromMillis(nowMs - UNLINKED_KEEP_MS);
  const linkTo = (id: string) => db.collection("rankings").where("sharedCards.id", "==", id).select().limit(1);
  const old = await db.collection(SHARED_CARDS).where("updatedAt", "<", before).select().get();
  let removed = 0;
  for (let at = 0; at < old.docs.length; at += CHECKED_AT_ONCE) {
    await Promise.all(old.docs.slice(at, at + CHECKED_AT_ONCE).map(async ({ ref, id }) => {
      if (!(await linkTo(id).get()).empty) return;
      const gone = await db.runTransaction(async (transaction) => {
        const [doc, links] = await Promise.all([transaction.get(ref), transaction.get(linkTo(id))]);
        const updatedAt = doc.get("updatedAt") as Timestamp | undefined;
        if (!doc.exists || !links.empty || updatedAt === undefined || updatedAt.toMillis() >= before.toMillis()) return undefined;
        transaction.delete(ref);
        return doc.data();
      });
      if (gone === undefined) return;
      removed += 1;
      await clearSharedFolder(gone, "withdrawn");
    }));
  }
  return { looked: old.docs.length, removed };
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

/** Firestore's ceiling for one `in`. */
const IN_LIMIT = 30;

/**
 * The cards of every one of [uids], swept guests: the links stay open with the list's own cards. A set that
 * cannot go does not hold up the others; the first failure is thrown once all were tried. How many went.
 */
export async function removeSharedCardsOf(uids: readonly string[]): Promise<number> {
  const shared = getFirestore().collection(SHARED_CARDS);
  const failures: unknown[] = [];
  let removed = 0;
  for (let at = 0; at < uids.length; at += IN_LIMIT) {
    const found = await shared.where("uid", "in", uids.slice(at, at + IN_LIMIT)).select().get();
    for (const doc of found.docs) await removeOne(doc.ref, "erased").then(() => removed++, (error) => failures.push(error));
  }
  if (failures.length > 0) throw failures[0];
  return removed;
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
