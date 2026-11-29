/**
 * Whether a picture from somebody's own gallery may go into the feed. Pure:
 * `community.ts` fetches the bytes and calls Vision. Posters and Wikidata
 * images are hosted and moderated elsewhere, so they are never looked at.
 */

/**
 * Vision's five-step scale, in its own words. Ordered, so a threshold can be
 * expressed as "this or worse" rather than as a list of names.
 */
export const LIKELIHOODS = [
  "VERY_UNLIKELY",
  "UNLIKELY",
  "POSSIBLE",
  "LIKELY",
  "VERY_LIKELY",
] as const;

export type Likelihood = (typeof LIKELIHOODS)[number] | "UNKNOWN";

export interface SafeSearchVerdict {
  adult: Likelihood;
  racy: Likelihood;
  violence: Likelihood;
}

/**
 * `adult` refuses at "likely", one step before certainty. `racy` is one step
 * laxer: it fires on swimwear and half the film posters ever printed.
 * `violence` catches gore rather than a war film's poster, so it sits with adult.
 */
export const REFUSE_ADULT_AT: Likelihood = "LIKELY";
export const REFUSE_RACY_AT: Likelihood = "VERY_LIKELY";
export const REFUSE_VIOLENCE_AT: Likelihood = "LIKELY";

function atLeast(value: Likelihood, threshold: Likelihood): boolean {
  const seen = LIKELIHOODS.indexOf(value as (typeof LIKELIHOODS)[number]);
  const bar = LIKELIHOODS.indexOf(threshold as (typeof LIKELIHOODS)[number]);
  // UNKNOWN is not on the scale. It means Vision looked and could not say,
  // which is not the same as "no" -- but refusing on it would refuse every
  // picture the moment the API had a bad minute, so it passes.
  if (seen < 0 || bar < 0) return false;
  return seen >= bar;
}

/** "unchecked" (since 19.11.2026): an own photograph Vision cannot judge, an animation or one it could not read. */
export type SafetyRefusal = "adult" | "racy" | "violence" | "unchecked";

export type SafetyDecision = { ok: true } | { ok: false; because: SafetyRefusal };

export function decideSafe(verdict: SafeSearchVerdict): SafetyDecision {
  if (atLeast(verdict.adult, REFUSE_ADULT_AT)) return { ok: false, because: "adult" };
  if (atLeast(verdict.violence, REFUSE_VIOLENCE_AT)) return { ok: false, because: "violence" };
  if (atLeast(verdict.racy, REFUSE_RACY_AT)) return { ok: false, because: "racy" };
  return { ok: true };
}

/**
 * Every own photograph costs a read, a Vision call and a copy per publish.
 * Two hundred is far past any board assembled by hand and keeps one press of
 * Publish from becoming a four-figure bill.
 */
export const MAX_OWN_PICTURES_PER_LIST = 200;

/** Picture ids are folder names; nothing that could climb out of one. */
export const PICTURE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isPictureId(value: unknown): value is string {
  return typeof value === "string" && PICTURE_ID.test(value);
}

/**
 * A picture that passed but sits near a refusal (29.11.2026, update-review BRIEF): one step before each
 * refusal above. `adult` and `violence` at "possible"; `racy` at "likely", one step laxer as its refusal
 * is, or every swimsuit and film poster would be held. An Update of a list people can see waits for staff
 * when a picture new to it is on the edge (src/updateReview.ts); nothing is refused on it.
 */
export const EDGE_ADULT_AT: Likelihood = "POSSIBLE";
export const EDGE_RACY_AT: Likelihood = "LIKELY";
export const EDGE_VIOLENCE_AT: Likelihood = "POSSIBLE";

/** Which of the three puts a picture on the edge, first by weight; null when none does. UNKNOWN never does. */
export function onTheEdge(verdict: SafeSearchVerdict): "adult" | "racy" | "violence" | null {
  if (atLeast(verdict.adult, EDGE_ADULT_AT)) return "adult";
  if (atLeast(verdict.violence, EDGE_VIOLENCE_AT)) return "violence";
  if (atLeast(verdict.racy, EDGE_RACY_AT)) return "racy";
  return null;
}

/**
 * The custom metadata key a copy on the edge is saved with: what Vision said, as JSON. A copy of the copy
 * keeps it, so a copy taken into another list, or one a refused Update left, still says so.
 */
export const EDGE_META = "safeSearchEdge";

/** The metadata a copy of a picture Vision judged [verdict] is saved with: the mark when on the edge, else nothing. */
export function edgeMetaFor(verdict: SafeSearchVerdict | null): Record<string, string> {
  return verdict !== null && onTheEdge(verdict) !== null ? { [EDGE_META]: JSON.stringify(verdict) } : {};
}

/** A copy's edge mark read back from its custom metadata; null when it has none. */
export function readEdgeMeta(custom: Record<string, unknown> | null | undefined): SafeSearchVerdict | null {
  const raw = custom?.[EDGE_META];
  if (typeof raw !== "string") return null;
  try {
    const read = JSON.parse(raw) as Partial<SafeSearchVerdict>;
    return { adult: read.adult ?? "UNKNOWN", racy: read.racy ?? "UNKNOWN", violence: read.violence ?? "UNKNOWN" };
  } catch {
    return { adult: "UNKNOWN", racy: "UNKNOWN", violence: "UNKNOWN" };
  }
}
