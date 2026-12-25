/**
 * What each scheduled job did last, for the owner's admin (Coordinator, 25.12.2026). `refreshPictures` ran
 * out of memory every day for three weeks and nobody saw it: the errors were in the log alone.
 *
 * A job killed from outside, for memory or for time, cannot write that it failed. So its start is written
 * before the work, and a start with no end past the job's time limit is read as «stopped».
 *
 * `jobRuns/{job}`: `{startedAtMs, finishedAtMs, tookMs, lastOkAtMs, lastFailure, failuresInRow}`. No person
 * in it and no error text, which can hold an address or an id: the error's code or name; the text stays in the log.
 */

import { getFirestore } from "firebase-admin/firestore";

export const JOB_RUNS = "jobRuns";

/** Every job on a schedule: how often it runs and how long it may, as its `onSchedule` says (test/jobRuns.test.ts compares). */
export const JOBS = {
  refreshPictures: { everyMinutes: 24 * 60, timeoutSeconds: 540 },
  copyPicturesSoon: { everyMinutes: 15, timeoutSeconds: 300 },
  sweepPictures: { everyMinutes: 24 * 60, timeoutSeconds: 540 },
  sweepGuests: { everyMinutes: 24 * 60, timeoutSeconds: 540 },
  sweepSearch: { everyMinutes: 15, timeoutSeconds: 300 },
  scorePopular: { everyMinutes: 24 * 60, timeoutSeconds: 540 },
  adminSummary: { everyMinutes: 10, timeoutSeconds: 120 },
} as const;
export type JobId = keyof typeof JOBS;

/** `failed`: it threw. `partly`: it ended, but the named parts of it did not. `stopped`: it began and never ended. */
export type FailureKind = "failed" | "partly" | "stopped";

export interface JobFailure {
  atMs: number;
  kind: FailureKind;
  code: string | null;
  parts: string[];
}

export interface JobStatus {
  id: JobId;
  everyMinutes: number;
  /** `waiting`: no run seen since the marks began. `late`: the next run did not begin in its time. */
  state: "ok" | "running" | "late" | "waiting" | FailureKind;
  lastStartedAtMs: number | null;
  lastOkAtMs: number | null;
  lastTookMs: number | null;
  lastFailure: JobFailure | null;
  failuresInRow: number;
}

/** Past its time limit by this much, a run without an end is not running any more. */
const STOP_GRACE_MS = 60_000;
/** A run may begin this much later than its schedule says, or a twelfth of its period where that is more. */
const LATE_GRACE_MS = 15 * 60_000;

const numberOf = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function failureOf(raw: unknown): JobFailure | null {
  const one = raw as Partial<JobFailure> | null | undefined;
  const atMs = numberOf(one?.atMs);
  if (!one || atMs === null || !["failed", "partly", "stopped"].includes(one.kind as string)) return null;
  return {
    atMs,
    kind: one.kind as FailureKind,
    code: typeof one.code === "string" ? one.code : null,
    parts: Array.isArray(one.parts) ? one.parts.filter((part): part is string => typeof part === "string") : [],
  };
}

/** An error's code or name, never its text. */
export function failureCode(error: unknown): string {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  const said = typeof code === "number" || typeof code === "string" ? String(code) : typeof name === "string" ? name : "";
  return /^[A-Za-z0-9_./-]{1,40}$/.test(said) ? said : "Error";
}

/** How a job stands, from its record: a run that began and never ended is found here, as nobody could write it. */
export function jobStatus(id: JobId, data: Record<string, unknown> | undefined, nowMs: number): JobStatus {
  const { everyMinutes, timeoutSeconds } = JOBS[id];
  const everyMs = everyMinutes * 60_000;
  const startedAtMs = numberOf(data?.startedAtMs);
  const finishedAtMs = numberOf(data?.finishedAtMs);
  const base = {
    id,
    everyMinutes,
    lastStartedAtMs: startedAtMs,
    lastOkAtMs: numberOf(data?.lastOkAtMs),
    lastTookMs: numberOf(data?.tookMs),
    lastFailure: failureOf(data?.lastFailure),
    failuresInRow: numberOf(data?.failuresInRow) ?? 0,
  };
  if (startedAtMs === null) return { ...base, state: "waiting" };
  const late = nowMs - startedAtMs > everyMs + Math.max(LATE_GRACE_MS, everyMs / 12);
  if (finishedAtMs === null || finishedAtMs < startedAtMs) {
    if (nowMs - startedAtMs <= timeoutSeconds * 1000 + STOP_GRACE_MS) return { ...base, state: "running" };
    return { ...base, state: "stopped", lastFailure: { atMs: startedAtMs, kind: "stopped", code: null, parts: [] }, failuresInRow: base.failuresInRow + 1 };
  }
  if (late) return { ...base, state: "late" };
  return { ...base, state: base.failuresInRow > 0 && base.lastFailure ? base.lastFailure.kind : "ok" };
}

/** Whether the owner has something to look at: a job that failed and runs again counts until a run ends well. */
export function needsLook(job: Pick<JobStatus, "state" | "failuresInRow">): boolean {
  return job.failuresInRow > 0 || job.state === "late";
}

export interface JobRun {
  /** A part of the work failed and the rest went on: written with the run, by the part's name. */
  trouble(part: string, error?: unknown): void;
}

/**
 * [work], its start and its end written. The marks never stand in the work's way: one that cannot be
 * written is a line in the log. An error is thrown on, so the log and the scheduler see it as before.
 */
export async function markedRun(id: JobId, work: (run: JobRun) => Promise<void>, clock: () => number = Date.now): Promise<void> {
  const write = async (step: () => Promise<unknown>) => {
    try {
      await step();
    } catch (error) {
      console.warn(`Job mark not written: ${id}`, failureCode(error));
    }
  };
  const ref = () => getFirestore().collection(JOB_RUNS).doc(id);
  const startedAtMs = clock();
  let failuresInRow = 0;
  await write(async () => {
    // The run before may have been stopped: only now can that be written.
    const before = jobStatus(id, (await ref().get()).data(), startedAtMs);
    failuresInRow = before.failuresInRow;
    await ref().set({ startedAtMs, failuresInRow, ...(before.state === "stopped" ? { lastFailure: before.lastFailure } : {}) }, { merge: true });
  });
  const finish = (failure: Omit<JobFailure, "atMs"> | null) => {
    const finishedAtMs = clock();
    return write(() =>
      ref().set(
        {
          startedAtMs,
          finishedAtMs,
          tookMs: finishedAtMs - startedAtMs,
          ...(failure === null ? { lastOkAtMs: finishedAtMs, failuresInRow: 0 } : { lastFailure: { atMs: finishedAtMs, ...failure }, failuresInRow: failuresInRow + 1 }),
        },
        { merge: true },
      ),
    );
  };
  const parts = new Set<string>();
  let code: string | null = null;
  try {
    await work({
      trouble(part, error) {
        parts.add(part);
        if (code === null && error !== undefined) code = failureCode(error);
      },
    });
  } catch (error) {
    await finish({ kind: "failed", code: failureCode(error), parts: [...parts] });
    throw error;
  }
  await finish(parts.size > 0 ? { kind: "partly", code, parts: [...parts] } : null);
}

export interface JobsAnswer {
  atMs: number;
  /** Jobs to look at (`needsLook`). */
  failing: number;
  jobs: JobStatus[];
}

/** Every job's record as the admin shows it: one read a job, nothing written. */
export async function readJobs(nowMs: number): Promise<JobsAnswer> {
  const ids = Object.keys(JOBS) as JobId[];
  const docs = await Promise.all(ids.map((id) => getFirestore().collection(JOB_RUNS).doc(id).get()));
  const jobs = ids.map((id, at) => jobStatus(id, docs[at]!.data(), nowMs));
  return { atMs: nowMs, failing: jobs.filter(needsLook).length, jobs };
}
