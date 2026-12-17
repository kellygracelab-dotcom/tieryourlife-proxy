/**
 * Each published list's figures by day (Marketing's decision 17.12.2026, section 4; the Designer's BRIEF v2,
 * «List stats»). One document per list, `listStats/{listId}`:
 *
 *     { listId, d: { "YYYY-MM-DD": { opened?, took?, rankings?, fromNew?, fromFeatured?, inNew?, featured?, estimated? } },
 *       total: { opened, took, rankings } }
 *
 * - **opened**: people who opened the list that UTC day (`GET /lists/{id}` answered 200), each once per list and
 *   day. A reader with an account or a guest account by its uid; a website guest read with App Check alone by a
 *   hash of the day, address and browser, kept two days. Not counted: the list's author, the owner, moderators,
 *   the house, crawlers and the clients' own service reads (`X-TYL-Service`).
 * - **took**: people who took the list (`POST /lists/{id}/taken`), each once per list ever, guests too; not the
 *   author or the team. The list's public `takeCount` stays as it was (accounts only, for hiding and abuse).
 * - **rankings**: rankings of the list published for the first time that day, not by its author or the team.
 * - **fromNew / fromFeatured**: openings counted above whose client said `?from=new|featured`.
 * - **inNew / featured / place**: the list was in New (its first four) / on the feed's top / at this place of Popular
 *   when the day's score was computed (00:20 UTC).
 * - **estimated**: a day before this counting began, filled once from the old per-list counters
 *   (`statsTop/{day}/lists`, since 20.11.2026: every opening and every press, the team's included) and the
 *   rankings' dates. Shown, never mixed up with counted days.
 */

import { createHash } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { addDays, daysFrom, type Day } from "./statsKeys";

export const LIST_STATS = "listStats";
export const LIST_OPENERS = "listOpeners";
export const LIST_TAKERS = "listTakers";
export const LIST_RANKERS = "listRankers";
/** Claimed once, before the estimated days are written, so two runs never write them twice. */
export const POPULAR_BACKFILL = "config/popularBackfill";
/** The daily score's last run and the backfill's mark. */
export const POPULAR_RUN = "config/popularScore";

/** The old per-list counters begin here (CONTRACT.md, usage statistics). */
export const ESTIMATES_FROM: Day = "2026-11-20";

export interface DayFigures {
  opened?: number;
  took?: number;
  rankings?: number;
  fromNew?: number;
  fromFeatured?: number;
  inNew?: boolean;
  featured?: boolean;
  /** The list's place in Popular when that day's score was computed. */
  place?: number;
  estimated?: boolean;
}

export type Figure = "opened" | "took" | "rankings" | "fromNew" | "fromFeatured";
export const FIGURES: readonly Figure[] = ["opened", "took", "rankings", "fromNew", "fromFeatured"];

export interface Sums {
  opened: number;
  took: number;
  rankings: number;
  fromNew: number;
  fromFeatured: number;
}

const zero = (): Sums => ({ opened: 0, took: 0, rankings: 0, fromNew: 0, fromFeatured: 0 });

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** The stored days, each kept only when it is a day. */
export function daysOf(data: Record<string, unknown> | undefined): Map<Day, DayFigures> {
  const out = new Map<Day, DayFigures>();
  const d = data?.d;
  if (d === null || typeof d !== "object") return out;
  for (const [day, value] of Object.entries(d as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || value === null || typeof value !== "object") continue;
    out.set(day, value as DayFigures);
  }
  return out;
}

/** The sums of the days from [from] to [to], both included; every day up to [to] when [from] is null. */
export function sumDays(days: ReadonlyMap<Day, DayFigures>, from: Day | null, to: Day): Sums {
  const sums = zero();
  for (const [day, figures] of days) {
    if ((from !== null && day < from) || day > to) continue;
    for (const figure of FIGURES) sums[figure] += count(figures[figure]);
  }
  return sums;
}

/** The days a period covers and the same number of days just before; `all` has nothing before. */
export interface Window {
  from: Day | null;
  to: Day;
  previous: { from: Day; to: Day } | null;
}

export const PERIODS = ["7", "30", "90", "all"] as const;
export type Period = (typeof PERIODS)[number];
/** The longest period asked by dates. */
export const LONGEST_SPAN = 731;

const isDayText = (value: unknown): value is Day => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;

/** A period ending with [today] (the day so far), or the days asked; null when what was asked is not a period. */
export function windowOf(query: { period?: unknown; from?: unknown; to?: unknown }, today: Day): Window | null {
  if (query.from !== undefined || query.to !== undefined) {
    if (!isDayText(query.from) || !isDayText(query.to) || query.from > query.to || query.to > today) return null;
    const span = daysFrom(query.from, query.to).length;
    if (span > LONGEST_SPAN) return null;
    return { from: query.from, to: query.to, previous: { from: addDays(query.from, -span), to: addDays(query.from, -1) } };
  }
  const period = query.period === undefined || query.period === "" ? "30" : query.period;
  if (!PERIODS.includes(period as Period)) return null;
  if (period === "all") return { from: null, to: today, previous: null };
  const span = Number(period);
  const from = addDays(today, -(span - 1));
  return { from, to: today, previous: { from: addDays(from, -span), to: addDays(from, -1) } };
}

/** The share who took it or published a ranking of those who opened, or null under 20 openings (BRIEF v2). */
export const SHARE_FROM_OPENINGS = 20;
export function tookShare(sums: Pick<Sums, "opened" | "took" | "rankings">): number | null {
  if (sums.opened < SHARE_FROM_OPENINGS) return null;
  return Math.round((Math.min(sums.opened, sums.took + sums.rankings) / sums.opened) * 1000) / 1000;
}

// ---------------------------------------------------------------- who counts

/** Crawlers, link previews, headless browsers and scripts: never a person opening a list. */
const NOT_A_PERSON = /bot\b|bot\/|crawler|spider|slurp|facebookexternalhit|embedly|headlesschrome|lighthouse|pagespeed|curl\/|wget\/|python-requests|go-http-client/i;

/** Whether a read is the clients' own or a machine's, not a person's. */
export function serviceRead(userAgent: string | undefined, serviceHeader: string | undefined): boolean {
  if (typeof serviceHeader === "string" && serviceHeader !== "") return true;
  return typeof userAgent === "string" && NOT_A_PERSON.test(userAgent);
}

/** Who opened, for counting once a day: the uid, or for a reader without one a hash of the day, address and browser. */
export function openerOf(uid: string, guestReader: boolean, day: Day, address: string, userAgent: string): string {
  if (!guestReader) return uid;
  return "g" + createHash("sha256").update(`${day}|${address}|${userAgent}`).digest("hex").slice(0, 32);
}

/** Where the client says the list was opened from, of the two the statistics keep. */
export function openFrom(raw: unknown): "fromNew" | "fromFeatured" | null {
  return raw === "new" ? "fromNew" : raw === "featured" ? "fromFeatured" : null;
}

// ---------------------------------------------------------------- writes

const seen = new Set<string>();
let seenDay: Day | null = null;
const SEEN_MAX = 20_000;

async function addToDay(listId: string, day: Day, figures: Partial<Record<Figure, number>>): Promise<void> {
  const inc = (names: readonly string[]) =>
    Object.fromEntries(Object.entries(figures).filter(([name]) => names.includes(name)).map(([name, n]) => [name, FieldValue.increment(n as number)]));
  const total = inc(["opened", "took", "rankings"]);
  await getFirestore()
    .collection(LIST_STATS)
    .doc(listId)
    .set({ listId, d: { [day]: inc(FIGURES) }, ...(Object.keys(total).length > 0 ? { total } : {}) }, { merge: true });
}

const exists = (error: unknown) => (error as { code?: unknown }).code === 6;

export interface OpenInput {
  listId: string;
  day: Day;
  opener: string;
  from: "fromNew" | "fromFeatured" | null;
}

/** Counts one opening unless this opener was counted for this list that day. Never throws. */
export async function countOpen({ listId, day, opener, from }: OpenInput): Promise<boolean> {
  try {
    if (seenDay !== day) {
      seen.clear();
      seenDay = day;
    }
    // Hashed: the document names nobody, and it goes after two days.
    const key = `${day}_${listId}_${createHash("sha256").update(opener).digest("hex").slice(0, 24)}`;
    if (seen.has(key)) return false;
    if (seen.size >= SEEN_MAX) seen.clear();
    seen.add(key);
    try {
      await getFirestore().collection(LIST_OPENERS).doc(key).create({ day });
    } catch (error) {
      if (exists(error)) return false;
      throw error;
    }
    await addToDay(listId, day, from === null ? { opened: 1 } : { opened: 1, [from]: 1 });
    return true;
  } catch (error) {
    console.warn("List opening not counted", error);
    return false;
  }
}

/** Counts a person taking a list, once per list ever; erasing the account removes the mark (src/erase.ts). Never throws. */
export async function countTook(listId: string, uid: string, day: Day): Promise<boolean> {
  try {
    try {
      await getFirestore().collection(LIST_TAKERS).doc(`${listId}_${uid}`).create({ listId, uid, day });
    } catch (error) {
      if (exists(error)) return false;
      throw error;
    }
    await addToDay(listId, day, { took: 1 });
    return true;
  } catch (error) {
    console.warn("List take not counted", error);
    return false;
  }
}

/**
 * Counts a person's first ranking of a list, once per list ever: deleting it and ranking again counts nothing.
 * Erasing the account removes the mark (src/erase.ts). Never throws.
 */
export async function countRanking(listId: string, uid: string, day: Day): Promise<boolean> {
  try {
    try {
      await getFirestore().collection(LIST_RANKERS).doc(`${listId}_${uid}`).create({ listId, uid, day });
    } catch (error) {
      if (exists(error)) return false;
      throw error;
    }
    await addToDay(listId, day, { rankings: 1 });
    return true;
  } catch (error) {
    console.warn("List ranking not counted", error);
    return false;
  }
}

/** The marks of a day a list was in New or on the feed's top, or null. */
export function placeMarks(day: Day, inNew: boolean, featured: boolean): Record<string, unknown> | null {
  if (!inNew && !featured) return null;
  return { d: { [day]: { ...(inNew ? { inNew: true } : {}), ...(featured ? { featured: true } : {}) } } };
}

/** Removes the openers kept to count once a day, older than yesterday. */
export async function sweepOpeners(today: Day): Promise<number> {
  const db = getFirestore();
  let removed = 0;
  for (let round = 0; round < 250; round++) {
    const old = await db.collection(LIST_OPENERS).where("day", "<", addDays(today, -1)).limit(400).get();
    if (old.empty) break;
    const batch = db.batch();
    for (const doc of old.docs) batch.delete(doc.ref);
    await batch.commit();
    removed += old.size;
    if (old.size < 400) break;
  }
  return removed;
}

/** Estimated days from the old counters, by list: pure, so the rules are tested apart from the reads. */
export function estimatesOf(
  tops: ReadonlyMap<Day, readonly { id: string; views?: unknown; takes?: unknown }[]>,
  rankings: readonly { listId: unknown; uid: unknown; atMs: unknown }[],
  before: Day,
  team: ReadonlySet<string>,
  authorOf: ReadonlyMap<string, string>,
): Map<string, Record<Day, DayFigures>> {
  const byList = new Map<string, Record<Day, DayFigures>>();
  const add = (listId: string, day: Day, figure: Figure, n: number) => {
    if (n <= 0) return;
    const own = byList.get(listId) ?? {};
    const figures = own[day] ?? { estimated: true };
    figures[figure] = (figures[figure] ?? 0) + n;
    own[day] = figures;
    byList.set(listId, own);
  };
  for (const [day, rows] of tops) {
    if (day < ESTIMATES_FROM || day >= before) continue;
    for (const row of rows) {
      add(row.id, day, "opened", count(row.views));
      add(row.id, day, "took", count(row.takes));
    }
  }
  for (const ranking of rankings) {
    if (typeof ranking.listId !== "string" || typeof ranking.uid !== "string" || typeof ranking.atMs !== "number") continue;
    const day = new Date(ranking.atMs).toISOString().slice(0, 10);
    if (day < ESTIMATES_FROM || day >= before || team.has(ranking.uid) || authorOf.get(ranking.listId) === ranking.uid) continue;
    add(ranking.listId, day, "rankings", 1);
  }
  return byList;
}

/**
 * Once: the days before counting began ([before], the first counted day), from the old per-list counters and the
 * rankings' dates, marked estimated. [team] are the uids whose rankings never count.
 */
export async function backfillEstimates(before: Day, team: ReadonlySet<string>, authorOf: ReadonlyMap<string, string>): Promise<number> {
  const db = getFirestore();
  const tops = new Map<Day, { id: string; views?: unknown; takes?: unknown }[]>();
  if (before > ESTIMATES_FROM) {
    for (const day of daysFrom(ESTIMATES_FROM, addDays(before, -1))) {
      const top = await db.collection("statsTop").doc(day).collection("lists").get();
      tops.set(day, top.docs.map((doc) => ({ id: doc.id, views: doc.get("views"), takes: doc.get("takes") })));
    }
  }
  const rankings = (await db.collection("rankings").select("listId", "uid", "updatedAt").get()).docs.map((doc) => ({
    listId: doc.get("listId"),
    uid: doc.get("uid"),
    atMs: doc.get("updatedAt")?.toMillis?.(),
  }));
  const byList = estimatesOf(tops, rankings, before, team, authorOf);
  const writer = db.bulkWriter();
  for (const [listId, own] of byList) {
    const total: Record<string, unknown> = {};
    for (const figure of ["opened", "took", "rankings"] as const) {
      const n = Object.values(own).reduce((sum, figures) => sum + count(figures[figure]), 0);
      if (n > 0) total[figure] = FieldValue.increment(n);
    }
    writer.set(db.collection(LIST_STATS).doc(listId), { listId, d: own, ...(Object.keys(total).length > 0 ? { total } : {}) }, { merge: true }).catch((error) => console.warn("Estimated figures not written", listId, error));
  }
  await writer.close();
  return byList.size;
}
