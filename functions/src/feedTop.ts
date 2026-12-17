/**
 * Lists the owner puts on top of the feed (Danylo, 11.12.2026). Sections have long had an order of
 * their own; lists went by their dates. Now the owner chooses up to [FEED_TOP_MAX] published lists, in
 * their order, each for good or until a time (the admin offers a day, a week, a month), and the
 * Community feed gives them first under any sort, marked `featured: true`; a section's feed gives
 * first those of them that are in the section (src/community.ts `readFeed`). A list that is under review, waiting for approval
 * or gone is not shown there, whatever the choice says; it shows again once it is back in the feed.
 *
 * `config/feedTop`: `{lists: [{id, untilMs}], updatedAtMs, updatedBy}`; `untilMs` null is for good.
 */

import { getFirestore } from "firebase-admin/firestore";
import { isDemoEmulator } from "./emulator";

export const FEED_TOP = "config/feedTop";
export const FEED_TOP_MAX = 3;
/** The furthest a choice may run to. */
export const FEED_TOP_LONGEST_MS = 32 * 24 * 60 * 60_000;
/** Each copy of the functions reads the choice again at most this often. */
const READ_EVERY_MS = 30_000;

export interface FeedTopEntry {
  id: string;
  untilMs: number | null;
}

const LIST_ID = /^[A-Za-z0-9]{1,40}$/;

/** The choice as stored, each entry read only when it is well formed. */
export function storedFeedTop(data: Record<string, unknown> | undefined): FeedTopEntry[] {
  const lists = Array.isArray(data?.lists) ? (data!.lists as unknown[]) : [];
  const seen = new Set<string>();
  const entries: FeedTopEntry[] = [];
  for (const one of lists) {
    const entry = one as { id?: unknown; untilMs?: unknown } | null;
    if (typeof entry?.id !== "string" || !LIST_ID.test(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push({ id: entry.id, untilMs: typeof entry.untilMs === "number" ? entry.untilMs : null });
  }
  return entries.slice(0, FEED_TOP_MAX);
}

/** The entries in force at [nowMs], in the staff's order. */
export function activeFeedTop(entries: readonly FeedTopEntry[], nowMs: number): FeedTopEntry[] {
  return entries.filter((entry) => entry.untilMs === null || entry.untilMs > nowMs);
}

/** The choice as the owner sent it, or what is wrong with it. */
export function readFeedTopBody(body: unknown, nowMs: number): FeedTopEntry[] | { invalid: "lists" | "id" | "until" | "duplicate" | "too_many" } {
  const lists = (typeof body === "object" && body !== null ? (body as Record<string, unknown>).lists : undefined);
  if (!Array.isArray(lists)) return { invalid: "lists" };
  if (lists.length > FEED_TOP_MAX) return { invalid: "too_many" };
  const seen = new Set<string>();
  const entries: FeedTopEntry[] = [];
  for (const one of lists) {
    const entry = (typeof one === "object" && one !== null ? one : {}) as { id?: unknown; untilMs?: unknown };
    if (typeof entry.id !== "string" || !LIST_ID.test(entry.id)) return { invalid: "id" };
    if (seen.has(entry.id)) return { invalid: "duplicate" };
    seen.add(entry.id);
    const until = entry.untilMs ?? null;
    if (until !== null && (typeof until !== "number" || !Number.isInteger(until) || until <= nowMs || until > nowMs + FEED_TOP_LONGEST_MS)) return { invalid: "until" };
    entries.push({ id: entry.id, untilMs: until });
  }
  return entries;
}

let cached: { atMs: number; entries: FeedTopEntry[] } | null = null;

/**
 * The stored choice, read at most every [READ_EVERY_MS] by each copy; none when it cannot be read. Under the
 * demo emulators every time, as `feedApprovalOn` reads its switch: the emulator runs several workers and only
 * the one that saved the choice forgets its copy, so another answered a list just pinned unmarked (main CI
 * 17.12.2026 twice, smoke «puts the owner's top first»).
 */
export async function readFeedTop(nowMs: number = Date.now(), demo: boolean = isDemoEmulator()): Promise<FeedTopEntry[]> {
  if (!demo && cached !== null && nowMs - cached.atMs < READ_EVERY_MS) return cached.entries;
  let entries: FeedTopEntry[];
  try {
    entries = storedFeedTop((await getFirestore().doc(FEED_TOP).get()).data());
  } catch (error) {
    console.warn("Feed top not read", error instanceof Error ? error.message : error);
    entries = cached?.entries ?? [];
  }
  cached = { atMs: nowMs, entries };
  return entries;
}

/** After the owner changed it here, and in tests. */
export function forgetFeedTop(): void {
  cached = null;
}
