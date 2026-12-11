import { defineString } from "firebase-functions/params";
import { getAuth } from "firebase-admin/auth";

/**
 * Whoever reads the reports. One person, named by configuration rather than
 * by a role in the database: there is no second moderator to add, and a
 * flag on a document is a flag that can be written.
 */
export const moderatorUid = defineString("MODERATOR_UID");
export const moderatorEmail = defineString("MODERATOR_EMAIL");

/**
 * The owner's accounts, by the same two keys `isModerator` reads (src/community.ts): the configured
 * uid, and the account Auth has the configured address verified for. The only accounts the
 * `admin-summary` push goes to (src/pushAddress.ts, 11.12.2026); appointed moderators are not among them.
 */
export async function ownerUids(
  configuredUid: string = moderatorUid.value(),
  configuredEmail: string = moderatorEmail.value(),
): Promise<string[]> {
  const uids = new Set<string>();
  if (configuredUid.length > 0) uids.add(configuredUid);
  const email = configuredEmail.trim().toLowerCase();
  if (email.length > 0) {
    try {
      const owner = await getAuth().getUserByEmail(email);
      if (owner.emailVerified && owner.email?.trim().toLowerCase() === email) uids.add(owner.uid);
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code !== "auth/user-not-found") throw error;
    }
  }
  return [...uids];
}
