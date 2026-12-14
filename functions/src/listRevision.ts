import { FieldValue } from "firebase-admin/firestore";

/**
 * A published list's revision: a whole number that moves with every write to
 * what the list shows, whoever makes it (the author, the house, staff moving
 * it, the picture refresh, a maintenance script). `updatedAt` is not it: it
 * orders "recently updated" and stands for the version a ranking was made
 * against, so writes the author did not make leave it alone. A list stored
 * before revisions existed is at 0.
 */
export function revisionOf(data: { revision?: unknown } | null | undefined): number {
  const value = data?.revision;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/**
 * The revision the list's content was last written at, by its author, the house or staff (Web, 04.12.2026):
 * `contentRevision` when a write that changed only its pictures' addresses (a late catalogue copy, the
 * picture refresh, an erased account's photos taken off) moved `revision` past it; otherwise `revision`.
 * A client's `baseRevision` from that one on is not stale: those writes change nothing its author wrote.
 */
export function contentRevisionOf(data: { revision?: unknown; contentRevision?: unknown } | null | undefined): number {
  const revision = revisionOf(data);
  const value = data?.contentRevision;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= revision ? value : revision;
}

/** What a write of pictures' addresses only adds beside `nextRevision`: the content revision stays. */
export function keptContentRevision(data: { revision?: unknown; contentRevision?: unknown } | null | undefined): { contentRevision: number } {
  return { contentRevision: contentRevisionOf(data) };
}

/** What a write of the list's content adds (to an update or a merge): its revision is the content's again. */
export function contentWritten(): { contentRevision: FieldValue } {
  return { contentRevision: FieldValue.delete() };
}

/** The field a write outside a transaction adds to move the revision on. */
export function nextRevision(): { revision: FieldValue } {
  return { revision: FieldValue.increment(1) };
}

/**
 * `baseRevision` in a body that replaces a list: the revision the client's
 * copy was read at. Absent or null: the client does not know it, and since 14.12.2026 the list is written
 * only if what was sent is the same by meaning (nothing to write) — otherwise the author is shown the list
 * (`src/sameList.ts`). Anything but a whole number from 0 is "invalid".
 */
export function readBaseRevision(body: unknown): number | null | "invalid" {
  if (body === null || typeof body !== "object" || !("baseRevision" in body)) return null;
  const value = (body as { baseRevision?: unknown }).baseRevision;
  if (value === null || value === undefined) return null;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : "invalid";
}

/** Whether a replacement read at [base] would write over a newer revision. */
export function staleBase(base: number | null, stored: { revision?: unknown } | null | undefined): boolean {
  return base !== null && base !== revisionOf(stored);
}

/** How many of a list's last Updates are known again by their key. */
export const UPDATE_KEYS_KEPT = 10;
const UPDATE_KEY = /^[A-Za-z0-9_-]{8,100}$/;

/**
 * `updateKey` in a body that replaces a list (14.12.2026): one per press of Update, the same when the client
 * sends that press again after a lost answer. Absent or null: none. Anything but 8–100 letters, digits, `-` or `_`
 * is "invalid".
 */
export function readUpdateKey(body: unknown): string | null | "invalid" {
  if (body === null || typeof body !== "object") return null;
  const value = (body as { updateKey?: unknown }).updateKey;
  if (value === null || value === undefined) return null;
  return typeof value === "string" && UPDATE_KEY.test(value) ? value : "invalid";
}

/** One Update a list remembers: its key and the revision it wrote. */
export interface UpdateKeyEntry {
  k: string;
  r: number;
  /** The body's hash (`sentKey`): the same key with another body is not that Update sent again. */
  h?: string;
}

/** The Updates a stored list remembers, oldest first. */
export function updateKeysOf(data: { updateKeys?: unknown } | null | undefined): UpdateKeyEntry[] {
  const raw = data?.updateKeys;
  if (!Array.isArray(raw)) return [];
  return raw.filter((one): one is UpdateKeyEntry => one !== null && typeof one === "object" && typeof one.k === "string" && Number.isSafeInteger(one.r));
}

/** What a list remembers after the Update [key] wrote [revision]: the last [UPDATE_KEYS_KEPT]. */
export function updateKeysAfter(data: { updateKeys?: unknown } | null | undefined, key: string, revision: number, sentKey: string): UpdateKeyEntry[] {
  return [...updateKeysOf(data).filter((one) => one.k !== key), { k: key, r: revision, h: sentKey }].slice(-UPDATE_KEYS_KEPT);
}

/**
 * The revision this very Update already wrote, when it is sent again: its [key] with the same body ([sentKey]).
 * Not one staff refused since (it is not the list). Null: new — a client without keys sending its Update again
 * is answered by content instead (`unchanged` when it is the list).
 */
export function updatedBefore(seen: { updateKeys?: unknown; updateRefused?: unknown } | null | undefined, key: string | null, sentKey: string): number | null {
  if (seen === null || seen === undefined || key === null) return null;
  const entry = updateKeysOf(seen).find((one) => one.k === key && (one.h === undefined || one.h === sentKey));
  if (entry === undefined) return null;
  const refused = (seen.updateRefused as { revision?: unknown } | null | undefined)?.revision;
  return refused === entry.r ? null : entry.r;
}
