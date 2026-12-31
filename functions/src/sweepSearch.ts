import { getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { markedRun } from "./jobRuns";
import { titleNames } from "./editorial";
import { isDemoEmulator, secretsOutsideDemo } from "./emulator";
import { MAX_KEYS, parseTranslations, searchKeysFor, SEARCH_TRANSLATED, SEARCH_WORDS_ONLY, translationPrompt } from "./search";

const geminiApiKey = defineSecret("GEMINI_API_KEY");

/** Config rather than code, so a retired model is a deploy of the same build. */
const MODEL = process.env.SEARCH_MODEL ?? "gemini-3.5-flash-lite";
const BATCH = 20;
const PER_RUN = 100;

/** Where the names live, and the field each one's own name is in. */
const SOURCES = [
  { collection: "publishedLists", name: "title" },
  { collection: "topics", name: "name" },
] as const;

/**
 * Adds every language to the search keys of what was published or proposed
 * since the last run: "звёздные войны" finds Star Wars. A name keeps the keys
 * of its own words meanwhile, so a new list is found at once in the language
 * it was written in. What fails is tried again next run.
 */
export const sweepSearch = onSchedule(
  {
    schedule: "every 15 minutes",
    timeZone: "Etc/UTC",
    region: "europe-west1",
    secrets: secretsOutsideDemo([geminiApiKey]),
    timeoutSeconds: 300,
    memory: "256MiB",
  },
  () => markedRun("sweepSearch", async (run) => {
    const db = getFirestore();
    let done = 0;
    for (const source of SOURCES) {
      const waiting = await db.collection(source.collection).where("searchVersion", "<", SEARCH_TRANSLATED).limit(PER_RUN).get();
      for (let start = 0; start < waiting.docs.length; start += BATCH) {
        const docs = waiting.docs.slice(start, start + BATCH);
        const names = docs.map((doc) => String(doc.get(source.name) ?? ""));
        const translated = await translate(names);
        if (translated === null) {
          run.trouble("translate");
          continue;
        }
        await Promise.all(
          docs.map(async (doc, at) => {
            const fresh = sweptKeys(names[at], doc.get("names"), doc.get("translations"), translated[at]);
            const keys = Number(doc.get("searchVersion")) > SEARCH_WORDS_ONLY ? keysTogether(fresh, doc.get("searchKeys")) : fresh;
            // Only if nobody renamed it meanwhile: a rename starts the keys again.
            await doc.ref
              .update({ searchKeys: keys, searchVersion: SEARCH_TRANSLATED }, { lastUpdateTime: doc.updateTime })
              .then(() => done++)
              .catch(() => undefined);
          }),
        );
      }
    }
    // Picture search answers are kept three days (src/pictureSearch.ts); older ones only take room.
    const stale = await db.collection("pictureCache").where("at", "<", new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)).limit(400).get();
    if (!stale.empty) {
      const batch = db.batch();
      stale.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
    console.log(`Search sweep: translated ${done}, dropped ${stale.size} old picture answers`);
  }),
);

/** New keys first, then the ones an earlier sweep gave the same name: asking again never makes a list harder to find. */
export function keysTogether(fresh: readonly string[], held: unknown): string[] {
  const earlier = Array.isArray(held) ? held.filter((key): key is string => typeof key === "string") : [];
  return [...new Set([...fresh, ...earlier])].slice(0, MAX_KEYS);
}

/** The keys of a name, of the names it was already given (a topic's, or a house list's translations), and of the model's. */
export function sweptKeys(name: string, names: unknown, translations: unknown, translated: readonly string[]): string[] {
  const own = [...Object.values((names as Record<string, unknown> | undefined) ?? {}), ...Object.values(titleNames(name, translations))].filter(
    (one): one is string => typeof one === "string",
  );
  return searchKeysFor([name, ...own, ...translated]);
}

async function translate(names: readonly string[]): Promise<string[][] | null> {
  if (isDemoEmulator()) return names.map(() => []);
  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiApiKey.value() },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: translationPrompt(names) }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });
    if (!upstream.ok) {
      console.error("Search translation refused", upstream.status, await upstream.text());
      return null;
    }
    const body = (await upstream.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    const parsed = parseTranslations(text, names.length);
    if (parsed === null) console.error("Search translation was not the shape asked for", text.slice(0, 500));
    return parsed;
  } catch (error) {
    console.error("Search translation failed", error);
    return null;
  }
}
