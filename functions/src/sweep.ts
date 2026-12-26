import { getAuth, type Auth, type UserRecord } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { decideSweep, lastSeen } from "./guests";
import { markedRun } from "./jobRuns";
import { sweepExpiredBans } from "./banIdentities";
import { countAccount, emptyAccounts, saveAccountCounts, sweepStats } from "./stats";
import { importCrashlytics } from "./crashlytics";
import { sweepDailyCounters, sweepSearchMisses } from "./dailyCounters";
import { forgetTokensOf, sweepStaleTokens } from "./pushTokens";
import { forgetWaitsOf, sweepSearchWaits } from "./searchWaits";
import { sweepPushPreviews } from "./ownerPush";
import { sweepWarmReceipts } from "./pictureWarm";
import { deletePrefixesOrQueue } from "./pictureDeletions";
import { removeSharedCardsOf, sweepSharedCards } from "./sharedCards";

/** Firebase's own ceiling for one page of users, and for one batch delete. */
const PAGE_SIZE = 1000;
const DELETE_BATCH = 1000;
/** Auth's ceiling for one `getUsers`. */
const LOOKUP_BATCH = 100;

/**
 * Nothing here is user-facing, so a run that finds too much stops rather than
 * running for an hour. The next day picks up where it left off.
 */
const MAX_PER_RUN = 5000;

/**
 * Sweeps abandoned guest identities once a day.
 *
 * Firebase's own anonymous cleanup lives behind an Identity Platform upgrade,
 * which changes how the project is billed. This does the same job in the one
 * place that already has the Admin SDK.
 */
export const sweepGuests = onSchedule(
  {
    schedule: "every 24 hours",
    timeZone: "Etc/UTC",
    region: "europe-west1",
    timeoutSeconds: 540,
    memory: "256MiB",
  },
  () => markedRun("sweepGuests", async (run) => {
    const nowMs = Date.now();
    // Kept bans that ran out, which nothing reads as a ban any more; a failure here does not hold up the guests.
    await sweepExpiredBans(nowMs)
      .then((removed) => console.log(`Ban sweep: removed ${removed} expired kept bans`))
      .catch((error) => {
        console.error("Ban sweep failed", error);
        run.trouble("bans", error);
      });
    // Yesterday's statistics gates and searches past ninety days (`stats.ts`); a failure holds up nothing else.
    await sweepStats(nowMs)
      .then((swept) => console.log(`Statistics sweep: ${swept.gates} days of gates, ${swept.searchDays} days of searches removed`))
      .catch((error) => {
        console.error("Statistics sweep failed", error);
        run.trouble("statistics", error);
      });
    // Per-account daily counts past yesterday and searches nothing answered past ninety days (`dailyCounters.ts`).
    await sweepDailyCounters(nowMs)
      .then((days) => console.log(`Daily counters sweep: ${days} days removed`))
      .catch((error) => {
        console.error("Daily counters sweep failed", error);
        run.trouble("dailyCounters", error);
      });
    await sweepSearchMisses(nowMs)
      .then((removed) => console.log(`Search misses sweep: ${removed} removed`))
      .catch((error) => {
        console.error("Search misses sweep failed", error);
        run.trouble("searchMisses", error);
      });
    // Phones not seen for ninety days, searches waited for past sixty, the owner's spent push counts (11.12.2026).
    await Promise.all([sweepStaleTokens(nowMs), sweepSearchWaits(nowMs), sweepPushPreviews(nowMs)])
      .then(([tokens, waits, previews]) => console.log(`Push sweep: ${tokens} phones, ${waits} search waits, ${previews} previews removed`))
      .catch((error) => {
        console.error("Push sweep failed", error);
        run.trouble("pushes", error);
      });
    // Picture warm-up jobs past their receipt days (`pictureWarm.ts`).
    await sweepWarmReceipts(nowMs)
      .then((removed) => console.log(`Picture warm-up sweep: ${removed} removed`))
      .catch((error) => {
        console.error("Picture warm-up sweep failed", error);
        run.trouble("pictureWarm", error);
      });
    // People's own cards no shared link shows (`sharedCards.ts`).
    await sweepSharedCards(nowMs)
      .then(({ looked, removed }) => console.log(`Shared cards sweep: ${removed} of ${looked} removed`))
      .catch((error) => {
        console.error("Shared cards sweep failed", error);
        run.trouble("sharedCards", error);
      });
    // Google's crash numbers from the Crashlytics export (`crashlytics.ts`); waits quietly until it exists.
    const crashes = await importCrashlytics(nowMs);
    if (crashes === "failed") run.trouble("crashlytics");
    console.log(`Crashlytics import: ${crashes}`);
    const auth = getAuth();
    const doomed: string[] = [];
    // Accounts by kind for the usage statistics, counted as the pages go by: numbers only, no uid kept.
    const accounts = { guests: emptyAccounts(), google: emptyAccounts() };

    let pageToken: string | undefined;
    do {
      const page = await auth.listUsers(PAGE_SIZE, pageToken);
      for (const user of page.users) {
        const createdMs = Date.parse(user.metadata.creationTime) || nowMs;
        countAccount(accounts, { providerCount: user.providerData.length, createdMs, lastUsedMs: Date.parse(user.metadata.lastRefreshTime ?? "") || Date.parse(user.metadata.lastSignInTime) || createdMs }, nowMs);
        if (decideSweep(toCandidate(user, nowMs), nowMs).sweep) {
          doomed.push(user.uid);
        }
      }
      pageToken = page.pageToken;
    } while (pageToken && doomed.length < MAX_PER_RUN);
    await saveAccountCounts(accounts, !pageToken, nowMs).catch((error) => {
      console.error("Account counts not saved", error);
      run.trouble("accountCounts", error);
    });

    if (doomed.length === 0) {
      console.log("Guest sweep: nothing abandoned");
      return;
    }

    const { deleted, failures, kept } = await deleteStillAbandoned(auth, doomed, Date.now());

    // The ledger row outlives the identity otherwise, and nothing can ever
    // reach it again: an anonymous account cannot be signed back into.
    await forgetLedgerRows(new Set(deleted));
    // Photographs a guest uploaded: no board of theirs can be kept, so no picture sweep reaches them (PX12).
    await forgetGuestUploads(deleted);
    // Their own cards behind shared links; the links stay, with the list's cards (Coordinator, 26.12.2026).
    await removeSharedCardsOf(deleted).catch((error) => {
      console.error("Guest shared cards not forgotten", error);
      run.trouble("guestSharedCards", error);
    });
    // Their phones and the searches they waited for: an anonymous account cannot come back for them.
    await Promise.all([forgetTokensOf(deleted), forgetWaitsOf(deleted)]).catch((error) => {
      console.error("Guest pushes not forgotten", error);
      run.trouble("guestPushes", error);
    });

    console.log(`Guest sweep: deleted ${deleted.length} of ${doomed.length} abandoned guests${kept > 0 ? `, ${kept} kept as they linked an account or came back since the listing` : ""}`);
    if (failures.length > 0) {
      run.trouble("guests");
      console.warn(`Guest sweep: ${failures.length} could not be deleted and will be tried again tomorrow`);
    }
  }),
);

/**
 * The guests a listing found abandoned, each read again just before it goes
 * (B02, 03.12.2026). The listing can take minutes; a guest that linked a
 * sign-in provider, or opened the app, since its page was read is somebody's
 * account or still in use, and stays. A thousand at a time, as Auth deletes
 * them, each thousand read again by a hundred right before its deletion.
 */
export async function deleteStillAbandoned(
  auth: Pick<Auth, "getUsers" | "deleteUsers">,
  doomed: readonly string[],
  nowMs: number,
): Promise<{ deleted: string[]; failures: string[]; kept: number }> {
  const deleted: string[] = [];
  const failures: string[] = [];
  let kept = 0;
  for (let from = 0; from < doomed.length; from += DELETE_BATCH) {
    const listed = doomed.slice(from, from + DELETE_BATCH);
    const still: string[] = [];
    for (let at = 0; at < listed.length; at += LOOKUP_BATCH) {
      const asked = listed.slice(at, at + LOOKUP_BATCH);
      // One gone already (erased meanwhile) is simply not found, and not deleted twice.
      const { users } = await auth.getUsers(asked.map((uid) => ({ uid })));
      const now = users.filter((user) => decideSweep(toCandidate(user, nowMs), nowMs).sweep).map((user) => user.uid);
      kept += asked.length - now.length;
      still.push(...now);
    }
    if (still.length === 0) continue;
    const result = await auth.deleteUsers(still);
    const failed = new Set(result.errors.map((error) => still[error.index]));
    for (const uid of still) (failed.has(uid) ? failures : deleted).push(uid);
  }
  return { deleted, failures, kept };
}

function toCandidate(user: UserRecord, nowMs: number) {
  return {
    uid: user.uid,
    anonymous: user.providerData.length === 0,
    lastSeenMs: lastSeen(user.metadata, nowMs),
  };
}

/** Each swept guest's own uploads, `users/{uid}/`; a folder that cannot be deleted now is kept for the retries. */
export async function forgetGuestUploads(uids: readonly string[], bucket?: Parameters<typeof deletePrefixesOrQueue>[2]): Promise<void> {
  for (let at = 0; at < uids.length; at += 50) {
    await deletePrefixesOrQueue(uids.slice(at, at + 50).map((uid) => `users/${uid}/`), { listId: "", reason: "erased" }, bucket);
  }
}

async function forgetLedgerRows(uids: Set<string>): Promise<void> {
  const db = getFirestore();
  const rows = [...uids];
  // Firestore takes 500 writes per batch, half of Auth's delete limit.
  for (let from = 0; from < rows.length; from += 500) {
    const slice = rows.slice(from, from + 500);
    const refs = slice.map((uid) => db.collection("accounts").doc(uid));
    const snapshots = await db.getAll(...refs);

    // Say what is going: today every balance is the free grant, but the day
    // credits can be bought a line in the log is the difference between knowing and guessing.
    snapshots.forEach((snapshot) => {
      const credits = (snapshot.data()?.credits as number | undefined) ?? 0;
      if (credits > 0) {
        console.log(`Guest sweep: discarding ${credits} credits with ${snapshot.id}`);
      }
    });

    const batch = db.batch();
    refs.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}
