/**
 * The levels of a house list, changed alone (Danylo through the Coordinator, 26.12.2026): the house ranks
 * lists people already use. A whole edit would move `updatedAt`, which begun rankings, games, the feed's
 * "recently updated", the sitemap and link pictures all hang on; the cards' order is what rankings point
 * into. So this writes only which tier each card is in. Pure: `community.ts` does the I/O.
 */

/** A tier per card, in the list's own order; null leaves the card unranked. */
export type CardTiers = (number | null)[];

export interface TiersRequest {
  /** The list's `updatedAt` the levels were set against. */
  updatedAt: number;
  itemCount: number;
  /** null takes every level off. */
  tiers: CardTiers | null;
  dryRun: boolean;
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function readTiersRequest(body: unknown): { ok: true; request: TiersRequest } | { ok: false; detail: string } {
  const sent = (typeof body === "object" && body !== null && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const { updatedAt, itemCount, tiers, dryRun } = sent;
  if (!isWhole(updatedAt)) return { ok: false, detail: "updatedAt" };
  if (!isWhole(itemCount)) return { ok: false, detail: "itemCount" };
  if (dryRun !== undefined && typeof dryRun !== "boolean") return { ok: false, detail: "dryRun" };
  if (tiers !== null) {
    if (!Array.isArray(tiers)) return { ok: false, detail: "tiers" };
    if (tiers.length !== itemCount) return { ok: false, detail: "tiers: one per card" };
    const wrong = tiers.findIndex((tier) => tier !== null && !isWhole(tier));
    if (wrong >= 0) return { ok: false, detail: `tiers[${wrong}]` };
  }
  return { ok: true, request: { updatedAt, itemCount, tiers: tiers as CardTiers | null, dryRun: dryRun === true } };
}

export type TiersDecision =
  | { kind: "changed" }
  | { kind: "invalid"; detail: string }
  | { kind: "ok"; items: Record<string, unknown>[]; previous: CardTiers; tiers: CardTiers; changed: number };

/** What the list becomes: every card as stored but for its tier, in the same order. */
export function decideTiers(
  list: { updatedAt: number | null; tierCount: number; items: readonly unknown[] },
  request: TiersRequest,
): TiersDecision {
  if (list.updatedAt !== request.updatedAt || list.items.length !== request.itemCount) return { kind: "changed" };
  const tiers = request.tiers ?? list.items.map(() => null);
  const wrong = tiers.findIndex((tier) => tier !== null && tier >= list.tierCount);
  if (wrong >= 0) return { kind: "invalid", detail: `tiers[${wrong}]: the list has ${list.tierCount}` };
  const cards = list.items as readonly Record<string, unknown>[];
  const previous = cards.map(({ tierIndex }) => (isWhole(tierIndex) && tierIndex < list.tierCount ? tierIndex : null));
  return {
    kind: "ok",
    items: cards.map((card, at) => ({ ...card, tierIndex: tiers[at]! })),
    previous,
    tiers,
    changed: tiers.filter((tier, at) => tier !== previous[at]).length,
  };
}
