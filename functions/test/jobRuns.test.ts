import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { failureCode, JOBS, jobStatus, markedRun, needsLook, readJobs, type JobId } from "../src/jobRuns";
import { install, type Fakes } from "./fakeFirebase";

const NOW = Date.parse("2026-12-26T16:12:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ID: JobId = "refreshPictures";

let fakes: Fakes;
let now: number;
const clock = () => now;
const kept = () => fakes.db.get(`jobRuns/${ID}`)!;
const status = () => jobStatus(ID, kept(), now);

beforeEach(() => {
  fakes = install();
  now = NOW;
  mock.method(console, "warn", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

describe("a scheduled job's marks", () => {
  it("writes the start before the work, and the end after it", async () => {
    await markedRun(ID, async () => {
      assert.equal(kept().startedAtMs, NOW);
      assert.equal(status().state, "running");
      now += 98_000;
    }, clock);
    assert.deepEqual(status(), { id: ID, everyMinutes: 1440, state: "ok", lastStartedAtMs: NOW, lastOkAtMs: NOW + 98_000, lastTookMs: 98_000, lastFailure: null, failuresInRow: 0 });
  });

  it("keeps an error's code and not its text, counts failures in a row, and throws it on", async () => {
    const refused = Object.assign(new Error("https://someone.example/uid-123 refused"), { code: 8 });
    await assert.rejects(markedRun(ID, () => Promise.reject(refused), clock), /refused/);
    now += DAY;
    await assert.rejects(markedRun(ID, () => Promise.reject(new TypeError("no")), clock));
    assert.equal(status().state, "failed");
    assert.equal(status().failuresInRow, 2);
    assert.deepEqual(status().lastFailure, { atMs: now, kind: "failed", code: "TypeError", parts: [] });
    assert.ok(!JSON.stringify(kept()).includes("someone.example"));
    now += DAY;
    await markedRun(ID, async () => undefined, clock);
    assert.equal(status().state, "ok");
    assert.equal(status().failuresInRow, 0);
    assert.equal(status().lastFailure?.code, "TypeError", "the last failure stays to be seen");
  });

  it("names the parts that failed while the rest went on", async () => {
    await markedRun(ID, async (run) => {
      run.trouble("refresh", Object.assign(new Error("x"), { code: "ECONNRESET" }));
      run.trouble("refresh");
      run.trouble("deletions");
    }, clock);
    assert.deepEqual(status().lastFailure, { atMs: NOW, kind: "partly", code: "ECONNRESET", parts: ["refresh", "deletions"] });
    assert.equal(status().state, "partly");
    assert.equal(status().lastOkAtMs, null);
  });

  it("tells a run killed for memory by its missing end, and the next run writes it down", async () => {
    fakes.db.docs.set(`jobRuns/${ID}`, { startedAtMs: NOW, finishedAtMs: NOW - DAY, lastOkAtMs: NOW - DAY, tookMs: 5, failuresInRow: 0 });
    now = NOW + 9 * MINUTE;
    assert.equal(status().state, "running");
    now = NOW + 11 * MINUTE;
    assert.equal(status().state, "stopped");
    assert.equal(status().failuresInRow, 1);
    assert.equal(status().lastFailure?.atMs, NOW);
    now = NOW + DAY;
    await markedRun(ID, async () => {
      assert.equal(status().state, "running");
      assert.equal(status().failuresInRow, 1, "still counted while it runs");
      assert.ok(needsLook(status()));
    }, clock);
    assert.equal(status().state, "ok");
    assert.deepEqual(status().lastFailure, { atMs: NOW, kind: "stopped", code: null, parts: [] });
  });

  it("is late when the next run does not begin, and waits where none was seen", () => {
    const well = { startedAtMs: NOW, finishedAtMs: NOW + 1000, lastOkAtMs: NOW + 1000, tookMs: 1000, failuresInRow: 0 };
    assert.equal(jobStatus(ID, well, NOW + DAY + 60 * MINUTE).state, "ok");
    assert.equal(jobStatus(ID, well, NOW + DAY + 121 * MINUTE).state, "late");
    assert.equal(jobStatus("sweepSearch", well, NOW + 29 * MINUTE).state, "ok");
    assert.equal(jobStatus("sweepSearch", well, NOW + 31 * MINUTE).state, "late");
    assert.equal(jobStatus(ID, undefined, NOW).state, "waiting");
    assert.ok(!needsLook(jobStatus(ID, undefined, NOW)));
  });

  it("does the work when the marks cannot be written", async () => {
    const collection = fakes.db.collection.bind(fakes.db);
    mock.method(fakes.db, "collection", (name: string) => {
      if (name === "jobRuns") throw new Error("down");
      return collection(name);
    });
    let done = false;
    await markedRun(ID, async () => {
      done = true;
    }, clock);
    assert.ok(done);
  });

  it("reads every job for the admin and writes nothing", async () => {
    fakes.db.docs.set("jobRuns/sweepGuests", { startedAtMs: NOW - 30 * MINUTE, failuresInRow: 0 });
    const before = JSON.stringify([...fakes.db.docs]);
    const answer = await readJobs(NOW);
    assert.deepEqual(answer.jobs.map((job) => job.id), Object.keys(JOBS));
    assert.equal(answer.failing, 1);
    assert.equal(answer.jobs.find((job) => job.id === "sweepGuests")?.state, "stopped");
    assert.equal(JSON.stringify([...fakes.db.docs]), before);
  });

  it("gives a short code whatever was thrown", () => {
    assert.equal(failureCode("text with a name"), "Error");
    assert.equal(failureCode(undefined), "Error");
    assert.equal(failureCode({ code: "auth/internal-error" }), "auth/internal-error");
    assert.equal(failureCode({ code: "someone@example.com" }), "Error");
  });
});

describe("the list of scheduled jobs", () => {
  it("names every scheduled function with its own period and time limit", async () => {
    // The upload trigger reads the project's bucket as it loads.
    process.env.FIREBASE_CONFIG ??= JSON.stringify({ projectId: "demo", storageBucket: "demo.appspot.com" });
    const exported = (await import("../src/index")) as unknown as Record<string, { __endpoint?: { scheduleTrigger?: { schedule: string }; timeoutSeconds?: number } }>;
    const scheduled = Object.entries(exported).filter(([, one]) => one?.__endpoint?.scheduleTrigger);
    assert.deepEqual(scheduled.map(([name]) => name).sort(), Object.keys(JOBS).sort());
    const minutes = (schedule: string) => {
      const every = /^every (\d+) (minutes|hours)$/.exec(schedule);
      if (every) return Number(every[1]) * (every[2] === "hours" ? 60 : 1);
      assert.match(schedule, /^\d+ \d+ \* \* \*$/, "a daily cron");
      return 24 * 60;
    };
    for (const [name, one] of scheduled) {
      assert.equal(minutes(one.__endpoint!.scheduleTrigger!.schedule), JOBS[name as JobId].everyMinutes, name);
      assert.equal(one.__endpoint!.timeoutSeconds, JOBS[name as JobId].timeoutSeconds, name);
    }
  });
});
