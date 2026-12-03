/**
 * The project's own count of what it pays for by the unit, beside the per-account daily limits
 * (`visionBudget.ts`, `pictureSearchLimit.ts`), which bound one account but not the project
 * (Codex audit PX26, 03.12.2026).
 *
 * - Vision: every image Cloud Vision is asked about is counted for the UTC month in
 *   `projectSpend/{YYYY-MM}.vision`. Each look is a required check before a picture is shown to other
 *   people, so the reserve never refuses one: past the owner's `visionPerMonth` an ERROR line
 *   `SPEND_RESERVE` is logged (at most once an hour per instance) for the owner to see, and the check goes on.
 * - The paid web search (Serper) is optional: past its monthly reserve it drops out for everyone until the
 *   month turns, as it did before at a fixed 50 000; the owner may set another in `webSearchPerMonth`.
 *
 * The reserves are the owner's to choose from the counts: `config/spendReserve`
 * `{visionPerMonth?: number, webSearchPerMonth?: number}`, read at most once a minute. Without the
 * document Vision has no reserve and the web search keeps 50 000. Nothing here is ever a reason to fail.
 */

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { dayKey } from "./quota";

export const PROJECT_SPEND = "projectSpend";
export const SPEND_RESERVE = "config/spendReserve";
/** About fifty dollars of web searches; the web search's reserve when the owner set none. */
export const WEB_MONTHLY_DEFAULT = 50_000;
const READ_EVERY_MS = 60_000;
const ALARM_EVERY_MS = 60 * 60_000;

export interface SpendReserve {
  /** Images Vision may look at in a month before the owner is told; null: no reserve. */
  visionPerMonth: number | null;
  /** Paid web searches in a month before the web search drops out. */
  webSearchPerMonth: number;
}

/** The reserves as stored, each read only when it is a whole number of zero or more. */
export function reserveOf(data: Record<string, unknown> | undefined): SpendReserve {
  const count = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
  return {
    visionPerMonth: count(data?.visionPerMonth),
    webSearchPerMonth: count(data?.webSearchPerMonth) ?? WEB_MONTHLY_DEFAULT,
  };
}

let cached: { atMs: number; reserve: SpendReserve } | null = null;

/** The owner's reserves, read at most once a minute; the defaults when they cannot be read. */
export async function spendReserve(nowMs: number = Date.now()): Promise<SpendReserve> {
  if (cached !== null && nowMs - cached.atMs < READ_EVERY_MS) return cached.reserve;
  let reserve: SpendReserve;
  try {
    reserve = reserveOf((await getFirestore().doc(SPEND_RESERVE).get()).data());
  } catch {
    reserve = cached?.reserve ?? reserveOf(undefined);
  }
  cached = { atMs: nowMs, reserve };
  return reserve;
}

/** For tests: forget the reserve read and the last alarm. */
export function forgetSpendReserve(): void {
  cached = null;
  lastAlarmMs = -Infinity;
}

const monthOf = (nowMs: number): string => dayKey(nowMs).slice(0, 7);

let lastAlarmMs = -Infinity;

/**
 * Counts [images] Vision was asked about. Past the owner's reserve the owner is told by an ERROR line; the
 * look itself is never refused. Never throws.
 */
export async function noteVisionLooks(images: number, nowMs: number = Date.now()): Promise<void> {
  if (images <= 0) return;
  try {
    const ref = getFirestore().doc(`${PROJECT_SPEND}/${monthOf(nowMs)}`);
    await ref.set({ vision: FieldValue.increment(images) }, { merge: true });
    const reserve = (await spendReserve(nowMs)).visionPerMonth;
    if (reserve === null || nowMs - lastAlarmMs < ALARM_EVERY_MS) return;
    const used = (await ref.get()).get("vision");
    if (typeof used !== "number" || used <= reserve) return;
    lastAlarmMs = nowMs;
    console.error(JSON.stringify({ severity: "ERROR", message: "SPEND_RESERVE", service: "vision", month: monthOf(nowMs), used, reserve }));
  } catch (error) {
    console.warn("Vision looks not counted", error instanceof Error ? error.message : error);
  }
}
