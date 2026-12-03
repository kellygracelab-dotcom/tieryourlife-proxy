import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import type { Identity } from "../src/auth";
import { eraseAccount } from "../src/erase";

/** B14 (= P4) and B15 (Codex audit, 01.12.2026): a topic counts the lists it has, and no list names a topic that is gone. */

let deleteTopic: typeof import("../src/community").deleteTopic;
let joinsGoneTopic: typeof import("../src/community").joinsGoneTopic;
before(async () => {
  process.env.MODERATOR_UID = "owner-uid";
  process.env.MODERATOR_EMAIL = "";
  ({ deleteTopic, joinsGoneTopic } = await import("../src/community"));
});

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "warn", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

describe("accountErasureDecrementsTopicExactlyOnce", () => {
  it("takes the erased author's list off somebody else's topic once, and never below none", async () => {
    fakes.users.set("old1", { uid: "old1", providerData: [{ providerId: "google.com", uid: "g" }] });
    fakes.db.seed("topics/theirs", { name: "Films", status: "approved", createdBy: "someone", listCount: 2 });
    fakes.db.seed("topics/drifted", { name: "Games", status: "approved", createdBy: "someone", listCount: 0 });
    fakes.db.seed("publishedLists/L1", { authorUid: "old1", title: "Mine", topicId: "theirs" });
    fakes.db.seed("publishedLists/L2", { authorUid: "old1", title: "Also mine", topicId: "drifted" });
    fakes.db.seed("publishedLists/K", { authorUid: "someone", title: "Theirs", topicId: "theirs" });

    await eraseAccount("old1");
    assert.equal(fakes.db.get("publishedLists/L1"), undefined);
    assert.equal(fakes.db.get("topics/theirs")?.listCount, 1);
    assert.equal(fakes.db.get("topics/drifted")?.listCount, 0, "a count that had drifted stays at none");

    // The erasure repeated after it stopped halfway: the list is gone, nothing is counted again.
    await eraseAccount("old1");
    assert.equal(fakes.db.get("topics/theirs")?.listCount, 1);
    assert.ok(fakes.db.get("publishedLists/K"));
  });
});

describe("topicRemovalAndPublicationKeepReferenceValid", () => {
  const owner = { uid: "owner-uid", isAnonymous: false, name: "Owner", picture: null, email: null } as Identity;
  async function remove(topicId: string) {
    const answer = { status: 0, body: {} as Record<string, unknown> };
    const response = {
      status: (code: number) => ((answer.status = code), response),
      json: (sent: Record<string, unknown>) => ((answer.body = sent), response),
      send: () => response,
      setHeader: () => response,
    };
    await deleteTopic(response as never, owner, topicId);
    return answer;
  }
  /** What the publishing transaction does with a topic it joins: refuse when it is gone, else write the list and count it. */
  async function publishInto(listId: string, topicId: string): Promise<"written" | "changed"> {
    const db = fakes.db as unknown as FirebaseFirestore.Firestore;
    return db.runTransaction(async (transaction) => {
      if (await joinsGoneTopic(transaction, topicId)) return "changed";
      transaction.set(db.collection("publishedLists").doc(listId), { authorUid: "a", title: "New", topicId });
      transaction.update(db.collection("topics").doc(topicId), { listCount: 1 });
      return "written";
    });
  }
  const everyListsTopicIsThere = () => {
    for (const [path, data] of fakes.db.docs) {
      if (path.startsWith("publishedLists/") && typeof data.topicId === "string") assert.ok(fakes.db.get(`topics/${data.topicId}`), `${path} names ${data.topicId}`);
    }
  };

  beforeEach(() => fakes.db.seed("topics/empty", { name: "Empty", status: "approved", createdBy: "someone", listCount: 0 }));

  it("publication first: the deletion counts the new list and refuses", async () => {
    assert.equal(await publishInto("L", "empty"), "written");
    const answer = await remove("empty");
    assert.equal(answer.status, 409);
    assert.equal(answer.body.code, "NOT_EMPTY");
    everyListsTopicIsThere();
  });

  it("deletion first: the publication finds the topic gone and writes nothing", async () => {
    assert.equal((await remove("empty")).status, 204);
    assert.equal(await publishInto("L", "empty"), "changed");
    assert.equal(fakes.db.get("publishedLists/L"), undefined);
    everyListsTopicIsThere();
  });

  it("a topic already gone is 404", async () => {
    assert.equal((await remove("never")).status, 404);
  });
});
