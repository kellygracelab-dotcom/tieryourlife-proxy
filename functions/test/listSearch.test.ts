import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getFirestore } from "firebase-admin/firestore";
import { install, type Fakes } from "./fakeFirebase";
import { inFeeds } from "../src/feedApproval";
import { searchListsPage } from "../src/listSearch";
import { searchFieldsFor, searchQueryOf } from "../src/search";

/** A list is found by its topic's name, after the lists whose own title holds the words (31.12.2026). */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
});
afterEach(() => fakes.restore());

const topic = (id: string, names: string[], more: Record<string, unknown> = {}) =>
  fakes.db.seed(`topics/${id}`, { name: names[0], status: "approved", section: "film_tv", followerCount: 0, ...searchFieldsFor(names), ...more });
const list = (id: string, title: string, topicId: string | null, more: Record<string, unknown> = {}) =>
  fakes.db.seed(`publishedLists/${id}`, { title, topicId, category: "film_tv", popularKey: `0.${id}`, ...searchFieldsFor([title]), ...more });

interface Asked {
  after?: string;
  section?: string;
  topic?: string;
  pageSize?: number;
}

async function page(typed: string, options: Asked = {}) {
  const lists = getFirestore().collection("publishedLists");
  const scoped = options.topic ? lists.where("topicId", "==", options.topic) : options.section ? lists.where("category", "==", options.section) : lists;
  const found = await searchListsPage({
    lists: scoped,
    search: searchQueryOf(typed)!,
    section: options.section ?? null,
    topic: options.topic ?? null,
    after: options.after ? await lists.doc(options.after).get() : null,
    shown: (doc) => inFeeds(doc.data()),
    pageSize: options.pageSize ?? 20,
  });
  return { ids: found.rows.map((doc) => doc.id), next: found.next?.id ?? null };
}
const ids = async (typed: string, options: Asked = {}) => (await page(typed, options)).ids;

describe("searchListsPage", () => {
  beforeEach(() => {
    topic("marvel", ["Marvel", "Марвел", "マーベル"]);
    topic("dc", ["DC"]);
    list("mcu", "Every MCU film", "marvel");
    list("villains", "Best villains", "marvel");
    list("aa-own", "Marvel or DC", null);
    list("batman", "Batman films", "dc");
  });

  it("puts the lists with the word in their title first, then the topic's, the most popular first", async () => {
    assert.deepEqual(await ids("marvel"), ["aa-own", "villains", "mcu"]);
  });

  it("finds them by any of the topic's names, and by the start of one", async () => {
    assert.deepEqual(await ids("марвел"), ["villains", "mcu"]);
    assert.deepEqual(await ids("マーベル"), ["villains", "mcu"]);
    assert.deepEqual(await ids("marv"), ["aa-own", "villains", "mcu"]);
  });

  it("gives a list its title and its topic both name once", async () => {
    list("zz-both", "Marvel heroes", "marvel");
    assert.deepEqual(await ids("marvel"), ["aa-own", "zz-both", "villains", "mcu"]);
  });

  it("takes a word from the topic and another from the title", async () => {
    assert.deepEqual(await ids("marvel film"), ["mcu"]);
    assert.deepEqual(await ids("marvel cars"), []);
  });

  it("follows a list to another topic and a topic to another name", async () => {
    list("mcu", "Every MCU film", "dc");
    assert.deepEqual(await ids("marvel"), ["aa-own", "villains"]);
    topic("marvel", ["Superheroes"]);
    assert.deepEqual(await ids("marvel"), ["aa-own"]);
    assert.deepEqual(await ids("superheroes"), ["villains"]);
  });

  it("leaves out lists nobody is shown and topics not approved", async () => {
    list("hidden", "Hidden", "marvel", { underReview: true });
    list("waiting", "Waiting", "marvel", { awaitingApproval: true });
    topic("fresh", ["Marvel comics"], { status: "pending" });
    list("comics", "Comics", "fresh");
    assert.deepEqual(await ids("marvel"), ["aa-own", "villains", "mcu"]);
  });

  it("keeps to the section or the topic searched in", async () => {
    topic("games", ["Marvel games"], { section: "games" });
    list("rivals", "Rivals", "games", { category: "games" });
    assert.deepEqual(await ids("marvel", { section: "games" }), ["rivals"]);
    assert.deepEqual(await ids("marvel", { topic: "marvel" }), ["villains", "mcu"]);
  });

  it("gives every list once across the pages, whatever the size of a page", async () => {
    for (let at = 0; at < 5; at += 1) list(`t${at}`, `Marvel ${at}`, at % 2 ? "marvel" : null);
    for (let at = 0; at < 7; at += 1) list(`u${at}`, `Untitled ${at}`, "marvel");
    const all = await ids("marvel", { pageSize: 100 });
    assert.equal(all.length, 15);
    for (const pageSize of [2, 3, 4, 6, 7, 15]) {
      const seen: string[] = [];
      let after: string | undefined;
      do {
        const one = await page("marvel", { pageSize, after });
        assert.ok(one.ids.length <= pageSize);
        seen.push(...one.ids);
        after = one.next ?? undefined;
      } while (after);
      assert.deepEqual(seen, all, `pages of ${pageSize}`);
    }
  });

  it("asks for no topic's lists when no topic is named so", async () => {
    const before = fakes.db.reads;
    assert.deepEqual(await ids("batman"), ["batman"]);
    assert.equal(fakes.db.reads - before, 1);
  });
});
