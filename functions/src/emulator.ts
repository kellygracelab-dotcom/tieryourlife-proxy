/**
 * The e2e mode: the real code under the Firebase emulators of a `demo-`
 * project, which nothing can send anywhere real. Only there is App Check
 * skipped and every outbound call answered with the stubs below, so a test
 * needs no keys and no network. Anywhere else nothing here changes a thing.
 */
import type { SafeSearchVerdict } from "./safety";
import type { WordingVerdict } from "./wording";

/** The project ids the runtime says it serves; a check on one alone could be fooled by the other. */
function projectIdsOf(env: NodeJS.ProcessEnv): string[] {
  const ids = [env.GCLOUD_PROJECT];
  try {
    ids.push((JSON.parse(env.FIREBASE_CONFIG ?? "{}") as { projectId?: string }).projectId);
  } catch {
    ids.push("");
  }
  return ids.filter((id): id is string => id !== undefined);
}

export function isDemoEmulator(env: NodeJS.ProcessEnv = process.env): boolean {
  const ids = projectIdsOf(env);
  return env.FUNCTIONS_EMULATOR === "true" && ids.length > 0 && ids.every((id) => id.startsWith("demo-"));
}

/**
 * A function's secrets: declared everywhere but here, where the emulator
 * would go and ask Secret Manager for them, and where the stubs never read them.
 */
export function secretsOutsideDemo<T>(secrets: T[]): T[] {
  return isDemoEmulator() ? [] : secrets;
}

/** Vision finding nothing to object to. */
export const SAFE_VERDICT: SafeSearchVerdict = { adult: "VERY_UNLIKELY", racy: "VERY_UNLIKELY", violence: "VERY_UNLIKELY" };

/** The classifier finding nothing to queue. */
export const CALM_WORDS: WordingVerdict = { sexual: 0, derogatory: 0, profanity: 0 };

/** Words the demo classifier scores as worth a look (src/updateReview.ts), so the e2e can hold an Update. */
export const E2E_WORTH_A_LOOK = "e2e-worth-a-look";
export const E2E_WORDS_WORTH_A_LOOK: WordingVerdict = { sexual: 0.7, derogatory: 0, profanity: 0 };

/**
 * A list title or an added card's title that has the e2e account erased after
 * its sign-in was checked and before its write, as an erasure from another
 * phone could (B01, 03.12.2026). Only the demo emulator reads it.
 */
export const E2E_ERASED_DURING_WRITE = "e2e-erased-during-write";
/**
 * The same for a write whose words must match another list's (a ranking published as an unchanged copy, QA
 * Д1): a document `{this}/{uid}` the e2e writes itself with the Admin SDK. Only the demo emulator reads it.
 */
export const E2E_ERASE_DURING_WRITE_MARKS = "e2eEraseDuringWrite";
/**
 * A list id the e2e marks `{this}/{listId}` (with the Admin SDK) to have the list hidden, as a weighty report
 * would, after an Update of it read the list and before the Update's write (QA Д2, 03.12.2026). Only the
 * demo emulator reads it.
 */
export const E2E_HIDE_DURING_WRITE_MARKS = "e2eHideDuringWrite";

/** TMDB's answer to a search that found nothing. */
export const EMPTY_TMDB_SEARCH = { page: 1, results: [], total_pages: 0, total_results: 0 };

/** An iNaturalist photo the demo emulator cannot copy, as a catalogue that fails would. */
export const E2E_NOT_COPIED_PHOTO = "https://inaturalist-open-data.s3.amazonaws.com/photos/999000001/large.jpeg";

/** A one-pixel PNG: what a web picture kept for somebody turns out to be. */
export const STUB_PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
