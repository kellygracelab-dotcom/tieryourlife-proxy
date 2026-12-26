/**
 * The rules for what people post, accepted before anything of theirs reaches other people (Play's
 * user-generated content policy; Codex audit PX10, 03.12.2026). The rules' words are in CONTRACT.md
 * ("Rules for public content"), each client shows them in its language; [RULES_VERSION] names them, and
 * changes whenever their meaning does, so everybody accepts the new ones.
 *
 * An account's acceptance is `accounts/{uid}/settings/rules` `{version, acceptedAt}`, beside its other
 * settings and erased with them; no client Firestore access. It is read and written through
 * `GET /boards/settings` and `PUT /boards/settings/rules`.
 *
 * Asking for it is a switch, `config/rulesConsent` `{required: boolean}`, read at most every
 * [SWITCH_READ_MS] per instance (every time under the demo emulators). No document, or one that cannot
 * be read, means not required: the clients that ask for acceptance (Android AD08, Web WB10) ship first,
 * and the Backend chat turns it on once both are live. Required, a public contribution (`lists.ts`
 * routes in [contributesPublicly]) by an account that has not accepted the version now in force is
 * `403 RULES_NOT_ACCEPTED`; the owner and moderators never are, nor is anything private.
 */

import { getFirestore } from "firebase-admin/firestore";
import { isDemoEmulator } from "./emulator";

/** The rules in force: their date. A new date is a new text everybody accepts again. */
export const RULES_VERSION = "2026-12-03";
export const RULES_SWITCH = "config/rulesConsent";
export const RULES_DOCUMENT = "rules";
const SWITCH_READ_MS = 60_000;

let known: { readAtMs: number; required: boolean } | null = null;

/** Whether public contributions need the rules accepted now. Unset or unreadable: not required. */
export async function rulesRequired(nowMs: number = Date.now(), demo: boolean = isDemoEmulator()): Promise<boolean> {
  if (!demo && known && nowMs - known.readAtMs < SWITCH_READ_MS) return known.required;
  const doc = await getFirestore().doc(RULES_SWITCH).get().catch(() => null);
  const required = doc !== null && doc.exists && doc.get("required") === true;
  known = { readAtMs: nowMs, required };
  return required;
}

/** Forgets the switch this instance read; for tests. */
export function forgetRulesSwitch(): void {
  known = null;
}

export interface RulesAcceptance {
  version: string;
  /** The server's time, ms. */
  acceptedAt: number;
}

export function readAcceptance(raw: unknown): RulesAcceptance | null {
  const data = (raw ?? null) as Record<string, unknown> | null;
  if (data === null || typeof data.version !== "string" || typeof data.acceptedAt !== "number") return null;
  return { version: data.version, acceptedAt: data.acceptedAt };
}

/** What the clients are told: the rules in force, what the account accepted, and whether it is asked for yet. */
export interface RulesWire {
  version: string;
  acceptedVersion: string | null;
  acceptedAt: number | null;
  /** True once accepting is required for public contributions. */
  required: boolean;
}

export function rulesWire(accepted: RulesAcceptance | null, required: boolean): RulesWire {
  return { version: RULES_VERSION, acceptedVersion: accepted?.version ?? null, acceptedAt: accepted?.acceptedAt ?? null, required };
}

export const acceptedNow = (accepted: RulesAcceptance | null): boolean => accepted?.version === RULES_VERSION;

const LIST_ID = /^[A-Za-z0-9]{20}$/;

/**
 * Whether a request to `lists` puts something of the caller's in front of other people: a new list
 * (`POST /lists`), its Update (`POST /lists/{id}`), a ranking (`PUT /lists/{id}/rankings/mine`), a shared link's
 * own cards (`PUT /lists/{id}/shared-cards/mine`), the name and face on everything of theirs (`PATCH /lists`), a topic (`POST /lists/topics`) or a section
 * proposal (`POST /lists/sections/proposals`). Reading, following, liking, reporting, taking, withdrawing
 * and every private board are not.
 */
export function contributesPublicly(method: string, segments: readonly string[]): boolean {
  if (method === "POST" && segments.length === 0) return true;
  if (method === "POST" && segments.length === 1 && LIST_ID.test(segments[0])) return true;
  if (method === "PATCH" && segments.length === 0) return true;
  if (method === "PUT" && segments.length === 3 && (segments[1] === "rankings" || segments[1] === "shared-cards") && segments[2] === "mine") return true;
  if (method === "POST" && segments.length === 1 && segments[0] === "topics") return true;
  if (method === "POST" && segments.length === 2 && segments[0] === "sections" && segments[1] === "proposals") return true;
  return false;
}

export function rulesRefusalBody(accepted: RulesAcceptance | null) {
  return { error: "Accept the rules for public content first", code: "RULES_NOT_ACCEPTED", rules: rulesWire(accepted, true) };
}

/**
 * The refusal a request to `lists` gets for want of the rules, or null: only a public contribution, only
 * while required, never a guest's (each route refuses those itself), never staff's.
 */
export async function rulesRefusal(
  identity: { uid: string; isAnonymous: boolean },
  method: string,
  segments: readonly string[],
  isStaff: () => Promise<boolean>,
): Promise<ReturnType<typeof rulesRefusalBody> | null> {
  if (identity.isAnonymous || !contributesPublicly(method, segments) || !(await rulesRequired())) return null;
  const accepted = await readRulesAcceptance(identity.uid);
  if (acceptedNow(accepted) || (await isStaff())) return null;
  return rulesRefusalBody(accepted);
}

const rulesOf = (uid: string) => getFirestore().collection("accounts").doc(uid).collection("settings").doc(RULES_DOCUMENT);

export async function readRulesAcceptance(uid: string): Promise<RulesAcceptance | null> {
  return readAcceptance((await rulesOf(uid).get()).data());
}

export { rulesOf };
