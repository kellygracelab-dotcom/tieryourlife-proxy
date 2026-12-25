import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { markedRun } from "./jobRuns";
import { decideSweep, picturesOfBoard, picturesOfStarted, type StoredPicture } from "./pictures";
import { STARTED_PATH } from "./started";
import { RETIRED_AT, retiredAtOf } from "./publishedPictures";
import { MAX_BOARDS_PER_ACCOUNT } from "./sync";
import { sweepRemovedPhotos } from "./facePhoto";

/**
 * Storage knows nothing about boards, so nothing else deletes these; without
 * this the pictures of every removed card stay forever and the bill grows.
 *
 * Since 03.12.2026 (Codex audit PX23) the accounts with uploads and no kept board are swept too, found from
 * the bucket's `users/{uid}/` folders: a signed-in account's unclaimed uploads are marked as any other's,
 * and removed only while the owner's switch `config/pictureSweep.boardlessAccounts` is true (until then
 * they are counted as held). A guest's go with the guest (`sweepGuests`); an account Auth does not know,
 * or cannot answer for, is left alone.
 */
export const PICTURE_SWEEP_SWITCH = "config/pictureSweep";

export const sweepPictures = onSchedule(
  {
    schedule: "every 24 hours",
    timeZone: "Etc/UTC",
    region: "europe-west1",
    timeoutSeconds: 540,
    memory: "512MiB",
  },
  () => markedRun("sweepPictures", async (run) => {
    const nowMs = Date.now();
    const db = getFirestore();
    const bucket = getStorage().bucket();

    const totals = { retired: 0, unretired: 0, removed: 0, keptAtLimit: 0, held: 0 };
    let accounts = 0;

    // Driven by who has boards rather than who has files: an account with no
    // boards has nothing to compare against, and a failed read is no reason to delete.
    const owners = await db.collectionGroup("boards").select().get();
    const uids = new Set(
      owners.docs
        .map((doc) => doc.ref.parent.parent?.id)
        .filter((uid): uid is string => typeof uid === "string"),
    );

    for (const uid of uids) {
      accounts++;
      const one = await sweepAccount(bucket, db, uid, nowMs);
      totals.retired += one.retired;
      totals.unretired += one.unretired;
      totals.removed += one.removed;
      totals.keptAtLimit += one.keptAtLimit;
    }

    // Accounts with uploads and no kept board (PX23).
    const boardless = { accounts: 0, guests: 0, unknown: 0 };
    const removeBoardless = (await db.doc(PICTURE_SWEEP_SWITCH).get().catch(() => null))?.get("boardlessAccounts") === true;
    const uploaders = await uploadOwners(bucket).catch((error) => {
      console.warn("Upload owners not listed", error);
      run.trouble("uploadOwners", error);
      return [] as string[];
    });
    for (const uid of uploaders) {
      if (uids.has(uid)) continue;
      const kind = await accountKind(uid);
      if (kind === "guest") {
        boardless.guests++;
        continue;
      }
      if (kind !== "account") {
        boardless.unknown++;
        continue;
      }
      boardless.accounts++;
      const one = await sweepAccount(bucket, db, uid, nowMs, { remove: removeBoardless });
      totals.retired += one.retired;
      totals.unretired += one.unretired;
      totals.removed += one.removed;
      totals.held += one.held;
    }

    // Face photos removed with "Remove your photo" whose Undo window is over (`facePhoto.ts`).
    const removedFaces = await sweepRemovedPhotos(nowMs).catch((error) => {
      console.warn("Removed face photos not swept", error);
      run.trouble("facePhotos", error);
      return 0;
    });

    console.log(`Picture sweep: ${totals.removed} unclaimed pictures removed, ${totals.retired} marked, ${totals.unretired} named again, ${totals.keptAtLimit} kept for accounts at the board limit, across ${accounts} accounts; ${removedFaces} removed face photos`);
    console.log(`Picture sweep without boards: ${JSON.stringify({ ...boardless, removing: removeBoardless, held: totals.held })}`);
  }),
);

interface AccountSweep {
  retired: number;
  unretired: number;
  removed: number;
  keptAtLimit: number;
  /** Due to go, kept while removing is switched off for the account. */
  held: number;
}

/** The uids that have a folder under `users/` in the bucket, a page of folders at a time. */
export async function uploadOwners(bucket: { getFiles(query: Record<string, unknown>): Promise<unknown[]> }): Promise<string[]> {
  const uids: string[] = [];
  let pageToken: string | undefined;
  do {
    const answer = await bucket.getFiles({ prefix: "users/", delimiter: "/", autoPaginate: false, maxResults: 1000, ...(pageToken ? { pageToken } : {}) });
    const page = (answer[2] ?? {}) as { prefixes?: unknown; nextPageToken?: unknown };
    for (const prefix of Array.isArray(page.prefixes) ? page.prefixes : []) {
      const uid = typeof prefix === "string" ? prefix.slice("users/".length).replace(/\/$/, "") : "";
      if (uid !== "") uids.push(uid);
    }
    pageToken = typeof page.nextPageToken === "string" && page.nextPageToken !== "" ? page.nextPageToken : undefined;
  } while (pageToken !== undefined);
  return uids;
}

/** A signed-in account, a guest, gone from Auth, or not known now (Auth did not answer). */
export async function accountKind(uid: string): Promise<"account" | "guest" | "gone" | "unknown"> {
  try {
    const user = await getAuth().getUser(uid);
    return user.providerData.length > 0 ? "account" : "guest";
  } catch (error) {
    return (error as { code?: unknown } | null)?.code === "auth/user-not-found" ? "gone" : "unknown";
  }
}

/** What sweeping one account needs of the bucket: its files, each one's metadata, marking and deletion. */
type SweptBucket = { getFiles(options: { prefix: string }): Promise<[SweptFile[], ...unknown[]]> };
interface SweptFile {
  name: string;
  metadata: { timeCreated?: string; metadata?: Record<string, unknown> | null };
  setMetadata(metadata: { metadata: Record<string, string | null> }): Promise<unknown>;
  delete(): Promise<unknown>;
}
type SweptDb = Pick<FirebaseFirestore.Firestore, "collection">;

/**
 * The account's boards as they are now: the picture ids they name, and whether it keeps as many as it may.
 * Its Continue entries' pictures count as named too (PX23).
 */
async function boardsNaming(db: SweptDb, uid: string): Promise<{ referenced: Set<string>; atLimit: boolean }> {
  const account = db.collection("accounts").doc(uid);
  const [boards, started] = await Promise.all([account.collection("boards").get(), account.collection(STARTED_PATH).get()]);
  const referenced = new Set<string>();
  started.forEach((entry) => picturesOfStarted(entry.data(), uid).forEach((id) => referenced.add(id)));
  let live = 0;
  boards.forEach((board) => {
    if (board.get("deleted") !== true) live++;
    picturesOfBoard(board.data(), uid).forEach((id) => referenced.add(id));
  });
  // Every board the account may keep is kept, so any further ones live only on its devices (20.11.2026).
  return { referenced, atLimit: live >= MAX_BOARDS_PER_ACCOUNT };
}

export async function sweepAccount(
  bucket: SweptBucket,
  db: SweptDb,
  uid: string,
  nowMs: number,
  { remove = true }: { remove?: boolean } = {},
): Promise<AccountSweep> {
  const done: AccountSweep = { retired: 0, unretired: 0, removed: 0, keptAtLimit: 0, held: 0 };
  const prefix = `users/${uid}/pictures/`;
  const [files] = await bucket.getFiles({ prefix });
  if (files.length === 0) {
    return done;
  }

  const { referenced, atLimit } = await boardsNaming(db, uid);

  const stored: StoredPicture[] = files.map((file) => ({
    id: file.name.slice(prefix.length),
    uploadedAtMs: Date.parse(file.metadata.timeCreated ?? "") || nowMs,
    retiredAtMs: retiredAtOf((file.metadata.metadata ?? null) as Record<string, unknown> | null),
  }));
  const decision = decideSweep(stored, referenced, nowMs, atLimit);
  // The boards read again right before anything is deleted (B08, 03.12.2026): the listing and the marking
  // take a while, and a board saved meanwhile (one restored from the trash, a device catching up) may name
  // a picture again. Such a one is named again, not deleted; at the limit now, nothing goes.
  if (decision.remove.length > 0) {
    const now = await boardsNaming(db, uid);
    const namedAgain = decision.remove.filter((id) => now.referenced.has(id));
    decision.unretire.push(...namedAgain);
    decision.remove = now.atLimit ? [] : decision.remove.filter((id) => !now.referenced.has(id));
  }
  if (atLimit) done.keptAtLimit = stored.filter((picture) => picture.retiredAtMs !== null && !referenced.has(picture.id)).length;
  if (!remove) {
    done.held = decision.remove.length;
    decision.remove = [];
  }

  const byId = new Map(files.map((file) => [file.name.slice(prefix.length), file]));
  const mark = (id: string, value: string | null) =>
    Promise.resolve()
      .then(() => byId.get(id)!.setMetadata({ metadata: { [RETIRED_AT]: value } }))
      .then(() => true, (error) => (console.warn(`Could not mark ${prefix}${id}`, error), false));
  await Promise.all([
    ...decision.retire.map((id) => mark(id, String(nowMs)).then((ok) => ok && done.retired++)),
    ...decision.unretire.map((id) => mark(id, null).then((ok) => ok && done.unretired++)),
    ...decision.remove.map((id) =>
      byId.get(id)!.delete().then(() => done.removed++, (error) => console.warn(`Could not delete ${prefix}${id}`, error)),
    ),
  ]);
  return done;
}
