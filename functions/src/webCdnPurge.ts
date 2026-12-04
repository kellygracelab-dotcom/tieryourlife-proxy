import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { discardPublished } from "./publishedPictures";
import { isDemoEmulator } from "./emulator";

/*
 * The site's CDN keeps a published picture for days (Web, 28.11.2026: a day, then 7 days), and Hosting's CDN
 * cannot be cleared by path. So after a list's pictures are deleted, the Proxy leaves a note here and calls
 * the site's `POST /api/cdn-purge`, which takes the notes not done yet, removes the site's smaller copies of
 * every path named, clears the whole CDN with a new Hosting release and marks them `doneAt`. Every clearing
 * empties the whole CDN, so only a takedown calls at once; a list its author withdraws and an erased
 * account (one note for the account, in parts of PURGE_PATHS_PER_NOTE paths) only leave their note, and
 * once an hour `copyPicturesSoon` calls the site when a note waits (`purgeWaitingNotes`): their copies
 * live at most about an hour more (Web and the Coordinator, 28.11.2026). A copy no list names any more
 * (retired, removed after 30 days) and a catalogue copy fetched again in place hide nothing: no note.
 * Nothing else reads this collection; clients cannot (firestore.rules).
 */
export const WEB_CDN_PURGES = "webCdnPurges";
/** The site's own route; with no note waiting it does nothing, so it needs no key. */
export const WEB_CDN_PURGE_URL = "https://tieryourlife.com/api/cdn-purge";
/** The site answers in 10-60 s; a takedown does not wait for it, and the clearing goes on there. */
export const WEB_CDN_PURGE_WAIT_MS = 5_000;

export interface WebCdnPurge {
  /** The list; for an erased account, the first of its lists, all of them in [listIds]. */
  listId: string;
  listIds?: string[];
  reason: "takedown" | "withdrawn" | "erased";
  /** Every file deleted, as its full path in the bucket (`published/{list}/{name}`). */
  paths: string[];
}

export interface TakedownPictureTools {
  /** The full paths of the files in a list's own published folder. */
  ownFiles(listId: string): Promise<string[]>;
  /** A list's own published folder, its share cards and collages, deleted. */
  discardOwn(listId: string): Promise<void>;
  /** The copies other lists hold of its pictures, deleted; their full paths. */
  discardCopies(listId: string): Promise<string[]>;
  /** The note for the site's CDN, written. */
  askPurge(purge: WebCdnPurge): Promise<void>;
  /** The site told to clear its CDN of the notes waiting. */
  callPurge(): Promise<void>;
}

/**
 * A taken-down list's pictures: its folder and the copies others made, deleted, and then the site asked
 * to clear its CDN of them. The deletion has happened by the time the note is written, so the site never
 * clears the CDN only to be handed the same picture again. A note that cannot be written leaves the
 * takedown done and is logged: the edge copy then lives out its day. The site is then called; a call that
 * fails or takes longer than a few seconds is logged and leaves the note waiting for the next call.
 */
export async function takeDownPictures(listId: string, tools: TakedownPictureTools): Promise<void> {
  const own = await tools.ownFiles(listId);
  await tools.discardOwn(listId);
  const copies = await tools.discardCopies(listId);
  await notePurge({ listId, reason: "takedown", paths: [...own, ...copies] }, tools);
}

/** Only what writing a note and calling the site take. */
export type PurgeNoteTools = Pick<TakedownPictureTools, "askPurge" | "callPurge">;

/**
 * The note for [purge] written (its paths each once, in parts of at most PURGE_PATHS_PER_NOTE: a document
 * holds a megabyte) after the files are deleted, and the site called when [now]. Neither ever throws: a
 * note not written is logged as an error, and the edge copy lives out its time; a call that fails or takes
 * longer than a few seconds is logged and leaves the note for the next call.
 */
export async function notePurge(purge: WebCdnPurge, tools: PurgeNoteTools, { now = true }: { now?: boolean } = {}): Promise<void> {
  const paths = [...new Set(purge.paths)];
  for (let at = 0; at === 0 || at < paths.length; at += PURGE_PATHS_PER_NOTE) {
    await tools.askPurge({ ...purge, paths: paths.slice(at, at + PURGE_PATHS_PER_NOTE) }).catch((error) => {
      console.error(`Web CDN purge for ${purge.listId} not asked: ${(error as Error).message}`);
    });
  }
  if (!now) return;
  await tools.callPurge().catch((error) => {
    console.warn(`Web CDN purge call failed for ${purge.listId}: ${(error as Error).message}`);
  });
}

/** Paths per note: some 300 KB, well inside a document's megabyte. */
export const PURGE_PATHS_PER_NOTE = 4000;
/** How many of the newest notes the hourly look reads. */
export const WAITING_LOOK = 50;

/**
 * The hourly look: when any of the newest notes has no `doneAt`, the site is called once (it clears every
 * note waiting in one go). Whether one waited; never throws.
 */
export async function purgeWaitingNotes(
  waiting: () => Promise<boolean> = realNoteWaiting,
  call: () => Promise<void> = callWebCdnPurge,
): Promise<boolean> {
  try {
    if (!(await waiting())) return false;
  } catch (error) {
    console.warn(`Web CDN purge notes not read: ${(error as Error).message}`);
    return false;
  }
  await call().catch((error) => console.warn(`Web CDN purge call failed for waiting notes: ${(error as Error).message}`));
  return true;
}

/** How many notes marked `waiting` the hourly look reads, wherever they stand among the newest. */
export const WAITING_MARKED_READ = 200;
/** A note still waiting this long is asked again as a new one, at the top of every window that looks for it. */
export const REASK_AFTER_MS = 2 * 60 * 60 * 1000;

/**
 * Whether any note waits (Codex audit PX20, B19, 03.12.2026). Besides the newest [WAITING_LOOK], every note
 * still marked `waiting` is read, wherever it stands, so an old one behind many done ones is not lost: one the
 * site has done (`doneAt`) loses the mark; one still waiting after [REASK_AFTER_MS] is written again as a new
 * note with the same paths (`reaskedFrom`), which both the site's look at its newest and this one see, and the
 * old one points at it (`reaskedAs`) without the mark. The site's own field, `doneAt`, is never written here.
 */
export async function noteWaiting(nowMs: number = Date.now()): Promise<boolean> {
  const db = getFirestore();
  const notes = db.collection(WEB_CDN_PURGES);
  const [marked, newest] = await Promise.all([
    notes.where("waiting", "==", true).limit(WAITING_MARKED_READ).get(),
    notes.orderBy("at", "desc").limit(WAITING_LOOK).select("doneAt").get(),
  ]);
  const open = (doc: FirebaseFirestore.DocumentSnapshot) => doc.get("doneAt") === undefined || doc.get("doneAt") === null;
  let waiting = newest.docs.some(open);
  const batch = db.batch();
  let writes = 0;
  for (const doc of marked.docs) {
    if (!open(doc)) {
      batch.update(doc.ref, { waiting: FieldValue.delete() });
      writes += 1;
      continue;
    }
    waiting = true;
    const at = (doc.get("at") as Timestamp | undefined)?.toMillis?.() ?? 0;
    if (nowMs - at <= REASK_AFTER_MS) continue;
    const { doneAt: _done, waiting: _mark, reaskedAs: _as, ...note } = doc.data() as Record<string, unknown>;
    const again = notes.doc();
    batch.set(again, { ...note, at: Timestamp.fromMillis(nowMs), waiting: true, reaskedFrom: doc.id });
    batch.update(doc.ref, { waiting: FieldValue.delete(), reaskedAs: again.id });
    writes += 2;
  }
  if (writes > 0) await batch.commit();
  return waiting;
}

const realNoteWaiting = () => noteWaiting();

/** The full paths of the files in a list's own published folder (its smaller copies among them). */
export async function publishedFilesOf(listId: string): Promise<string[]> {
  const [files] = await getStorage().bucket().getFiles({ prefix: `published/${listId}/` });
  return files.map((file) => file.name);
}

/** Writing notes and calling the real site; never the real site from the emulator. */
export function realPurgeNoteTools(): PurgeNoteTools {
  return {
    askPurge: async (purge) => {
      await getFirestore().collection(WEB_CDN_PURGES).add({ at: FieldValue.serverTimestamp(), ...purge, waiting: true });
    },
    callPurge: () => (isDemoEmulator() ? Promise.resolve() : callWebCdnPurge()),
  };
}

/** Calls the site's route; anything but a 2xx answer within [waitMs] is an error. */
export async function callWebCdnPurge(fetcher: typeof fetch = fetch, waitMs: number = WEB_CDN_PURGE_WAIT_MS): Promise<void> {
  const answer = await fetcher(WEB_CDN_PURGE_URL, { method: "POST", signal: AbortSignal.timeout(waitMs) });
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
}

export function realTakedownPictureTools(discardCopies: (listId: string) => Promise<string[]>): TakedownPictureTools {
  return {
    ownFiles: publishedFilesOf,
    discardOwn: (listId) => discardPublished(listId),
    discardCopies,
    ...realPurgeNoteTools(),
  };
}
