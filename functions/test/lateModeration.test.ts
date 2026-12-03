import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { install, type Fakes } from "./fakeFirebase";
import { fileWordingConcernOn, hideAfterReports } from "../src/lateModeration";

/**
 * B16 (Codex audit, 01.12.2026): the wording check's answer and a counted report arrive after the list
 * was read. A late mark never brings a withdrawn list back, never hides a revision nobody judged, and
 * never puts back a list that is already out of the feed.
 */

let fakes: Fakes;
beforeEach(() => {
  fakes = install();
  mock.method(console, "log", () => undefined);
});
afterEach(() => {
  fakes.restore();
  mock.restoreAll();
});

const LIST = "publishedLists/L";
const WATCHED = "reports/L___wording__";
const concern = { listId: "L", reporterUid: "__wording__", reason: "sexual", weighs: false };

describe("lateModerationCannotRecreateOrHideNewRevision", () => {
  it("files the concern and hides the revision whose words were judged", async () => {
    fakes.db.seed(LIST, { title: "Scenes", revision: 1 });
    assert.equal(await fileWordingConcernOn("L", 1, "L___wording__", concern, true), "hidden");
    assert.equal(fakes.db.get(LIST)?.underReview, true);
    assert.deepEqual(fakes.db.get(WATCHED), concern);
  });

  it("files a concern that only queues without hiding", async () => {
    fakes.db.seed(LIST, { title: "Scenes", revision: 1 });
    assert.equal(await fileWordingConcernOn("L", 1, "L___wording__", concern, false), "filed");
    assert.equal(fakes.db.get(LIST)?.underReview, undefined);
    assert.ok(fakes.db.get(WATCHED));
  });

  it("does not bring back a list withdrawn before the wording check answered", async () => {
    // Published as revision 1, withdrawn by its author while the classifier was still thinking.
    assert.equal(await fileWordingConcernOn("L", 1, "L___wording__", concern, true), "gone");
    assert.equal(fakes.db.get(LIST), undefined, "no document with underReview alone");
    assert.equal(fakes.db.get(WATCHED), undefined, "no report about a list nobody can see");
  });

  it("does not hide the corrected revision for the words of the one before", async () => {
    fakes.db.seed(LIST, { title: "Corrected", revision: 2 });
    assert.equal(await fileWordingConcernOn("L", 1, "L___wording__", concern, true), "changed");
    assert.equal(fakes.db.get(LIST)?.underReview, undefined);
    assert.equal(fakes.db.get(WATCHED), undefined);
  });

  it("a report hides the revision it was filed against", async () => {
    fakes.db.seed(LIST, { title: "Scenes", revision: 3 });
    assert.equal(await hideAfterReports("L", 3, ["sexual"]), "hidden");
    assert.equal(fakes.db.get(LIST)?.underReview, true);
  });

  it("a report does not bring back a list withdrawn meanwhile, nor hide its corrected revision", async () => {
    assert.equal(await hideAfterReports("L", 3, ["sexual"]), "gone");
    assert.equal(fakes.db.get(LIST), undefined);
    fakes.db.seed(LIST, { title: "Corrected", revision: 4 });
    assert.equal(await hideAfterReports("L", 3, ["sexual"]), "changed");
    assert.equal(fakes.db.get(LIST)?.underReview, undefined);
  });

  it("a report does not hide a list staff kept after it was read", async () => {
    fakes.db.seed(LIST, { title: "Scenes", revision: 3, reviewed: true });
    assert.equal(await hideAfterReports("L", 3, ["sexual", "hate", "spam"]), "kept");
    assert.equal(fakes.db.get(LIST)?.underReview, undefined);
  });

  it("the sanction in force stays: a list already out of the feed is never put back", async () => {
    fakes.db.seed(LIST, { title: "Scenes", revision: 5, underReview: true });
    assert.equal(await hideAfterReports("L", 4, ["sexual"]), "changed");
    assert.equal(await fileWordingConcernOn("L", 4, "L___wording__", concern, true), "changed");
    assert.equal(fakes.db.get(LIST)?.underReview, true);
    assert.equal(await hideAfterReports("L", 5, ["spam"]), "kept");
    assert.equal(fakes.db.get(LIST)?.underReview, true);
  });

  it("a list from before revisions (none stored) counts as revision 0", async () => {
    fakes.db.seed(LIST, { title: "Old" });
    assert.equal(await hideAfterReports("L", 0, ["sexual"]), "hidden");
  });
});
