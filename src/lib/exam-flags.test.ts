import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AD_FLAG_MAX,
  EXAM_FLAG_MAX,
  EXAM_FLAGS_KEY,
  STANDALONE_FLAG_MAX,
  countExamFlags,
  emptyExamFlags,
  examFlagBadge,
  examFlagDetail,
  examFlagsHaveAny,
  parseExamFlags,
  parseStoredExamFlags,
  readExamFlags,
  serialiseExamFlags,
  setAdNote,
  setAdProof,
  setStandaloneFlag,
  setStandaloneNote,
  writeExamFlags,
} from "./exam-flags.ts";

function memoryStore(initial: Record<string, string> = {}) {
  const bag = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return bag.has(key) ? bag.get(key)! : null;
    },
    setItem(key: string, value: string) {
      bag.set(key, value);
    },
    removeItem(key: string) {
      bag.delete(key);
    },
    bag,
  };
}

test("an empty tracker counts zero flags and uses placeholder-safe labels", () => {
  const empty = emptyExamFlags();
  assert.deepEqual(countExamFlags(empty), { standalone: 0, ad: 0, total: 0 });
  assert.equal(examFlagBadge(empty), `0 / ${EXAM_FLAG_MAX} flags`);
  assert.equal(examFlagDetail(empty), `0 / ${STANDALONE_FLAG_MAX} standalone · 0 / ${AD_FLAG_MAX} AD`);
  assert.equal(examFlagsHaveAny(empty), false);
  assert.equal(empty.standalones.length, 3);
  assert.deepEqual(
    empty.ad.map((row) => row.id),
    ["foothold", "ms01", "dc"],
  );
});

test("standalone and AD ticks update the live flag counts", () => {
  let tracker = emptyExamFlags();
  tracker = setStandaloneFlag(tracker, 0, "local", true);
  tracker = setStandaloneFlag(tracker, 0, "proof", true);
  tracker = setStandaloneFlag(tracker, 2, "local", true);
  tracker = setAdProof(tracker, "foothold", true);
  tracker = setAdProof(tracker, "dc", true);
  tracker = setStandaloneNote(tracker, 1, "  host-two  ");
  tracker = setAdNote(tracker, "ms01", "dc-note\u0000");
  assert.deepEqual(countExamFlags(tracker), { standalone: 3, ad: 2, total: 5 });
  assert.equal(examFlagBadge(tracker), "5 / 9 flags");
  assert.equal(examFlagDetail(tracker), "3 / 6 standalone · 2 / 3 AD");
  assert.equal(tracker.standalones[1]?.note, "host-two");
  assert.equal(tracker.ad[1]?.note, "dc-note");
  assert.equal(examFlagsHaveAny(tracker), true);
});

test("parseExamFlags drops junk, keeps known ticks, and rejects a non-object", () => {
  assert.equal(parseExamFlags("not-json"), null);
  assert.equal(parseExamFlags(["nope"]), null);
  assert.equal(parseExamFlags({ standalones: "bad" }), null);
  const parsed = parseExamFlags({
    standalones: [
      { note: "alpha", local: true, proof: "yes" },
      { local: true },
      null,
      { local: true, proof: true },
    ],
    ad: [
      { id: "dc", proof: true, note: "dc-box" },
      { id: "foothold", proof: true },
      { id: "ms01", proof: false, extra: true },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed?.standalones[0]?.note, "alpha");
  assert.equal(parsed?.standalones[0]?.local, true);
  assert.equal(parsed?.standalones[0]?.proof, false);
  assert.equal(parsed?.standalones[1]?.local, true);
  assert.equal(parsed?.standalones[2]?.local, false);
  assert.equal(parsed?.ad[0]?.id, "foothold");
  assert.equal(parsed?.ad[0]?.proof, true);
  assert.equal(parsed?.ad[1]?.proof, false);
  assert.equal(parsed?.ad[2]?.proof, true);
  assert.equal(parsed?.ad[2]?.note, "dc-box");
  assert.deepEqual(countExamFlags(parsed!), { standalone: 2, ad: 2, total: 4 });
});

test("the tracker persists under its own localStorage key and clears when empty", () => {
  const storage = memoryStore();
  assert.deepEqual(readExamFlags(storage), emptyExamFlags());
  let tracker = setStandaloneFlag(emptyExamFlags(), 0, "proof", true);
  tracker = setAdProof(tracker, "ms01", true);
  writeExamFlags(storage, tracker);
  assert.equal(storage.bag.has(EXAM_FLAGS_KEY), true);
  assert.deepEqual(readExamFlags(storage), tracker);
  writeExamFlags(storage, emptyExamFlags());
  assert.equal(storage.getItem(EXAM_FLAGS_KEY), null);
  storage.setItem(EXAM_FLAGS_KEY, "{");
  assert.deepEqual(parseStoredExamFlags(storage.getItem(EXAM_FLAGS_KEY)), emptyExamFlags());
  assert.equal(serialiseExamFlags(tracker).includes("ms01"), true);
});

test("the Home tracker panel does not add a timer or a 70-point bar", () => {
  const panel = readFileSync(new URL("../components/exam-flag-tracker.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../components/global-config.tsx", import.meta.url), "utf8");
  assert.match(panel, /EXAM FLAG TRACKER/);
  assert.match(panel, /Reset tracker/);
  assert.match(panel, /hostname or IP/);
  assert.equal(panel.includes("70/100"), false);
  assert.equal(panel.includes("Start timer"), false);
  assert.equal(panel.includes("@keyframes"), false);
  assert.match(home, /ExamFlagTracker/);
  assert.match(home, /23h 45m|examClock/);
});
