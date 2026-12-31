/**
 * The lists a search finds: first those whose own title holds every typed word, in any of the app's
 * languages (src/search.ts), then those of a topic whose name does, or whose name and the title do between
 * them: "marvel" finds Every MCU film, which is in Marvel (31.12.2026). The topics are looked up as the search
 * comes, by the names they have now, so a list moved, a topic renamed and a list published a second ago need
 * nothing written again. Who may see a list is the caller's to say.
 */
import { getFirestore } from "firebase-admin/firestore";
import { fillVisible } from "./anonymous";
import { matchesSearch, type SearchQuery } from "./search";

type Doc = FirebaseFirestore.QueryDocumentSnapshot;

/** How many topics holding the word asked of Firestore are read, the most followed first. */
const TOPICS_READ = 100;
/** The most values Firestore takes in one `in`. */
export const TOPICS_SEARCHED = 30;

export interface ListSearch {
  /** The published lists of the section, author or topic asked for: where titles are looked for. */
  lists: FirebaseFirestore.Query;
  search: SearchQuery;
  section: string | null;
  topic: string | null;
  /** The last list of the page before. */
  after: FirebaseFirestore.DocumentSnapshot | null;
  /** Whether this list may be shown here, whatever it is called. */
  shown: (doc: Doc) => boolean;
  pageSize: number;
}

/**
 * One page. The page after resumes from the last list shown, and that list's own title says which of the
 * two parts it came from, so the cursor is the plain id the clients already send.
 */
export async function searchListsPage(ask: ListSearch): Promise<{ rows: Doc[]; next: Doc | null }> {
  const { search, after, shown, pageSize } = ask;
  const byTitle = (doc: FirebaseFirestore.DocumentSnapshot) => matchesSearch(doc.get("searchKeys"), search);
  const fill = (from: FirebaseFirestore.Query, keep: (doc: Doc) => boolean, size: number) =>
    fillVisible<Doc>(async (last) => (await (last ? from.startAfter(last) : from).limit(pageSize).get()).docs, (doc) => shown(doc) && keep(doc), size);

  let rows: Doc[] = [];
  const pastTitles = after !== null && !byTitle(after);
  if (!pastTitles) {
    const titled = ask.lists.where("searchKeys", "array-contains", search.key);
    const page = await fill(after ? titled.startAfter(after) : titled, byTitle, pageSize);
    if (page.next !== null) return page;
    rows = page.rows;
  }

  const topics = await topicsHolding(search, ask.section, ask.topic);
  if (topics.size === 0) return { rows, next: null };
  // The order Popular has, on the index a topic's page reads; every list carries its key from publication.
  const inTopics = getFirestore().collection("publishedLists").where("topicId", "in", [...topics.keys()]).orderBy("popularKey", "desc");
  const byTopic = (doc: Doc) => {
    const named = topics.get(String(doc.get("topicId")));
    return named !== undefined && !byTitle(doc) && matchesSearch([...named, ...((doc.get("searchKeys") as string[] | undefined) ?? [])], search);
  };
  const page = await fill(pastTitles ? inTopics.startAfter(after) : inTopics, byTopic, pageSize - rows.length);
  return { rows: [...rows, ...page.rows], next: page.next };
}

/** The approved topics whose names hold the longest typed word, those holding every word first, with their keys by id. */
async function topicsHolding(search: SearchQuery, section: string | null, topic: string | null): Promise<Map<string, string[]>> {
  const read = await getFirestore()
    .collection("topics")
    .where("searchKeys", "array-contains", search.key)
    .where("status", "==", "approved")
    .orderBy("followerCount", "desc")
    .limit(TOPICS_READ)
    .get();
  // A topic decides its lists' section itself, so a section asked for is asked of the topics.
  const asked = read.docs.filter((doc) => (topic !== null ? doc.id === topic : section === null || doc.get("section") === section));
  const whole = asked.filter((doc) => matchesSearch(doc.get("searchKeys"), search));
  const partly = asked.filter((doc) => !whole.includes(doc));
  return new Map([...whole, ...partly].slice(0, TOPICS_SEARCHED).map((doc) => [doc.id, doc.get("searchKeys") as string[]]));
}
