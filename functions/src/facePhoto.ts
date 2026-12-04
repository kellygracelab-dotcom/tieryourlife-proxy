/**
 * The photo a person uploaded for their face, kept as one slot with the account
 * (Danylo, 19.11.2026: choosing the letter wiped an uploaded face for good;
 * `qa-results/design-audit-2026-11-16/FACE-PHOTO-2026-11-19.md`). The face worn
 * is still the account's `photoURL`; the slot is what "Your photo" puts back,
 * whatever is worn meanwhile. Only a new upload or "Remove your photo" changes
 * it, and the photo it held then goes from every list and ranking still
 * showing it, from the account's face, and from Storage.
 *
 * Kept beside the colour in `accounts/{uid}/settings/appearance` as `photo`.
 */
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { isPictureId } from "./safety";
import { storageMediaUrl } from "./publicMedia";
import { deleteFilesOrQueue } from "./pictureDeletions";
import { PENDING_UPDATES } from "./updateReview";

export interface PhotoSlot {
  /** The upload's id: the copy is `avatars/{uid}/{pictureId}`. */
  pictureId: string;
  /** The copy's address, the one a client puts on the account as its face. */
  url: string;
  /** When it was uploaded, the server's ms. */
  setAt: number;
}

const BATCH_LIMIT = 400;
/** Firestore's most values for one `in`. */
const IN_LIMIT = 30;

export const photoPathOf = (uid: string, pictureId: string): string => `avatars/${uid}/${pictureId}`;

const appearanceOf = (uid: string) => getFirestore().collection("accounts").doc(uid).collection("settings").doc("appearance");

/** A slot as stored, or null for none or a broken one. */
export function readPhotoSlot(value: unknown): PhotoSlot | null {
  if (typeof value !== "object" || value === null) return null;
  const slot = value as Record<string, unknown>;
  if (!isPictureId(slot.pictureId) || typeof slot.url !== "string" || typeof slot.setAt !== "number") return null;
  return { pictureId: slot.pictureId, url: slot.url, setAt: slot.setAt };
}

/** Whether [url] is the Storage address of [path] in [bucket], whatever its token and query. */
export function pointsAt(url: unknown, bucket: string, path: string): boolean {
  if (typeof url !== "string") return false;
  const prefix = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}`;
  const normal = storageMediaUrl(url);
  return normal === prefix || normal.startsWith(`${prefix}?`) || normal.startsWith(`${prefix}#`);
}

/**
 * Whether `POST /lists/face/{pictureId}` was a photo uploaded from the device
 * (`?upload=1`). Only that fills the slot. A card's picture made a face (cut,
 * moved, or from one's own lists) goes the same route without it, as every
 * client before sent: it must never take the slot or delete the photo there.
 */
export function isPhotoUpload(query: Record<string, unknown>): boolean {
  const value = Array.isArray(query.upload) ? query.upload[0] : query.upload;
  return value === "1" || value === "true";
}

/** After a face was copied: an upload from the device goes in the slot; anything else leaves it alone (null). */
export async function slotAfterFace(uid: string, pictureId: string, url: string, query: Record<string, unknown>, nowMs = Date.now()): Promise<PhotoSlot | null> {
  return isPhotoUpload(query) ? keepUploadedPhoto(uid, pictureId, url, nowMs) : null;
}

/** Puts a new upload in the slot; the photo it replaces goes everywhere it was shown, in favour of the new one. */
export async function keepUploadedPhoto(uid: string, pictureId: string, url: string, nowMs = Date.now()): Promise<PhotoSlot> {
  const db = getFirestore();
  const ref = appearanceOf(uid);
  const slot: PhotoSlot = { pictureId, url, setAt: nowMs };
  const previous = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const before = readPhotoSlot(doc.exists ? doc.get("photo") : null);
    transaction.set(ref, { photo: slot }, { merge: true });
    return before;
  });
  if (previous !== null && previous.pictureId !== pictureId) {
    try {
      await retirePhoto(uid, previous, url);
    } catch (error) {
      // All or nothing (QA D12, 19.11.2026): the slot goes back to the photo before, and the upload
      // sent again does the rest; what was already switched to the new photo shows a photo of theirs.
      await putSlotBack(uid, slot, { photo: previous });
      throw error;
    }
  }
  return slot;
}

/** Sets [back] while the slot is still [ours]: a failed change undone, unless something newer came meanwhile. */
async function putSlotBack(uid: string, ours: PhotoSlot | null, back: Record<string, unknown>): Promise<void> {
  const ref = appearanceOf(uid);
  await getFirestore()
    .runTransaction(async (transaction) => {
      const now = readPhotoSlot((await transaction.get(ref)).get("photo"));
      if ((now?.pictureId ?? null) === (ours?.pictureId ?? null)) transaction.set(ref, back, { merge: true });
    })
    .catch((error) => console.error("Face photo slot not put back", error));
}

/** A removed photo kept for Undo: its copy stays this long, then goes. */
export const UNDO_WINDOW_MS = 10 * 60 * 1000;

export interface RemovedPhoto extends PhotoSlot {
  removedAt: number;
  /** Whether the account wore it when it was removed: Undo puts it back on. */
  wasWorn: boolean;
}

export function readRemovedPhoto(value: unknown): RemovedPhoto | null {
  const slot = readPhotoSlot(value);
  const record = value as Record<string, unknown> | null;
  if (slot === null || typeof record?.removedAt !== "number") return null;
  return { ...slot, removedAt: record.removedAt, wasWorn: record.wasWorn === true };
}

/**
 * "Remove your photo": the slot empties and every face showing the photo
 * becomes the letter at once; its copy is kept for [UNDO_WINDOW_MS] so Undo can
 * put it back, then deleted (`finishRemoval`). A photo removed earlier and
 * still kept goes now: only the last removal can be undone. Null when the slot was empty.
 */
export async function removeUploadedPhoto(uid: string, nowMs = Date.now()): Promise<RemovedPhoto | null> {
  const db = getFirestore();
  const ref = appearanceOf(uid);
  const { before, earlier, storedEarlier } = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const before = readPhotoSlot(doc.exists ? doc.get("photo") : null);
    const storedEarlier: unknown = doc.exists ? doc.get("removedPhoto") ?? null : null;
    const earlier = readRemovedPhoto(storedEarlier);
    if (before !== null) transaction.set(ref, { photo: null, removedPhoto: { ...before, removedAt: nowMs, wasWorn: false } }, { merge: true });
    return { before, earlier, storedEarlier };
  });
  if (before === null) return null;
  let wasWorn: boolean;
  try {
    wasWorn = await unshowPhoto(uid, before, null);
  } catch (error) {
    // All or nothing (QA D12, 19.11.2026): the photo goes back in the slot, the removal before it as it
    // was; "Remove your photo" sent again finishes what was already set to the letter.
    await putSlotBack(uid, null, { photo: before, removedPhoto: storedEarlier });
    throw error;
  }
  // Only once this removal stands: the earlier one's copy can no longer be put back.
  if (earlier !== null && earlier.pictureId !== before.pictureId) await deleteCopy(uid, earlier.pictureId).catch(() => undefined);
  const removed: RemovedPhoto = { ...before, removedAt: nowMs, wasWorn };
  if (wasWorn) await ref.set({ removedPhoto: removed }, { merge: true });
  return removed;
}

export type Restore =
  | { ok: true; photo: PhotoSlot; wasWorn: boolean }
  | { ok: false; why: "nothing" | "taken"; photo: PhotoSlot | null };

/**
 * Undo of "Remove your photo": the photo goes back in the slot while its copy
 * is kept. The client wears it again when `wasWorn`, as choosing "Your photo".
 * Nothing to put back after the window; a photo uploaded meanwhile stays.
 */
export async function restoreUploadedPhoto(uid: string, nowMs = Date.now()): Promise<Restore> {
  const db = getFirestore();
  const ref = appearanceOf(uid);
  const doc = await ref.get();
  const current = readPhotoSlot(doc.exists ? doc.get("photo") : null);
  const removed = readRemovedPhoto(doc.exists ? doc.get("removedPhoto") : null);
  if (current !== null) return { ok: false, why: "taken", photo: current };
  if (removed === null || nowMs - removed.removedAt > UNDO_WINDOW_MS) return { ok: false, why: "nothing", photo: null };
  const [exists] = await getStorage().bucket().file(photoPathOf(uid, removed.pictureId)).exists();
  if (!exists) return { ok: false, why: "nothing", photo: null };
  return db.runTransaction(async (transaction): Promise<Restore> => {
    const now = await transaction.get(ref);
    const photo = readPhotoSlot(now.get("photo"));
    const still = readRemovedPhoto(now.get("removedPhoto"));
    if (photo !== null) return { ok: false, why: "taken", photo };
    if (still === null || still.pictureId !== removed.pictureId) return { ok: false, why: "nothing", photo: null };
    const slot: PhotoSlot = { pictureId: still.pictureId, url: still.url, setAt: still.setAt };
    transaction.set(ref, { photo: slot, removedPhoto: null }, { merge: true });
    return { ok: true, photo: slot, wasWorn: still.wasWorn };
  });
}

/**
 * Deletes a removed photo's copy once Undo's window is over; true when it did. The copy goes first, and
 * the slot lets go of it only then (Codex audit B10, 03.12.2026): a deletion that fails is kept in
 * `pictureDeletions` and tried again every quarter of an hour, and one that cannot even be kept leaves
 * `removedPhoto` for the next pass. Before, the slot let go first and a failed deletion left the public
 * copy with nothing pointing at it.
 */
export async function finishRemoval(uid: string, stored: unknown, nowMs = Date.now()): Promise<boolean> {
  const removed = readRemovedPhoto(stored);
  if (removed === null || nowMs - removed.removedAt <= UNDO_WINDOW_MS) return false;
  const ref = appearanceOf(uid);
  const still = readRemovedPhoto((await ref.get()).get("removedPhoto"));
  if (still === null || still.pictureId !== removed.pictureId) return false;
  await deleteCopy(uid, removed.pictureId);
  return getFirestore().runTransaction(async (transaction) => {
    const now = readRemovedPhoto((await transaction.get(ref)).get("removedPhoto"));
    if (now === null || now.pictureId !== removed.pictureId) return false;
    transaction.set(ref, { removedPhoto: null }, { merge: true });
    return true;
  });
}

/** Every account's removed photo past its window; once a day, with the picture sweep. */
export async function sweepRemovedPhotos(nowMs = Date.now()): Promise<number> {
  const docs = await getFirestore().collectionGroup("settings").get();
  let finished = 0;
  for (const doc of docs.docs) {
    const [top, uid, settings, name, ...rest] = doc.ref.path.split("/");
    if (top !== "accounts" || !uid || settings !== "settings" || name !== "appearance" || rest.length > 0) continue;
    if (await finishRemoval(uid, doc.get("removedPhoto"), nowMs)) finished++;
  }
  return finished;
}

/** A new upload replaced [old]: it shows [replacement] everywhere, and its copy goes now (no Undo for a replacement). */
export async function retirePhoto(uid: string, old: PhotoSlot, replacement: string | null): Promise<void> {
  await unshowPhoto(uid, old, replacement);
  await deleteCopy(uid, old.pictureId);
}

/**
 * Staff took [url] down after reports (src/subjectReports.ts): it goes from every list and ranking showing
 * it, and when it is the uploaded photo (in the slot, or removed and kept for Undo) the slot lets it go
 * and its copy is deleted, with no Undo. A face from elsewhere (a Google account's) is only taken off
 * what the server stores; the account's own face is the client's to change.
 */
export async function takeDownFace(uid: string, url: string): Promise<void> {
  const ref = appearanceOf(uid);
  const ours = await getFirestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const photo = readPhotoSlot(doc.exists ? doc.get("photo") : null);
    const removed = readRemovedPhoto(doc.exists ? doc.get("removedPhoto") : null);
    if (photo !== null && photo.url === url) {
      transaction.set(ref, { photo: null }, { merge: true });
      return photo;
    }
    if (removed !== null && removed.url === url) {
      transaction.set(ref, { removedPhoto: null }, { merge: true });
      return removed;
    }
    return null;
  });
  // A path no copy has, so only the address itself is matched when the face is not an upload.
  await unshowPhoto(uid, ours ?? { pictureId: "~none", url, setAt: 0 }, null);
  if (ours !== null) await deleteCopy(uid, ours.pictureId);
}

/** The copy deleted, or kept in `pictureDeletions` for the retries when that fails (src/pictureDeletions.ts). */
const deleteCopy = (uid: string, pictureId: string) =>
  deleteFilesOrQueue([getStorage().bucket().file(photoPathOf(uid, pictureId))], { listId: "", reason: "withdrawn" });

/**
 * The lists and rankings showing [old] show [replacement] instead (null: the
 * letter), and so does the account when it wears it. True when the account wore it.
 */
async function unshowPhoto(uid: string, old: PhotoSlot, replacement: string | null): Promise<boolean> {
  const db = getFirestore();
  const bucket = getStorage().bucket();
  const path = photoPathOf(uid, old.pictureId);
  const showing = (value: unknown) => value === old.url || pointsAt(value, bucket.name, path);

  const [lists, rankings, waiting] = await Promise.all([
    db.collection("publishedLists").where("authorUid", "==", uid).get(),
    db.collection("rankings").where("uid", "==", uid).get(),
    // A waiting Update's copy of the byline, which approving it would write back (Codex audit PX15, B12).
    db.collection(PENDING_UPDATES).where("authorUid", "==", uid).get(),
  ]);
  // Other people's rankings of their lists keep the author's face in their snapshot.
  const listIds = lists.docs.map((doc) => doc.id);
  const ofTheirLists: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  for (let start = 0; start < listIds.length; start += IN_LIMIT) {
    const chunk = await db.collection("rankings").where("listId", "in", listIds.slice(start, start + IN_LIMIT)).get();
    ofTheirLists.push(...chunk.docs);
  }
  const changes = [
    ...[...lists.docs, ...rankings.docs].filter((doc) => showing(doc.get("authorPhotoUrl"))).map((doc) => ({ ref: doc.ref, field: "authorPhotoUrl" })),
    ...ofTheirLists.filter((doc) => showing(doc.get("snapshot.authorPhotoUrl"))).map((doc) => ({ ref: doc.ref, field: "snapshot.authorPhotoUrl" })),
    ...waiting.docs.filter((doc) => showing(doc.get("list.authorPhotoUrl"))).map((doc) => ({ ref: doc.ref, field: "list.authorPhotoUrl" })),
  ];
  for (let start = 0; start < changes.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    changes.slice(start, start + BATCH_LIMIT).forEach(({ ref, field }) => batch.update(ref, { [field]: replacement }));
    await batch.commit();
  }

  let worn: boolean;
  try {
    worn = showing((await getAuth().getUser(uid)).photoURL ?? null);
  } catch (error) {
    if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
    return false;
  }
  if (!worn) return false;
  // The account's face is the client's to set, and both do after these calls (the new `url`; the letter
  // when `wasWorn`). Changed here too where the server may; where it may not (`auth/insufficient-permission`,
  // QA D12, 19.11.2026), the rest stands and the client's change does it.
  await getAuth()
    .updateUser(uid, { photoURL: replacement })
    .catch((error: { code?: string; message?: string } | null) => console.warn("Account face left to the client", error?.code ?? error?.message ?? error));
  return true;
}
