/** The trigger that clears a shared link's own pictures once its document is gone (src/sharedCards.ts). */
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { clearSharedFolder, SHARED_CARDS } from "./sharedCards";

/**
 * The site's function deletes the document when its last link goes and has no right to delete files; whoever
 * deletes it, the folder goes after. Files that cannot be deleted now are kept for the retries every quarter
 * of an hour (src/pictureDeletions.ts), so the function itself has no retry policy.
 */
export const sharedCardsGone = onDocumentDeleted(
  {
    document: `${SHARED_CARDS}/{id}`,
    region: "europe-west1",
    timeoutSeconds: 120,
    memory: "256MiB",
    maxInstances: 2,
  },
  async (event) => {
    await clearSharedFolder(event.data?.data(), "withdrawn");
  },
);
