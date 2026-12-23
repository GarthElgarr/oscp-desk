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
  pullExamFlagsIntoReport,
  pullExamFlagsNote,
  pullStandaloneIntoReport,
  readExamFlags,
  serialiseExamFlags,
  setAdNote,
  setAdProof,
  setAdProofValue,
  setStandaloneFlag,
  setStandaloneLocalValue,
  setStandaloneNote,
  setStandaloneProofValue,
  writeExamFlags,
} from "./exam-flags.ts";
import { blankReport } from "./report-model.ts";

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
  assert.equal(parsed?.standalones[0]?.localValue, "");
  assert.equal(parsed?.standalones[0]?.proofValue, "");
  assert.equal(parsed?.ad[2]?.proofValue, "");
  assert.deepEqual(countExamFlags(parsed!), { standalone: 2, ad: 2, total: 4 });
});

test("pasting a flag string stores it and ticks the matching box", () => {
  let tracker = emptyExamFlags();
  tracker = setStandaloneNote(tracker, 0, "192.0.2.10");
  tracker = setStandaloneLocalValue(tracker, 0, "  00000000000000000000000000000001\n");
  tracker = setStandaloneProofValue(tracker, 0, "00000000000000000000000000000002");
  tracker = setAdNote(tracker, "dc", "dc01");
  tracker = setAdProofValue(tracker, "dc", "00000000000000000000000000000003");
  assert.equal(tracker.standalones[0]?.localValue, "00000000000000000000000000000001");
  assert.equal(tracker.standalones[0]?.proofValue, "00000000000000000000000000000002");
  assert.equal(tracker.standalones[0]?.local, true);
  assert.equal(tracker.standalones[0]?.proof, true);
  assert.equal(tracker.ad[2]?.proofValue, "00000000000000000000000000000003");
  assert.equal(tracker.ad[2]?.proof, true);
  assert.equal(examFlagBadge(tracker), "3 / 9 flags");
  tracker = setStandaloneFlag(tracker, 1, "local", true);
  assert.equal(tracker.standalones[1]?.local, true);
  assert.equal(tracker.standalones[1]?.localValue, "");
  tracker = setStandaloneLocalValue(tracker, 0, "");
  assert.equal(tracker.standalones[0]?.localValue, "");
  assert.equal(tracker.standalones[0]?.local, true);
});

test("older stored rows without flag strings still load, and a pasted value ticks on read", () => {
  const stored = parseStoredExamFlags(
    JSON.stringify({
      version: 1,
      standalones: [{ note: "legacy-one", local: true, proof: false }],
      ad: [{ id: "foothold", note: "legacy-ad", proof: true }],
    }),
  );
  assert.equal(stored.standalones[0]?.note, "legacy-one");
  assert.equal(stored.standalones[0]?.local, true);
  assert.equal(stored.standalones[0]?.localValue, "");
  assert.equal(stored.standalones[0]?.proofValue, "");
  assert.equal(stored.ad[0]?.proof, true);
  assert.equal(stored.ad[0]?.proofValue, "");
  const pasted = parseExamFlags({
    standalones: [{ note: "192.0.2.10", local: false, proof: false, localValue: "00000000000000000000000000000001" }],
    ad: [{ id: "ms01", note: "ms01", proof: false, proofValue: "00000000000000000000000000000004" }],
  });
  assert.equal(pasted?.standalones[0]?.local, true);
  assert.equal(pasted?.ad[1]?.proof, true);
  assert.deepEqual(countExamFlags(pasted!), { standalone: 1, ad: 1, total: 2 });
});

test("pulling tracker rows into the report keeps an existing write-up and filled flags", () => {
  let tracker = emptyExamFlags();
  tracker = setStandaloneNote(tracker, 0, "192.0.2.10");
  tracker = setStandaloneLocalValue(tracker, 0, "00000000000000000000000000000001");
  tracker = setStandaloneProofValue(tracker, 0, "00000000000000000000000000000002");
  tracker = setStandaloneNote(tracker, 1, "web01");
  tracker = setStandaloneProofValue(tracker, 1, "00000000000000000000000000000005");
  tracker = setAdNote(tracker, "foothold", "192.0.2.20");
  tracker = setAdProofValue(tracker, "foothold", "00000000000000000000000000000006");

  const report = blankReport();
  report.hosts[0]!.ip = "192.0.2.10";
  report.hosts[0]!.hostname = "OLD";
  report.hosts[0]!.localFlag = "kept-local";
  report.hosts[0]!.proofFlag = "kept-proof";
  report.hosts[0]!.enumeration = "nmap kept";
  report.hosts[0]!.foothold = "kept foothold";
  report.hosts[0]!.privesc = "kept privesc";
  report.hosts[1]!.hostname = "web01";
  report.hosts[1]!.proofFlag = "kept-web-proof";
  report.hosts[1]!.enumeration = "web write-up";

  const one = pullStandaloneIntoReport(report, tracker, 0);
  assert.equal(one.pulled, 1);
  assert.equal(one.report.hosts[0]?.localFlag, "00000000000000000000000000000001");
  assert.equal(one.report.hosts[0]?.proofFlag, "00000000000000000000000000000002");
  assert.equal(one.report.hosts[0]?.enumeration, "nmap kept");
  assert.equal(one.report.hosts[0]?.foothold, "kept foothold");
  assert.equal(one.report.hosts[0]?.privesc, "kept privesc");
  assert.equal(one.report.hosts[0]?.hostname, "OLD");

  const pulled = pullExamFlagsIntoReport(report, tracker);
  assert.equal(pulled.pulled, 3);
  assert.equal(pullExamFlagsNote(pulled.pulled), "Pulled 3 hosts into Report");
  const standalone = pulled.report.hosts.find((host) => host.ip === "192.0.2.10");
  const named = pulled.report.hosts.find((host) => host.hostname === "web01");
  const foothold = pulled.report.hosts.find((host) => host.ip === "192.0.2.20");
  assert.equal(standalone?.enumeration, "nmap kept");
  assert.equal(named?.proofFlag, "00000000000000000000000000000005");
  assert.equal(named?.enumeration, "web write-up");
  assert.equal(foothold?.proofFlag, "00000000000000000000000000000006");
  assert.equal(foothold?.kind, "ad");

  tracker = setStandaloneLocalValue(tracker, 0, "");
  tracker = setStandaloneProofValue(tracker, 0, "");
  const again = pullStandaloneIntoReport(pulled.report, tracker, 0);
  assert.equal(again.report.hosts.find((host) => host.ip === "192.0.2.10")?.localFlag, "00000000000000000000000000000001");
  assert.equal(again.report.hosts.find((host) => host.ip === "192.0.2.10")?.proofFlag, "00000000000000000000000000000002");
  assert.equal(again.report.hosts.find((host) => host.ip === "192.0.2.10")?.enumeration, "nmap kept");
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
  assert.match(panel, /paste local\.txt/);
  assert.match(panel, /paste proof\.txt/);
  assert.match(panel, /Send to report/);
  assert.match(panel, /Pull all into report/);
  assert.match(panel, /spellCheck=\{false\}/);
  assert.equal(panel.includes("70/100"), false);
  assert.equal(panel.includes("Start timer"), false);
  assert.equal(panel.includes("@keyframes"), false);
  assert.match(home, /ExamFlagTracker/);
  assert.match(home, /23h 45m|examClock/);
});
