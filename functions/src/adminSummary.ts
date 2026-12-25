/**
 * "Waiting for you" (Danylo, 11.12.2026): the owner's push about the admin's queues, to the owner's
 * devices alone (src/pushAddress.ts `admin-summary`). Moderators get none; they keep the number in
 * `GET /lists/admin/counts`.
 *
 * Every [CHECK_EVERY] the queues are counted as the counts route counts them. One notification, which
 * the app keeps under one tag so each replaces the last:
 * - when something waits and none is shown, at once;
 * - while the number keeps growing, at most once every [GROWTH_GAP_MS];
 * - when nothing waits any more and one is shown, a push with `total: "0"`, for the app to take it down.
 *
 * `pushState/adminSummary`: `{shown, lastTotal, pendingGrowth, lastSentAtMs, checkedAtMs}`.
 */

import { randomUUID } from "node:crypto";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import { markedRun } from "./jobRuns";
import { queueCounts, queueTotal, type QueueCounts } from "./queueCounts";
import { devicesFor } from "./pushAddress";
import { realPushSender, sendEach, type PushSender, type SendResult, type StoredToken } from "./pushTokens";
import { ownerUids } from "./staffParams";

export const PUSH_STATE = "pushState";
export const ADMIN_SUMMARY_STATE = `${PUSH_STATE}/adminSummary`;
export const GROWTH_GAP_MS = 60 * 60_000;
const CHECK_EVERY = "every 10 minutes";

export interface SummaryState {
  /** A summary is on the owner's devices, as far as the last push said. */
  shown: boolean;
  lastTotal: number;
  /** The number grew since the last push, and the gap has not let one go yet. */
  pendingGrowth: boolean;
  lastSentAtMs: number;
}

export function readSummaryState(data: Record<string, unknown> | undefined): SummaryState {
  return {
    shown: data?.shown === true,
    lastTotal: typeof data?.lastTotal === "number" ? data.lastTotal : 0,
    pendingGrowth: data?.pendingGrowth === true,
    lastSentAtMs: typeof data?.lastSentAtMs === "number" ? data.lastSentAtMs : 0,
  };
}

export type SummaryMove = "show" | "update" | "clear" | null;

/** What to push now, and the state if it goes. */
export function decideSummary(state: SummaryState, total: number, nowMs: number): { move: SummaryMove; next: SummaryState } {
  if (total === 0) {
    return { move: state.shown ? "clear" : null, next: { shown: false, lastTotal: 0, pendingGrowth: false, lastSentAtMs: state.shown ? nowMs : state.lastSentAtMs } };
  }
  if (!state.shown) return { move: "show", next: { shown: true, lastTotal: total, pendingGrowth: false, lastSentAtMs: nowMs } };
  const pendingGrowth = state.pendingGrowth || total > state.lastTotal;
  if (pendingGrowth && nowMs - state.lastSentAtMs >= GROWTH_GAP_MS) {
    return { move: "update", next: { shown: true, lastTotal: total, pendingGrowth: false, lastSentAtMs: nowMs } };
  }
  return { move: null, next: { ...state, lastTotal: total, pendingGrowth } };
}

/** The push's data, every value a string. The app writes the words; "reports" holds every kind of report. */
export function summaryData(counts: QueueCounts, nowMs: number): Record<string, string> {
  return {
    type: "admin-summary",
    id: randomUUID(),
    total: String(queueTotal(counts)),
    approval: String(counts.awaitingApproval),
    updates: String(counts.updatesAwaiting),
    reports: String(counts.reports + counts.subjectReports),
    proposals: String(counts.proposals),
    at: String(nowMs),
  };
}

export interface SummaryTools {
  counts(): Promise<QueueCounts>;
  owners(): Promise<string[]>;
  devices(owners: readonly string[]): Promise<StoredToken[]>;
  send: PushSender;
}

export interface SummaryRun {
  counts: QueueCounts;
  move: SummaryMove;
  sent: SendResult | null;
}

/**
 * One look. A summary that could not go (no owner device, or FCM refusing the project) leaves the
 * state as it was but for the number, so it is tried again: with no device at the next look, after a
 * refusal not before [GROWTH_GAP_MS], so a project not yet allowed to send logs one error an hour.
 */
export async function runAdminSummary(nowMs: number, tools: SummaryTools): Promise<SummaryRun> {
  const ref = getFirestore().doc(ADMIN_SUMMARY_STATE);
  const stored = (await ref.get()).data();
  const state = readSummaryState(stored);
  let refusedAtMs = typeof stored?.refusedAtMs === "number" ? stored.refusedAtMs : 0;
  const counts = await tools.counts();
  const { move, next } = decideSummary(state, queueTotal(counts), nowMs);
  let sent: SendResult | null = null;
  let kept = next;
  if (move !== null && nowMs - refusedAtMs < GROWTH_GAP_MS) {
    kept = { ...state, lastTotal: queueTotal(counts) };
  } else if (move !== null) {
    const devices = await tools.devices(await tools.owners());
    if (devices.length === 0) {
      kept = { ...state, lastTotal: queueTotal(counts) };
    } else {
      const data = summaryData(counts, nowMs);
      sent = await sendEach(devices.map((device) => ({ id: device.id, token: device.token, data })), tools.send);
      if (sent.notAllowed) {
        kept = { ...state, lastTotal: queueTotal(counts), pendingGrowth: state.pendingGrowth || move === "update" };
        refusedAtMs = nowMs;
      } else refusedAtMs = 0;
    }
  }
  await ref.set({ ...kept, refusedAtMs, checkedAtMs: nowMs });
  return { counts, move, sent };
}

export const adminSummary = onSchedule(
  { schedule: CHECK_EVERY, timeZone: "Etc/UTC", region: "europe-west1", timeoutSeconds: 120, memory: "256MiB" },
  () => markedRun("adminSummary", async () => {
    const run = await runAdminSummary(Date.now(), {
      counts: queueCounts,
      owners: () => ownerUids(),
      devices: (owners) => devicesFor({ type: "admin-summary", ownerUids: owners }),
      send: await realPushSender(),
    });
    if (run.move !== null) console.log(`Admin summary: ${JSON.stringify({ move: run.move, total: queueTotal(run.counts), ...(run.sent ?? { devices: 0 }) })}`);
  }),
);
