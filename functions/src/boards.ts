import { onRequest } from "firebase-functions/v2/https";
import { FieldPath, FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import type { Response } from "express";
import { requireAppCheck } from "./appCheck";
import { ERASED_ACCOUNTS, requireUser, type Identity } from "./auth";
import { eraseAccount } from "./erase";
import { watchRequest } from "./stats";
import { STARTED_PATH, startedRoute } from "./started";
import { SETTINGS_PATH, settingsRoute } from "./settings";
import { originState } from "./boardOrigin";
import { deleteNotes, NO_NOTES, readStoredNotes, sameTexts, settleNotes, writeNotes, type CardNotes, type NotesMark } from "./cardNotes";
import { copiesOnBoard, copiesShown, copyToShared, fitsWithCopies, withBoardCopies } from "./boardPictures";
import { catalogueCopyTools } from "./cataloguePictures";
import { realOutsideTools } from "./outsidePictures";
import { copySwitches } from "./pictureCopies";
import { stillToCopy, type ShownPictures } from "./pictureCopyUpkeep";
import {
  BOARD_PAGE_SIZE,
  MAX_BOARDS_PER_ACCOUNT,
  MAX_BOARD_BYTES,
  cleanDeviceName,
  decideStore,
  decideWrite,
  displayModeOf,
  livePlay,
  playFromDocument,
  playToDocument,
  playAfterWrite,
  preservedPlayFingerprint,
  type Favourite,
  type StoreRejection,
  type StoredBoard,
  type StoredPlay,
} from "./sync";

/**
 * The copy of someone's boards that outlives their phone, written here rather
 * than by the app talking to Firestore: `firestore.rules` deny everything on
 * purpose.
 *
 *   accounts/{uid}/boards/{boardUid}
 *
 * The board's uid is the device's own, so the same board from two phones
 * lands on one document.
 */

const ACCOUNTS = "accounts";
const BOARDS = "boards";

/** Not a board: the whole account, and everything this service holds about it. */
const ACCOUNT = "account";

interface BoardDocument extends Partial<Omit<StoredBoard, "play">> {
  /** A game under way, its answers stored flat; see `playToDocument`. */
  play?: StoredPlay;
  /** Only a large game's storage changes; the public/private API shape does not. */
  separatePlay?: true;
  /** The cards' own texts, always apart from the board (`cardNotes.ts`); absent when no card has one. */
  separateNotes?: NotesMark;
  /** Bumped by this file on every accepted write. Never sent by a device. */
  revision: number;
  updatedAt?: Timestamp;
  /** What the last device to write it called itself. */
  deviceName: string | null;
  /** True on a board the account has thrown away; nothing else is left. */
  deleted: boolean;
  /** On a marker: why the board is gone (`BoardRemoval`); absent on markers from before 15.11.2026, read as "cloud". */
  removal?: BoardRemoval;
}

/**
 * Why a board the account kept is gone, so the other devices know what to do
 * with their own copy (since 15.11.2026):
 * - "forever": its owner deleted it for good (emptied the trash, deleted it
 *   for good): it goes from every device too.
 * - "cloud": only the account's copy went (the back-up switched off, "Stop and
 *   delete"); the devices keep theirs. Also every marker from before.
 */
export type BoardRemoval = "forever" | "cloud";

/** The `removal` a DELETE asks for: "cloud" when it names none (every client before 15.11.2026), null for anything else. */
export function readRemoval(raw: unknown): BoardRemoval | null {
  if (raw === undefined) return "cloud";
  return raw === "forever" || raw === "cloud" ? raw : null;
}

/** A marker's removal after another DELETE: "forever" is never taken back. */
export function removalAfter(stored: BoardRemoval | undefined, asked: BoardRemoval): BoardRemoval {
  return stored === "forever" ? "forever" : asked;
}

/** What a marker says about why the board is gone; nothing on a live board. */
function removalOf(data: BoardDocument): { removal?: BoardRemoval } {
  return data.deleted === true ? { removal: data.removal ?? "cloud" } : {};
}

function refuse(response: Response, rejection: StoreRejection): void {
  switch (rejection.reason) {
    case "not_signed_in":
      response.status(403).json({ error: "Sign in to keep your boards", code: "NOT_SIGNED_IN" });
      return;
    case "too_many_boards":
      response
        .status(409)
        .json({ error: `An account keeps up to ${MAX_BOARDS_PER_ACCOUNT} boards`, code: "TOO_MANY_BOARDS" });
      return;
    case "too_large":
      response.status(413).json({ error: rejection.detail, code: "TOO_LARGE" });
      return;
    case "invalid":
      response.status(400).json({ error: rejection.detail, code: "INVALID" });
      return;
  }
}

function boardsOf(uid: string): FirebaseFirestore.CollectionReference {
  return getFirestore().collection(ACCOUNTS).doc(uid).collection(BOARDS);
}

/** The star a board keeps, or null when no device has sent one. */
function favouriteOf(data: Partial<Pick<StoredBoard, "favouritedAt" | "favouriteChangedAt">> | null | undefined): Favourite | null {
  if (typeof data?.favouriteChangedAt !== "number") return null;
  return { favouritedAt: typeof data.favouritedAt === "number" ? data.favouritedAt : null, favouriteChangedAt: data.favouriteChangedAt };
}

/** The board as a device receives it. A game a month old or more is left out, as if there were none. */
export function toFullBoard(id: string, data: BoardDocument, nowMs: number = Date.now(), notes: CardNotes = NO_NOTES) {
  const play = livePlay(playFromDocument(data.play), nowMs);
  return {
    uid: id,
    revision: data.revision,
    updatedAt: data.updatedAt?.toMillis() ?? 0,
    deviceName: data.deviceName ?? null,
    deleted: data.deleted === true,
    ...removalOf(data),
    fingerprint: data.fingerprint ?? null,
    title: data.title ?? "",
    displayMode: displayModeOf(data.displayMode),
    category: data.category ?? null,
    coverImageUrl: data.coverImageUrl ?? null,
    coverImageUrls: data.coverImageUrls ?? [],
    ...(data.coverFocus ? { coverFocus: data.coverFocus } : {}),
    authorName: data.authorName ?? null,
    publishedId: data.publishedId ?? null,
    ...(typeof data.publishedRevision === "number" ? { publishedRevision: data.publishedRevision } : {}),
    ...(typeof data.topicId === "string" ? { topicId: data.topicId } : {}),
    deletedAt: data.deletedAt ?? null,
    tiers: data.tiers ?? [],
    items: (data.items ?? []).map((item) => {
      const note = notes.get(item.uid);
      return note === undefined ? item : { ...item, note };
    }),
    ...(data.anonymous === true ? { anonymous: true } : {}),
    ...(data.coverPictureId ? { coverPictureId: data.coverPictureId } : {}),
    ...(play === null ? {} : { play }),
    ...(data.takenFrom ? { takenFrom: data.takenFrom } : {}),
    ...(data.origin ? { origin: data.origin } : {}),
    ...(data.rankingChoice ? { rankingChoice: data.rankingChoice } : {}),
    ...(favouriteOf(data) ?? {}),
  };
}

/**
 * What the index names. Enough for a device to decide whether it needs the
 * board itself: which boards exist, and how far along each one is. Downloading
 * two hundred boards to find that none of them changed is the thing this
 * avoids.
 */
export function toIndexEntry(id: string, data: BoardDocument) {
  return {
    uid: id,
    revision: data.revision,
    updatedAt: data.updatedAt?.toMillis() ?? 0,
    deviceName: data.deviceName ?? null,
    deleted: data.deleted === true,
    ...removalOf(data),
    fingerprint: data.fingerprint ?? null,
    title: data.title ?? "",
    itemCount: data.items?.filter((item) => item.deletedAt === null).length ?? 0,
    ...(favouriteOf(data) ?? {}),
    // How many cards have a text: a device updated to a version that knows them reads again the boards it took without.
    ...(data.separateNotes === undefined ? {} : { notes: data.separateNotes.cards }),
  };
}

export const boards = onRequest(
  {
    region: "europe-west1",
    timeoutSeconds: 30,
    memory: "256MiB",
    maxInstances: 10,
  },
  async (request, response) => {
    // Every answer, an error too, is about one account or costs a call: no cache may keep it (22.11.2026).
    response.setHeader("Cache-Control", "no-store");
    // Usage statistics: server errors and erased accounts, counted without who (`stats.ts`, 20.11.2026).
    watchRequest("boards", request, response, request.path.replace(/^\/+|\/+$/g, "").split("/").filter((part) => part !== "boards" && part.length > 0));
    if (!(await requireAppCheck(request, response))) {
      return;
    }

    // Everything after /boards is at most one board's uid. There are no verbs
    // here: a board is read, written whole, or thrown away.
    const segments = request.path
      .replace(/^\/+|\/+$/g, "")
      .split("/")
      .filter((part) => part !== "boards" && part.length > 0);
    const id = segments[0] ?? "";
    const hasId = id.length > 0;
    // Board ids are Firestore's twenty characters, so this word can never be
    // one, the same way "face" and "follow" cannot be a list id.
    const aboutTheAccount = id === ACCOUNT;

    const identity = await requireUser(request, response, { evenIfErased: erasesTheAccount(request.method, segments) });
    if (!identity) {
      return;
    }
    // Somebody else's lists the account began (`started.ts`): a word, like "account", no board id can be.
    if (id === STARTED_PATH) {
      try {
        return await startedRoute(request, response, identity, segments);
      } catch (error) {
        console.error("Begun-list request failed", error);
        return void response.status(503).json({ error: "Unavailable", code: "UNAVAILABLE" });
      }
    }
    // What the account chose for how the app looks (`settings.ts`): another word no board id can be.
    if (id === SETTINGS_PATH) {
      try {
        return await settingsRoute(request, response, identity, segments);
      } catch (error) {
        console.error("Settings request failed", error);
        return void response.status(503).json({ error: "Unavailable", code: "UNAVAILABLE" });
      }
    }
    if (segments.length > 1) {
      return void response.status(404).json({ error: "No such address" });
    }

    try {
      switch (request.method) {
        case "GET":
          return hasId
            ? await readOne(response, identity, id)
            : await readIndex(response, identity, singleParam(request.query.after));
        case "PUT":
          return hasId
            ? await write(response, identity, id, request.body)
            : void response.status(400).json({ error: "Which board?" });
        case "DELETE":
          if (aboutTheAccount) {
            return await erase(response, identity);
          }
          if (!hasId) return void response.status(400).json({ error: "Which board?" });
          {
            const removal = readRemoval(request.query.removal);
            if (removal === null) {
              return void response.status(400).json({ error: "removal is forever or cloud", code: "INVALID", detail: "removal" });
            }
            return await forget(response, identity, id, removal);
          }
        default:
          return void response.status(405).json({ error: "Use GET, PUT or DELETE" });
      }
    } catch (error) {
      console.error("Board request failed", error);
      response.status(503).json({ error: "Unavailable", code: "UNAVAILABLE" });
    }
  },
);

/** `DELETE /boards/account` and nothing else: the one write an erased account's token may still make, to finish erasing. */
export function erasesTheAccount(method: string, segments: readonly string[]): boolean {
  return method === "DELETE" && segments.length === 1 && segments[0] === ACCOUNT;
}

/**
 * Offered inside the app because Google requires an app that creates
 * accounts to let somebody end one from the same place. Refused for a guest:
 * the sweep takes an abandoned guest away by itself.
 */
async function erase(response: Response, identity: Identity): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }
  await eraseAccount(identity.uid);
  response.status(204).send();
}

function singleParam(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
}

/**
 * A short page is the last one. A full page might be, and costs one empty
 * fetch to find out.
 */
export function nextCursor(pageIds: string[], pageSize: number = BOARD_PAGE_SIZE): string | null {
  return pageIds.length === pageSize ? pageIds[pageIds.length - 1] : null;
}

async function readIndex(response: Response, identity: Identity, after: string | null): Promise<void> {
  // A guest has nothing here and never will, so this is an empty answer rather
  // than a refusal: asking is what the app does on every start, and a 403 on
  // every start is an error where there is no error.
  if (identity.isAnonymous) {
    response.setHeader("Cache-Control", "no-store");
    return void response.status(200).json({ boards: [], next: null });
  }

  const collection = boardsOf(identity.uid);
  let query: FirebaseFirestore.Query = collection.orderBy(FieldPath.documentId());
  if (after) {
    query = query.startAfter(after);
  }

  const snapshot = await query.limit(BOARD_PAGE_SIZE).get();
  const entries = snapshot.docs.map((doc) => toIndexEntry(doc.id, doc.data() as BoardDocument));

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    boards: entries,
    next: nextCursor(entries.map((entry) => entry.uid)),
  });
}

export async function readOne(response: Response, identity: Identity, id: string): Promise<void> {
  const board = await fullBoard(boardsOf(identity.uid).doc(id));
  if (board === null) {
    return void response.status(404).json({ error: "No such board", code: "NOT_FOUND" });
  }
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(board);
}

/** Read board, auxiliary game and card texts in one consistent snapshot, never quietly lose either. */
async function fullBoard(ref: FirebaseFirestore.DocumentReference) {
  return getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return null;
    const data = snapshot.data() as BoardDocument;
    const [play, { notes }] = await Promise.all([storedGame(transaction, ref, data), readStoredNotes(transaction, ref, data.separateNotes)]);
    return toFullBoard(snapshot.id, { ...data, play }, Date.now(), notes);
  });
}

async function storedGame(transaction: FirebaseFirestore.Transaction, ref: FirebaseFirestore.DocumentReference, data: BoardDocument) {
  if (!data.separatePlay) return data.play;
  const game = await transaction.get(ref.parent.parent!.collection("plays").doc(ref.id));
  if (!game.exists || game.get("revision") !== data.revision || playFromDocument(game.get("play")) === null) {
    throw new Error("The board's saved game is unavailable");
  }
  return game.get("play") as StoredPlay;
}

/** New catalogue pictures a write may copy, and how long it may spend on them; the daily upkeep copies the rest. */
const BOARD_COPIES_PER_WRITE = 40;
const BOARD_COPY_WINDOW_MS = 6_000;

/**
 * The shared copies of the catalogue pictures a board's body shows
 * (`boardPictures.ts`), by catalogue address: those the stored board already
 * shows, then new ones within this write's allowance. Never fails a write.
 */
async function copiesFor(uid: string, source: Record<string, unknown>, ref: FirebaseFirestore.DocumentReference): Promise<Map<string, string>> {
  try {
    const switches = await copySwitches();
    const pictures = {
      items: Array.isArray(source.items) ? source.items : [],
      coverImageUrl: typeof source.coverImageUrl === "string" ? source.coverImageUrl : null,
      previewImages: Array.isArray(source.coverImageUrls) ? source.coverImageUrls.filter((url): url is string => typeof url === "string") : [],
    } as ShownPictures;
    const wanted = stillToCopy(pictures, switches);
    if (wanted.length === 0) return new Map();
    const known = copiesOnBoard((await ref.get()).get("items"));
    const fresh = wanted.filter((url) => !known.has(url)).slice(0, BOARD_COPIES_PER_WRITE);
    const made = await copyToShared(fresh, catalogueCopyTools(realOutsideTools(uid)), BOARD_COPY_WINDOW_MS);
    return new Map([...known, ...made]);
  } catch (error) {
    console.warn(`Board pictures not copied: ${(error as Error).message}`);
    return new Map();
  }
}

export async function write(
  response: Response,
  identity: Identity,
  id: string,
  body: unknown,
): Promise<void> {
  const source = (body ?? {}) as Record<string, unknown>;
  const ref = boardsOf(identity.uid).doc(id);

  const copies = identity.isAnonymous ? new Map<string, string>() : await copiesFor(identity.uid, source, ref);
  const now = Date.now();
  type Answer = { rejection: StoreRejection } | { status: number; body: object };
  const answer: Answer = await getFirestore().runTransaction(async (transaction): Promise<Answer> => {
    const erased = await transaction.get(getFirestore().collection(ERASED_ACCOUNTS).doc(identity.uid));
    if (erased.exists) return { status: 401, body: { error: "This account was deleted", code: "ACCOUNT_ERASED" } };
    const existing = await transaction.get(ref);
    const stored = existing.exists ? existing.data() as BoardDocument : null;
    // The limit is on live boards, and only a write that makes one live counts against it: a new board or one
    // back from its deletion marker. Counted in the transaction (a count reads one document per thousand), so two
    // boards coming back at once cannot both take the last place; an edit of a live board reads nothing for it
    // and is never refused, even over the limit (Codex audit PX16, B13, 03.12.2026).
    const live = stored !== null && stored.deleted !== true;
    const kept = identity.isAnonymous || live ? 0 : (await transaction.get(boardsOf(identity.uid).where("deleted", "==", false).count())).data().count;
    const previous = stored ? await storedGame(transaction, ref, stored) : undefined;
    const texts = await readStoredNotes(transaction, ref, stored?.separateNotes);
    const decision = decideStore({ body, nowMs: now, storedCoverPictureId: stored?.coverPictureId ?? null,
      storedCoverFocus: stored?.coverFocus ?? null,
      storedPictureFocus: new Map((stored?.items ?? []).filter((item) => item.pictureFocus !== undefined).map((item) => [item.uid, item.pictureFocus!])),
      storedOrigin: { ...(stored?.origin ? { origin: stored.origin } : {}), ...(stored?.takenFrom ? { takenFrom: stored.takenFrom } : {}), ...(stored?.rankingChoice ? { rankingChoice: stored.rankingChoice } : {}) },
      storedSourceIndexes: new Map((stored?.items ?? []).filter((item) => item.sourceIndex !== undefined).map((item) => [item.uid, item.sourceIndex!])),
      storedCatalogueIds: new Map((stored?.items ?? []).filter((item) => item.catalogueId !== undefined).map((item) => [item.uid, { id: item.catalogueId!, title: item.title }])),
      storedFavourite: favouriteOf(stored),
      storedPublication: {
        publishedId: stored?.publishedId ?? null,
        ...(typeof stored?.publishedRevision === "number" ? { publishedRevision: stored.publishedRevision } : {}),
        ...(typeof stored?.topicId === "string" ? { topicId: stored.topicId } : {}),
      },
      isAnonymous: identity.isAnonymous, boardsAlreadyKept: kept });
    if (!decision.ok) return { rejection: decision };
    const settled = settleNotes(source.items, texts.notes, now);
    if (!settled.ok) return { rejection: settled };
    // Catalogue pictures shown from our shared copies, when the board still fits; revision and fingerprint stay the device's.
    // A legacy writer's state is fingerprinted as sent: whether this write's copies come out as the last one's (the
    // switch, the window, the allowance of forty) must not turn its retry into a conflict (15.11.2026).
    const sent = decision.board;
    const pictured = withBoardCopies(decision.board, copies);
    const moved = pictured !== decision.board && fitsWithCopies(pictured) ? copiesShown(decision.board, pictured, copies) : new Map<string, string>();
    if (moved.size > 0) decision.board = pictured;
    if (source.play !== undefined && source.play !== null && decision.board.play === undefined) {
      return { rejection: { reason: "invalid", detail: "The saved game is invalid" } };
    }
    const before = livePlay(playFromDocument(previous), now);
    const play = playAfterWrite(source, before);
    const changedGame = JSON.stringify(before) !== JSON.stringify(play);
    const fingerprint = preservedPlayFingerprint(source, sent, play, settled);
    const changedMetadata = originState(stored) !== originState(decision.board);
    // The star is outside the fingerprint, so a new star from a device behind is a conflict to merge, never "already".
    const changedFavourite = JSON.stringify(favouriteOf(stored)) !== JSON.stringify(favouriteOf(decision.board));
    // A text the sender's fingerprint does not speak of is never answered "already" and lost.
    const changedTexts = !sameTexts(texts.notes, settled.notes);
    const verdict = decideWrite(stored ? { revision: stored.revision, fingerprint: stored.fingerprint ?? null } : null,
      source.basedOn, changedGame || changedMetadata || changedFavourite || changedTexts ? null : fingerprint);
    if (verdict === "already") return { status: 200, body: { uid: id, revision: stored!.revision } };
    if (verdict === "conflict") return { status: 409, body: {
      error: "That board moved on somewhere else", code: "CONFLICT",
      board: toFullBoard(id, { ...stored!, play: previous }, now, texts.notes),
    } };
    const revision = (stored?.revision ?? 0) + 1;
    const { play: _sentPlay, ...board } = decision.board;
    const game = play === null ? null : playToDocument({ ...play, startedAt: Math.min(play.startedAt, now) }, now);
    const separate = game !== null && Buffer.byteLength(JSON.stringify({ ...board, play: game }), "utf8") > MAX_BOARD_BYTES;
    if (game !== null && Buffer.byteLength(JSON.stringify(game), "utf8") > MAX_BOARD_BYTES) {
      return { rejection: { reason: "too_large", detail: "The game is too heavy to keep" } };
    }
    const mark = writeNotes(transaction, ref, { parts: texts.parts, mark: stored?.separateNotes }, settled.notes, revision);
    transaction.set(ref, { ...board, fingerprint,
      ...(mark === undefined ? {} : { separateNotes: mark }),
      ...(game === null ? {} : separate ? { separatePlay: true } : { play: game }),
      revision, deviceName: cleanDeviceName(source.deviceName), deleted: false, updatedAt: FieldValue.serverTimestamp() });
    const gameRef = ref.parent.parent!.collection("plays").doc(id);
    if (separate) transaction.set(gameRef, { revision, play: game });
    else if (stored?.separatePlay) transaction.delete(gameRef);
    return { status: 200, body: { uid: id, revision, ...(moved.size > 0 ? { copies: Object.fromEntries(moved) } : {}) } };
  });
  if ("rejection" in answer) refuse(response, answer.rejection);
  else response.status(answer.status).json(answer.body);
}

/**
 * A marker rather than nothing: otherwise the other phone still has the board
 * and the next sync puts it back.
 */
export async function forget(response: Response, identity: Identity, id: string, removal: BoardRemoval): Promise<void> {
  if (identity.isAnonymous) {
    return void response.status(403).json({ error: "Sign in to keep your boards", code: "NOT_SIGNED_IN" });
  }

  const ref = boardsOf(identity.uid).doc(id);
  const erased = await getFirestore().runTransaction(async (transaction) => {
    const erased = await transaction.get(getFirestore().collection(ERASED_ACCOUNTS).doc(identity.uid));
    if (erased.exists) return true;
    const existing = await transaction.get(ref);
    if (!existing.exists) {
      transaction.delete(ref.parent.parent!.collection("plays").doc(id));
      return false;
    }
    const stored = existing.data() as BoardDocument;
    deleteNotes(transaction, ref, stored.separateNotes);
    transaction.set(ref, {
      revision: (stored.revision ?? 0) + 1,
      deviceName: stored.deviceName ?? null,
      deleted: true,
      removal: removalAfter(stored.removal, removal),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.delete(ref.parent.parent!.collection("plays").doc(id));
    return false;
  });

  if (erased) return void response.status(401).json({ error: "This account was deleted", code: "ACCOUNT_ERASED" });

  response.status(204).send();
}
