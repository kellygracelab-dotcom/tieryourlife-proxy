/**
 * Reports addressed to a person or a thing of theirs other than a list (Play's user-generated content
 * policy; Codex audit PX11, 03.12.2026): somebody's ranking of a list, an author as a person (their name
 * and profile), or the face they are shown with. A list is still reported as before, by
 * `POST /lists/{id}/report`, and `POST /lists/report` with `target.kind: "list"` is the same call.
 *
 * `subjectReports/{subject}_{reporterUid}` `{kind, subject, listId, subjectUid, subjectName,
 * subjectPhotoUrl, reporterUid, weighs, reason, note, createdAt, updatedAt}`, server only. `subject` is
 * `ranking_{listId}_{uid}`, `author_{uid}` or `avatar_{uid}`: one report per person per subject, a second
 * replaces the first and is not counted again; the same reason and note again write nothing. The day's
 * report quota is the one lists use. The cards of their own a person's shared link shows
 * (src/sharedCards.ts) are reported by the link's code, `{kind: "link", code}`, and kept under the same
 * subject as their ranking of that list, with `linkCode`: a takedown removes both. Nothing is hidden automatically: staff decide from
 * `GET /lists/reports` (`subjects`) and `POST /lists/report/settle`.
 */

import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { Response } from "express";
import { auditEntry, type AuditEntry } from "./audit";
import { banFrom, isBanLength, type Ban } from "./bans";
import { replaceKeptBans } from "./banIdentities";
import { countToday, nextDayMs } from "./dailyCount";
import { REPORT_REASONS, type Reason } from "./moderation";
import { rankingIdOf } from "./rankingLikes";
import { SHARED_CARDS, sharedCardsId, sharedCardsWire } from "./sharedCards";

export const SUBJECT_REPORTS = "subjectReports";
/** The newest reports the staff queue is built from, as for lists. */
export const SUBJECT_PAGE = 50;
const MAX_NOTE = 500;
const LIST_ID = /^[A-Za-z0-9]{20}$/;
/** Firebase uids and the house's `tyl-editorial`. */
const UID = /^[A-Za-z0-9_-]{1,128}$/;

export type SubjectTarget =
  | { kind: "ranking"; listId: string; uid: string }
  | { kind: "author"; uid: string }
  | { kind: "avatar"; uid: string };
export type ReportTarget = { kind: "list"; listId: string } | SubjectTarget;

/** The target a body names, or null. */
export function readTarget(raw: unknown): ReportTarget | null {
  const target = (raw ?? null) as Record<string, unknown> | null;
  if (target === null || typeof target !== "object") return null;
  const listId = typeof target.listId === "string" && LIST_ID.test(target.listId) ? target.listId : null;
  const uid = typeof target.uid === "string" && UID.test(target.uid) ? target.uid : null;
  switch (target.kind) {
    case "list":
      return listId === null ? null : { kind: "list", listId };
    case "ranking":
      return listId === null || uid === null ? null : { kind: "ranking", listId, uid };
    case "author":
    case "avatar":
      return uid === null ? null : { kind: target.kind, uid };
    default:
      return null;
  }
}

/** The key all reports about one subject share. */
export function subjectOf(target: SubjectTarget): string {
  return target.kind === "ranking" ? `ranking_${rankingIdOf(target.listId, target.uid)}` : `${target.kind}_${target.uid}`;
}

export interface Subject {
  subject: string;
  listId: string | null;
  uid: string;
  name: string;
  photoUrl: string | null;
}

/**
 * The subject as people see it now, or null when there is nothing there to report: a ranking that is
 * gone, of a list gone or out of the feed, with no cards behind a shared link either (a link outlives a
 * list its author withdrew); a person with no list (with their name on it) and no ranking;
 * a face nobody is shown.
 */
export async function resolveSubject(target: SubjectTarget): Promise<Subject | null> {
  const db = getFirestore();
  const subject = subjectOf(target);
  if (target.kind === "ranking") {
    const [list, ranking, shared] = await db.getAll(
      db.collection("publishedLists").doc(target.listId),
      db.collection("rankings").doc(rankingIdOf(target.listId, target.uid)),
      db.collection(SHARED_CARDS).doc(sharedCardsId(target.listId, target.uid)),
    );
    if (list.exists && list.get("underReview") === true) return null;
    if (!list.exists || !ranking.exists || ranking.get("uid") !== target.uid) {
      if (!shared.exists || shared.get("uid") !== target.uid) return null;
      const known = await shownAs(target.uid);
      return { subject, listId: target.listId, uid: target.uid, name: known?.name ?? "", photoUrl: known?.photoUrl ?? null };
    }
    return { subject, listId: target.listId, uid: target.uid, name: stringOr(ranking.get("authorName"), ""), photoUrl: stringOr(ranking.get("authorPhotoUrl"), null) };
  }
  const shown = await shownAs(target.uid);
  if (shown === null || (target.kind === "avatar" && shown.photoUrl === null)) return null;
  return { subject, listId: null, uid: target.uid, ...shown };
}

/** The name and face a person is shown with now: on their newest list with their name, else a ranking. */
async function shownAs(uid: string): Promise<{ name: string; photoUrl: string | null } | null> {
  const db = getFirestore();
  const lists = await db.collection("publishedLists").where("authorUid", "==", uid).orderBy("updatedAt", "desc").limit(5).get();
  const named = lists.docs.find((doc) => doc.get("anonymous") !== true);
  if (named) return { name: stringOr(named.get("authorName"), ""), photoUrl: stringOr(named.get("authorPhotoUrl"), null) };
  const rankings = await db.collection("rankings").where("uid", "==", uid).limit(1).get();
  const ranking = rankings.docs[0];
  return ranking ? { name: stringOr(ranking.get("authorName"), ""), photoUrl: stringOr(ranking.get("authorPhotoUrl"), null) } : null;
}

function stringOr<T extends string | null>(value: unknown, fallback: T): string | T {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

export interface FilingTools {
  /** The reporter's staff role, null for everybody else (and guests). */
  roleOf(): Promise<"owner" | "moderator" | null>;
  /** Answers 403 TARGET_IS_MODERATOR and says true when a moderator would report staff. */
  refusedAsStaffTarget(role: "owner" | "moderator", uid: string): Promise<boolean>;
  weighs(): Promise<boolean>;
  /** The reporter's new reports per UTC day. */
  dailyLimit: number;
}

/** `POST /lists/report` for a ranking, an author or a face. */
export async function fileSubjectReport(
  response: Response,
  reporter: { uid: string; isAnonymous: boolean },
  target: SubjectTarget,
  body: unknown,
  tools: FilingTools,
  nowMs: number = Date.now(),
  linkCode: string | null = null,
): Promise<void> {
  const source = (body ?? {}) as Record<string, unknown>;
  const reason = REPORT_REASONS.find((known) => known === source.reason);
  if (!reason) return void response.status(400).json({ error: "Pick a reason", code: "INVALID", detail: "reason" });
  const note = typeof source.note === "string" && source.note.trim().length > 0 ? source.note.trim().slice(0, MAX_NOTE) : null;
  if (target.uid === reporter.uid) return void response.status(400).json({ error: "That is yours", code: "INVALID", detail: "target" });
  const subject = await resolveSubject(target);
  if (subject === null) return void response.status(404).json({ error: "Nothing to report there", code: "NOT_FOUND" });
  const role = reporter.isAnonymous ? null : await tools.roleOf();
  if (role !== null && (await tools.refusedAsStaffTarget(role, subject.uid))) return;

  const db = getFirestore();
  const ref = db.collection(SUBJECT_REPORTS).doc(`${subject.subject}_${reporter.uid}`);
  const existing = await ref.get();
  // The same complaint again: one voice, and nothing more to do.
  if (existing.exists && existing.get("reason") === reason && (existing.get("note") ?? null) === note) return void response.status(204).send();
  if (!existing.exists && !(await countToday("reportUsage", reporter.uid, "reports", 1, tools.dailyLimit, nowMs))) {
    const retryAt = nextDayMs(nowMs);
    response.setHeader("Retry-After", String(Math.max(1, Math.ceil((retryAt - nowMs) / 1000))));
    return void response.status(429).json({ error: "Too many reports today", code: "REPORT_DAILY_LIMIT", retryAt });
  }
  await ref.set({
    kind: target.kind,
    subject: subject.subject,
    listId: subject.listId,
    subjectUid: subject.uid,
    subjectName: subject.name,
    subjectPhotoUrl: subject.photoUrl,
    ...(linkCode === null ? {} : { linkCode }),
    reporterUid: reporter.uid,
    weighs: await tools.weighs(),
    reason,
    note,
    createdAt: existing.exists ? existing.get("createdAt") ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  console.log(JSON.stringify({ severity: "NOTICE", message: "COMMUNITY_REVIEW", kind: "subject", subjectKind: target.kind, listId: subject.listId }));
  response.status(204).send();
}

/** One row of the staff queue: one subject and what was said about it. */
export interface QueuedSubject {
  kind: SubjectTarget["kind"];
  /** Send back as `target` to settle it. */
  target: SubjectTarget;
  listId: string | null;
  uid: string;
  name: string;
  /** The face as reported: for `avatar` the picture complained about. */
  photoUrl: string | null;
  /** Newest first. */
  reasons: Reason[];
  notes: string[];
  reportCount: number;
  newestAtMs: number;
  /** A ranking gone since (withdrawn by its reader or with its list), and no shared cards either: only its reports are left. */
  gone: boolean;
  /** For `ranking`: the shared link it was reported from (`/r/{linkCode}` on the site). */
  linkCode?: string;
  /** For `ranking`: the person's own cards their links to the list show now; absent when there are none. */
  sharedCards?: { title: string; imageUrl: string | null }[];
}

/** The newest reports grouped by subject, newest first. */
export async function readSubjectQueue(): Promise<QueuedSubject[]> {
  const db = getFirestore();
  const filed = await db.collection(SUBJECT_REPORTS).orderBy("createdAt", "desc").limit(SUBJECT_PAGE).get();
  const bySubject = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
  for (const doc of filed.docs) {
    const key = String(doc.get("subject"));
    bySubject.set(key, [...(bySubject.get(key) ?? []), doc]);
  }
  const rows: QueuedSubject[] = [];
  for (const docs of bySubject.values()) {
    const newest = [...docs].sort((a, b) => millisOf(b.get("updatedAt") ?? b.get("createdAt")) - millisOf(a.get("updatedAt") ?? a.get("createdAt")));
    const first = newest[0];
    const target = targetOf(first.get("kind"), first.get("listId"), first.get("subjectUid"));
    if (target === null) continue;
    rows.push({
      kind: target.kind,
      target,
      listId: target.kind === "ranking" ? target.listId : null,
      uid: target.uid,
      name: String(first.get("subjectName") ?? ""),
      photoUrl: (first.get("subjectPhotoUrl") as string | null | undefined) ?? null,
      reasons: newest.map((doc) => doc.get("reason") as Reason),
      notes: newest.map((doc) => doc.get("note")).filter((note): note is string => typeof note === "string"),
      reportCount: newest.length,
      newestAtMs: millisOf(first.get("updatedAt") ?? first.get("createdAt")),
      gone: false,
      ...linkOf(newest),
    });
  }
  const rankings = rows.filter((row) => row.target.kind === "ranking");
  if (rankings.length > 0) {
    const docs = await db.getAll(...rankings.map((row) => db.collection("rankings").doc(rankingIdOf(row.listId as string, row.uid))));
    const shared = await db.getAll(...rankings.map((row) => db.collection(SHARED_CARDS).doc(sharedCardsId(row.listId as string, row.uid))));
    docs.forEach((doc, at) => {
      const cards = sharedCardsWire(shared[at].get("addedCards")).map(({ title, imageUrl }) => ({ title, imageUrl }));
      rankings[at].gone = !doc.exists && !shared[at].exists;
      if (cards.length > 0) rankings[at].sharedCards = cards;
    });
  }
  return rows.sort((a, b) => b.newestAtMs - a.newestAtMs);
}

function linkOf(newest: readonly FirebaseFirestore.QueryDocumentSnapshot[]): { linkCode?: string } {
  const code = newest.map((doc) => doc.get("linkCode")).find((one): one is string => typeof one === "string");
  return code === undefined ? {} : { linkCode: code };
}

function targetOf(kind: unknown, listId: unknown, uid: unknown): SubjectTarget | null {
  const target = readTarget({ kind, listId, uid });
  return target === null || target.kind === "list" ? null : target;
}

function millisOf(value: unknown): number {
  const at = value as { toMillis?: () => number } | number | null | undefined;
  if (typeof at === "number") return at;
  return typeof at?.toMillis === "function" ? at.toMillis() : 0;
}

export interface SettlingTools {
  roleOf(): Promise<"owner" | "moderator" | null>;
  refusedAsStaffTarget(role: "owner" | "moderator", uid: string): Promise<boolean>;
  /** Withdraws [uid]'s ranking of [listId] as its reader would, and the cards their links to it show. */
  removeRanking(listId: string, uid: string): Promise<void>;
  /** Takes [url] off everything [uid] is shown on, and deletes it when it is their uploaded photo. */
  takeDownFace(uid: string, url: string): Promise<void>;
}

/**
 * `POST /lists/report/settle` `{target, decision: "dismiss" | "takedown", ban?}`: staff. Dismissing drops
 * the subject's reports. Taking down removes the ranking, or takes the face off everything (and deletes it
 * when it is an uploaded photo); an author is taken down by a ban, which `ban` may add to the others.
 */
export async function settleSubjectReports(response: Response, staff: { uid: string }, body: unknown, tools: SettlingTools): Promise<void> {
  const role = await tools.roleOf();
  if (role === null) return void response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
  const source = (body ?? {}) as Record<string, unknown>;
  const target = readTarget(source.target);
  if (target === null || target.kind === "list") return void response.status(400).json({ error: "Which report?", code: "INVALID", detail: "target" });
  const decision = source.decision;
  if (decision !== "dismiss" && decision !== "takedown") return void response.status(400).json({ error: "Dismiss or take down?", code: "INVALID", detail: "decision" });
  const banLength = source.ban === undefined || source.ban === null ? null : source.ban;
  if (banLength !== null && (!isBanLength(banLength) || decision !== "takedown")) return void response.status(400).json({ error: "Which ban?", code: "INVALID", detail: "ban" });
  if (decision === "takedown" && target.kind === "author" && banLength === null) {
    return void response.status(400).json({ error: "An author is taken down by a ban", code: "INVALID", detail: "ban" });
  }
  if (await tools.refusedAsStaffTarget(role, target.uid)) return;

  const db = getFirestore();
  const subject = subjectOf(target);
  const filed = await db.collection(SUBJECT_REPORTS).where("subject", "==", subject).get();
  const newest = [...filed.docs].sort((a, b) => millisOf(b.get("createdAt")) - millisOf(a.get("createdAt")))[0];
  if (decision === "takedown") {
    if (target.kind === "ranking") await tools.removeRanking(target.listId, target.uid);
    if (target.kind === "avatar") {
      const url = (newest?.get("subjectPhotoUrl") as string | null | undefined) ?? (await resolveSubject(target))?.photoUrl ?? null;
      if (url !== null) await tools.takeDownFace(target.uid, url);
    }
  }
  const batch = db.batch();
  filed.docs.forEach((doc) => batch.delete(doc.ref));
  const log = (entry: AuditEntry) => batch.set(db.collection("auditLog").doc(), { ...entry, at: FieldValue.serverTimestamp() });
  log(auditEntry(staff.uid, role, decision === "takedown" ? "subject.takedown" : "subject.dismiss", `${SUBJECT_REPORTS}/${subject}`, { kind: target.kind, reports: filed.size }, decision === "takedown" ? { removed: target.kind !== "author" } : null));
  let ban: Ban | null = null;
  if (banLength !== null && isBanLength(banLength)) {
    ban = banFrom(banLength, Date.now(), (newest?.get("reason") as string | undefined) ?? null);
    batch.set(db.collection("bans").doc(target.uid), ban);
    log(auditEntry(staff.uid, role, "ban.set", `bans/${target.uid}`, null, { ...ban, length: banLength }));
  }
  await batch.commit();
  if (ban !== null) await replaceKeptBans(target.uid, ban);
  response.status(204).send();
}

/** How many subject reports wait, for `GET /lists/admin/counts`. */
export async function countSubjectReports(): Promise<number> {
  return (await getFirestore().collection(SUBJECT_REPORTS).count().get()).data().count;
}
