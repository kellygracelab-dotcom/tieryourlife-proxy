/*
 * The site makes a picture's small copy the first time somebody asks for it and keeps it (Web #294:
 * beside the picture in Storage; a collage in share/c/{id}/). A freshly published list of 117 cards
 * opened first took 5.5 s at the median, 6.9 s for all, against 1.1 s once the copies were there (Web,
 * Coordinator, 28.11.2026). So after a publication or an Update the proxy asks the site for them itself,
 * in the background, a few at a time: the first visitor finds them made.
 *
 * What the site's pages ask for (Web, src/lib/pictureSize.ts, a copy at least twice the shown width):
 * a card's picture at /img/200 (64 CSS px tiles), a collage cell's at /img/400 (200 CSS px), and the
 * feed card's collage at its own `collageUrl`; a card also at /img/800 and /img/1200 for the duel and for
 * screens that want more. A cover and the game modes read the original, which the
 * site sends as it is: nothing to make.
 *
 * And the picture a chat shows for the list's link (25.12.2026): its first drawing takes 2.4-4.9 s, and the
 * first chat may not wait. In English, which a chat that names no language gets, and in the author's.
 * Its address is the one the list's page gives (`og:image`), as the site alone knows its look.
 *
 * A job per list and revision in `pictureWarmJobs`, done by the `warmPictures` trigger
 * (src/pictureWarmJobs.ts). Nothing waits for it and nothing fails with it: a copy not made now is made on
 * its first view, as before. No retries. The emulator never asks the real site.
 *
 * Each revision is warmed once (Codex audit PX22, 03.12.2026): a job is queued only if it is not there
 * already, the trigger takes it in a transaction before it asks anything (an event delivered twice finds
 * it taken), and a done job stays [WARM_RECEIPT_DAYS] days as its receipt with what it asked, so the
 * same revision queued again in that time asks nothing. The nightly `sweepGuests` removes older ones.
 */

import { FieldValue, getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { isDemoEmulator } from "./emulator";
import { bucketPathOf } from "./publicMedia";
import { langOf } from "./pushTokens";

export const PICTURE_WARM_JOBS = "pictureWarmJobs";
const SITE = "https://tieryourlife.com";
const SITE_IMG = `${SITE}/img/`;
/** A card's tile copy, and a collage cell's. */
export const CARD_WIDTH = 200;
export const PREVIEW_WIDTH = 400;
/**
 * The version the site's pages put on a published picture's address (Web `PICTURES_VERSION` in
 * src/lib/pictureSize.ts): the CDN keeps a picture under its whole address, so the warm-up asks exactly
 * what a browser asks. Raised with the site when pictures are replaced in place (?v=2, then ?v=3 after the 1200 px catch-up, both 28.11.2026).
 */
export const PICTURES_VERSION = "?v=3";
/** The duel's card, sharp on a phone (Web #300, 28.11.2026). */
export const DUEL_WIDTH = 800;
/**
 * The site's largest copy (Web, 29.11.2026): the duel on a phone of 2.6 pixels to a point and a wide
 * picture take it instead of the original.
 */
export const LARGEST_WIDTH = 1200;
/** At most this many asked at once: the site's function draws them on one vCPU. */
export const WARM_AT_ONCE = 3;
/** Under Hosting's 60 s. */
export const WARM_WAIT_MS = 30_000;
/** More pictures than any list holds; a job never outlives its trigger's 540 s. */
export const WARM_MOST = 300;
export const WARM_USER_AGENT = "TierYourLife-Proxy warm-up";
/** How long a done job is kept as the receipt that its revision was warmed. */
export const WARM_RECEIPT_DAYS = 3;
const DAY_MS = 86_400_000;
const DELETE_BATCH = 400;

/** Firestore's answer to `create` of a document that is there: gRPC ALREADY_EXISTS. */
const alreadyExists = (error: unknown): boolean => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 6 || code === "already-exists" || code === "ALREADY_EXISTS";
};

export interface PictureWarmJob {
  listId: string;
  revision: number | string;
  /** Bucket paths under `published/` of card pictures. */
  cards: string[];
  /** Bucket paths under `published/` of collage pictures. */
  previews: string[];
  /** The languages to draw the link's picture in; none after a change that leaves it as it was. */
  linkLanguages?: string[];
}

/**
 * The languages a list's link is drawn in: English, and its author's where the publication's headers tell it,
 * `X-TYL-Locale` from the clients or a browser's first `Accept-Language`.
 */
export function linkLanguagesOf(locale: string | undefined, accepted?: string): string[] {
  const own = langOf(locale) ?? langOf(accepted?.split(",")[0]?.split(";")[0]?.trim());
  return own === null || own.toLowerCase().split("-")[0] === "en" ? ["en"] : [own, "en"];
}

/** The `published/` bucket paths among [urls], each once, in order. */
export function warmPathsOf(urls: readonly (string | null | undefined)[]): string[] {
  const paths = urls.flatMap((url) => {
    const path = typeof url === "string" ? bucketPathOf(url) : null;
    return path !== null && path.startsWith("published/") ? [path] : [];
  });
  return [...new Set(paths)];
}

/** What a list shows that has a copy to make: its cards' pictures and its collage cells. */
export interface WarmShown {
  items: readonly { imageUrl?: string | null }[];
  previewImages: readonly string[];
}

/**
 * The job for a list that went from [before] to [after]: the `published/` pictures [after] shows and
 * [before] did not. A copy made later than the publication (a slow catalogue's, one found again at a
 * new address, the house backfill's) is such a picture (28.11.2026).
 */
export function warmJobBetween(listId: string, revision: number | string, before: WarmShown, after: WarmShown): PictureWarmJob {
  const cardsBefore = new Set(warmPathsOf(before.items.map((item) => item.imageUrl)));
  const previewsBefore = new Set(warmPathsOf(before.previewImages));
  return {
    listId,
    revision,
    cards: warmPathsOf(after.items.map((item) => item.imageUrl)).filter((path) => !cardsBefore.has(path)),
    previews: warmPathsOf(after.previewImages).filter((path) => !previewsBefore.has(path)),
  };
}

/** One job per list and revision: the same revision queued twice is one job. */
export function pictureWarmJobId(listId: string, revision: number | string): string {
  return `${listId}_${revision}`;
}

/**
 * Queues the job. Queued even with no new file: a new order or crop can change the collage address, and the
 * trigger asks for it when the list shows one. A revision queued before (waiting, running or done in the
 * last [WARM_RECEIPT_DAYS] days) is not queued again: one log line says so. Nothing in the emulator; a
 * queue that cannot be written is logged.
 */
export async function queuePictureWarm(job: PictureWarmJob, demo: boolean = isDemoEmulator()): Promise<void> {
  if (demo) return;
  try {
    await getFirestore()
      .collection(PICTURE_WARM_JOBS)
      .doc(pictureWarmJobId(job.listId, job.revision))
      .create({ ...job, cards: job.cards.slice(0, WARM_MOST), previews: job.previews.slice(0, WARM_MOST), queuedAt: FieldValue.serverTimestamp() });
  } catch (error) {
    if (alreadyExists(error)) {
      console.log(`Picture warm-up already queued ${JSON.stringify({ listId: job.listId, revision: job.revision })}`);
      return;
    }
    console.warn("Picture warm-up not queued", error instanceof Error ? error.message : error);
  }
}

/** The site's addresses to ask for: the collage first (the feed's heaviest), then cells, then cards. */
export function warmAddresses(cards: readonly string[], previews: readonly string[], collageUrl: string | null): string[] {
  const shown = cards.slice(0, WARM_MOST);
  return [
    // The collage, and its double size (960 by 600) that screens of two pixels to a point ask for.
    ...(collageUrl === null ? [] : [collageUrl, `${collageUrl}${collageUrl.includes("?") ? "&" : "?"}s=2`]),
    ...previews.slice(0, WARM_MOST).map((path) => `${SITE_IMG}${PREVIEW_WIDTH}/${path}${PICTURES_VERSION}`),
    ...shown.map((path) => `${SITE_IMG}${CARD_WIDTH}/${path}${PICTURES_VERSION}`),
    ...shown.map((path) => `${SITE_IMG}${DUEL_WIDTH}/${path}${PICTURES_VERSION}`),
    ...shown.map((path) => `${SITE_IMG}${LARGEST_WIDTH}/${path}${PICTURES_VERSION}`),
  ];
}

/** The link's picture as the list's page names it, on the site itself; null when it names none. */
export function linkPictureIn(html: string): string | null {
  const named = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1]?.replace(/&amp;/g, "&");
  return named !== undefined && named.startsWith(`${SITE}/og/l/`) ? named : null;
}

/**
 * The addresses of the list's link picture in [languages], each once. The page is asked by an address of
 * [revision]'s own: the edge keeps a page two minutes, and the one from before an Update names the old
 * picture. A page that does not answer leaves its picture to be drawn when it is first asked for.
 */
export async function linkPictures(
  listId: string,
  revision: number | string,
  languages: readonly string[],
  fetcher: typeof fetch = fetch,
  waitMs: number = WARM_WAIT_MS,
): Promise<string[]> {
  const found = await Promise.all(languages.map(async (language) => {
    const address = `${SITE}/l/${encodeURIComponent(listId)}?hl=${encodeURIComponent(language)}&warm=${encodeURIComponent(revision)}`;
    try {
      const page = await fetcher(address, { headers: { "User-Agent": WARM_USER_AGENT }, signal: AbortSignal.timeout(waitMs) });
      const html = await page.text();
      return page.ok ? linkPictureIn(html) : null;
    } catch {
      return null;
    }
  }));
  return [...new Set(found.filter((one) => one !== null))];
}

export interface WarmOutcome {
  asked: number;
  ok: number;
  failed: number;
  /** A few of the failures, as `{status or error} {address}`. */
  failures: string[];
}

/** Asks the site for every address, [atOnce] at a time. */
export async function warmPictures(
  addresses: readonly string[],
  fetcher: typeof fetch = fetch,
  { atOnce = WARM_AT_ONCE, waitMs = WARM_WAIT_MS }: { atOnce?: number; waitMs?: number } = {},
): Promise<WarmOutcome> {
  const outcome: WarmOutcome = { asked: addresses.length, ok: 0, failed: 0, failures: [] };
  let next = 0;
  const fail = (why: string, address: string) => {
    outcome.failed++;
    if (outcome.failures.length < 5) outcome.failures.push(`${why} ${address}`);
  };
  const worker = async () => {
    while (next < addresses.length) {
      const address = addresses[next++];
      try {
        const answer = await fetcher(address, { headers: { "User-Agent": WARM_USER_AGENT }, signal: AbortSignal.timeout(waitMs) });
        // Read to the end: the site keeps the copy once it has drawn it.
        await answer.arrayBuffer();
        if (answer.ok) outcome.ok++;
        else fail(String(answer.status), address);
      } catch (error) {
        fail(error instanceof Error ? error.name : "error", address);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, addresses.length) }, worker));
  return outcome;
}

export interface PictureWarmWork {
  /** The list's `collageUrl` as a reader is told it now, or null (no collage, or the list is gone). */
  collageOf(listId: string): Promise<string | null>;
  /** The addresses of the picture a chat shows for the list's link, in these languages. */
  linkPictures(listId: string, revision: number | string, languages: readonly string[]): Promise<string[]>;
  warm(addresses: readonly string[]): Promise<WarmOutcome>;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

/**
 * Takes the job, asks for its copies, logs one line and keeps the job as the receipt: `doneAt` and the
 * counts. A job already taken (an event delivered again) or gone is left alone, with one log line.
 */
export async function handlePictureWarm(ref: DocumentReference, work: PictureWarmWork, nowMs: number = Date.now()): Promise<void> {
  const taken = await getFirestore().runTransaction(async (transaction) => {
    const job = await transaction.get(ref);
    if (!job.exists) return "gone" as const;
    if (job.get("startedAt") !== undefined) return "taken" as const;
    transaction.update(ref, { startedAt: Timestamp.fromMillis(nowMs) });
    return job.data() ?? {};
  });
  if (typeof taken === "string") {
    console.log(`Picture warm-up skipped ${JSON.stringify({ job: ref.id, reason: taken })}`);
    return;
  }
  const data = taken;
  const listId = typeof data.listId === "string" ? data.listId : null;
  const started = Date.now();
  const languages = strings(data.linkLanguages);
  const [collage, links] = listId === null ? [null, []] : await Promise.all([
    work.collageOf(listId).catch(() => null),
    languages.length === 0 ? [] : work.linkPictures(listId, data.revision as number | string, languages).catch(() => []),
  ]);
  // The link first: its author may be sending it already.
  const addresses = [...links, ...warmAddresses(strings(data.cards), strings(data.previews), collage)];
  const outcome = addresses.length > 0 ? await work.warm(addresses) : { asked: 0, ok: 0, failed: 0, failures: [] };
  console.log(`Picture warm-up ${JSON.stringify({ listId, revision: data.revision ?? null, collage: collage !== null, links: links.length, ...outcome, ms: Date.now() - started })}`);
  await ref
    .update({ doneAt: Timestamp.fromMillis(nowMs + (Date.now() - started)), asked: outcome.asked, ok: outcome.ok, failed: outcome.failed })
    .catch(() => undefined);
}

/** Deletes the jobs queued more than [WARM_RECEIPT_DAYS] ago, done or not; how many. */
export async function sweepWarmReceipts(nowMs: number): Promise<number> {
  const db = getFirestore();
  const before = Timestamp.fromMillis(nowMs - WARM_RECEIPT_DAYS * DAY_MS);
  let removed = 0;
  for (;;) {
    const old = await db.collection(PICTURE_WARM_JOBS).where("queuedAt", "<", before).limit(DELETE_BATCH).get();
    if (old.empty) return removed;
    const batch = db.batch();
    old.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    removed += old.size;
    if (old.size < DELETE_BATCH) return removed;
  }
}
