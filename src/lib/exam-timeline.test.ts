import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  EXAM_FLAGS_KEY,
  emptyExamFlags,
  getExamFlags,
  setAdProof,
  setStandaloneFlag,
  setStandaloneLocalValue,
  setStandaloneNote,
  updateExamFlags,
} from "./exam-flags.ts";
import {
  EXAM_TIMELINE_KEY,
  TIMELINE_SECTION_END,
  TIMELINE_SECTION_START,
  appendLogEntry,
  buildTimelineSection,
  emptyExamTimeline,
  examElapsedMs,
  feedTimelineIntoMethodology,
  feedTimelineIntoReport,
  formatDuration,
  formatLogEntry,
  formatStamp,
  getExamTimeline,
  isExamRunning,
  logCapturedFlags,
  newlyCapturedFlags,
  parseExamTimeline,
  pauseExamClock,
  readExamTimeline,
  reloadExamTimeline,
  removeLogEntry,
  setActiveTarget,
  startExamClock,
  targetElapsedMs,
  timelineHasAny,
  timelineTargetLabel,
  writeExamTimeline,
} from "./exam-timeline.ts";
import {
  DESK_BACKUP_APP,
  backupSavedNote,
  buildDeskBackup,
  exportDeskBackup,
  importDeskBackup,
} from "./desk-backup.ts";
import { REPORT_STORE_KEY, blankReport } from "./report-model.ts";

const T0 = new Date(2026, 11, 30, 9, 0, 0).getTime();
const MIN = 60_000;

function memory() {
  const bag = new Map<string, string>();
  return {
    bag,
    getItem: (key: string) => (bag.has(key) ? bag.get(key)! : null),
    setItem: (key: string, value: string) => void bag.set(key, value),
    removeItem: (key: string) => void bag.delete(key),
  };
}

test("durations and stamps format as HH:MM:SS and local YYYY-MM-DD HH:MM:SS", () => {
  assert.equal(formatDuration(0), "00:00:00");
  assert.equal(formatDuration(999), "00:00:00");
  assert.equal(formatDuration(61_000), "00:01:01");
  assert.equal(formatDuration(3 * 60 * MIN + 5 * MIN + 7000), "03:05:07");
  assert.equal(formatDuration(25 * 60 * MIN), "25:00:00");
  assert.equal(formatDuration(-5000), "00:00:00");
  assert.equal(formatStamp(T0), "2026-12-30 09:00:00");
});

test("the exam clock counts only while running and keeps banked time across pauses", () => {
  let tl = emptyExamTimeline();
  assert.equal(examElapsedMs(tl, T0 + 10 * MIN), 0);
  tl = startExamClock(tl, T0);
  assert.equal(isExamRunning(tl), true);
  assert.equal(tl.startedAt, T0);
  assert.equal(examElapsedMs(tl, T0 + 10 * MIN), 10 * MIN);
  // Starting again while running changes nothing.
  assert.equal(startExamClock(tl, T0 + 5 * MIN), tl);
  tl = pauseExamClock(tl, T0 + 10 * MIN);
  assert.equal(isExamRunning(tl), false);
  assert.equal(examElapsedMs(tl, T0 + 60 * MIN), 10 * MIN);
  assert.equal(pauseExamClock(tl, T0 + 60 * MIN), tl);
  tl = startExamClock(tl, T0 + 60 * MIN);
  assert.equal(tl.startedAt, T0);
  assert.equal(examElapsedMs(tl, T0 + 65 * MIN), 15 * MIN);
  assert.deepEqual(
    tl.log.map((entry) => entry.text),
    ["Exam clock started", "Exam clock paused", "Exam clock resumed"],
  );
});

test("per-target time follows the active target and only grows while the clock runs", () => {
  let tl = startExamClock(emptyExamTimeline(), T0);
  tl = setActiveTarget(tl, "standalone-1", T0);
  tl = setActiveTarget(tl, "standalone-2", T0 + 30 * MIN);
  assert.equal(targetElapsedMs(tl, "standalone-1", T0 + 50 * MIN), 30 * MIN);
  assert.equal(targetElapsedMs(tl, "standalone-2", T0 + 50 * MIN), 20 * MIN);
  assert.equal(examElapsedMs(tl, T0 + 50 * MIN), 50 * MIN);
  tl = pauseExamClock(tl, T0 + 50 * MIN);
  assert.equal(targetElapsedMs(tl, "standalone-2", T0 + 90 * MIN), 20 * MIN);
  // Switching while paused moves no time.
  tl = setActiveTarget(tl, "ad-ms01", T0 + 90 * MIN);
  assert.equal(targetElapsedMs(tl, "standalone-2", T0 + 90 * MIN), 20 * MIN);
  tl = startExamClock(tl, T0 + 100 * MIN);
  assert.equal(targetElapsedMs(tl, "ad-ms01", T0 + 110 * MIN), 10 * MIN);
  assert.equal(targetElapsedMs(tl, "standalone-1", T0 + 110 * MIN), 30 * MIN);
  // Clearing the active target leaves the time unassigned but keeps the exam clock.
  tl = setActiveTarget(tl, null, T0 + 110 * MIN);
  assert.equal(tl.activeTarget, null);
  assert.equal(examElapsedMs(tl, T0 + 120 * MIN), 70 * MIN);
  assert.equal(targetElapsedMs(tl, "ad-ms01", T0 + 120 * MIN), 10 * MIN);
  const switched = tl.log.filter((entry) => entry.kind === "target").map((entry) => entry.text);
  assert.deepEqual(switched, [
    "Switched to Standalone 1",
    "Switched to Standalone 2",
    "Switched to AD MS01",
    "No active target",
  ]);
});

test("log entries are cleaned, tagged, sorted by time, and removable", () => {
  let tl = emptyExamTimeline();
  tl = appendLogEntry(tl, "  found   creds\u0007 ", "standalone-1", T0 + 5 * MIN);
  tl = appendLogEntry(tl, "earlier note", null, T0 + MIN);
  tl = appendLogEntry(tl, "   ", "ad-dc", T0 + 6 * MIN);
  tl = appendLogEntry(tl, "bad tag", "nope" as never, T0 + 7 * MIN);
  assert.equal(tl.log.length, 3);
  assert.deepEqual(
    tl.log.map((entry) => entry.text),
    ["earlier note", "found creds", "bad tag"],
  );
  assert.equal(tl.log[1]?.target, "standalone-1");
  assert.equal(tl.log[2]?.target, null);
  assert.equal(new Set(tl.log.map((entry) => entry.id)).size, 3);
  assert.equal(formatLogEntry(tl.log[1]!), "2026-12-30 09:05:00 [Standalone 1] found creds");
  assert.equal(formatLogEntry(tl.log[0]!), "2026-12-30 09:01:00 earlier note");
  tl = removeLogEntry(tl, tl.log[0]!.id);
  assert.equal(tl.log.length, 2);
  assert.equal(
    appendLogEntry(tl, "x".repeat(500), null, T0 + 60 * MIN).log.at(-1)?.text.length,
    200,
  );
});

test("target labels add the flag tracker hostname or IP when one is set", () => {
  let flags = emptyExamFlags();
  assert.equal(timelineTargetLabel("standalone-2", flags), "Standalone 2");
  flags = setStandaloneNote(flags, 1, "web-two");
  assert.equal(timelineTargetLabel("standalone-2", flags), "Standalone 2 (web-two)");
  assert.equal(timelineTargetLabel("ad-dc", flags), "AD DC");
});

test("newly ticked flags become timestamped captured entries", () => {
  const before = emptyExamFlags();
  let after = setStandaloneFlag(before, 0, "local", true);
  after = setAdProof(after, "ms01", true);
  assert.deepEqual(newlyCapturedFlags(before, after), [
    { target: "standalone-1", text: "Captured local.txt on Standalone 1" },
    { target: "ad-ms01", text: "Captured proof.txt on AD MS01" },
  ]);
  // Already captured flags are not logged again, and unticking logs nothing.
  assert.deepEqual(newlyCapturedFlags(after, after), []);
  assert.deepEqual(newlyCapturedFlags(after, setStandaloneFlag(after, 0, "local", false)), []);
  // Pasting a flag string ticks the box, so it counts as a capture.
  const pasted = setStandaloneLocalValue(before, 2, "abc123");
  assert.deepEqual(newlyCapturedFlags(before, pasted), [
    { target: "standalone-3", text: "Captured local.txt on Standalone 3" },
  ]);
});

test("the report section lists the clock, per-target time, and the log", () => {
  let flags = setStandaloneNote(emptyExamFlags(), 0, "web-one");
  let tl = startExamClock(emptyExamTimeline(), T0);
  tl = setActiveTarget(tl, "standalone-1", T0);
  tl = appendLogEntry(tl, "foothold", "standalone-1", T0 + 20 * MIN);
  flags = setStandaloneFlag(flags, 0, "local", true);
  tl = appendLogEntry(
    tl,
    "Captured local.txt on Standalone 1",
    "standalone-1",
    T0 + 25 * MIN,
    "flag",
  );
  const section = buildTimelineSection(tl, T0 + 40 * MIN, flags);
  const lines = section.split("\n");
  assert.equal(lines[0], "Exam timeline");
  assert.equal(lines[1], "Exam clock: 00:40:00 (running)");
  assert.equal(lines[2], "Exam started: 2026-12-30 09:00:00");
  assert.equal(lines[3], "Active target: Standalone 1 (web-one)");
  assert.ok(lines.includes("- Standalone 1 (web-one): 00:40:00"));
  assert.ok(lines.includes("- AD DC: 00:00:00"));
  assert.ok(lines.includes("- 2026-12-30 09:20:00 [Standalone 1 (web-one)] foothold"));
  assert.ok(
    lines.includes(
      "- 2026-12-30 09:25:00 [Standalone 1 (web-one)] Captured local.txt on Standalone 1",
    ),
  );
  const empty = buildTimelineSection(emptyExamTimeline(), T0);
  assert.match(empty, /Exam clock: 00:00:00 \(not started\)/);
  assert.match(empty, /- No entries yet\./);
});

test("feeding the timeline appends to Methodologies and replaces an earlier timeline block", () => {
  const section = buildTimelineSection(startExamClock(emptyExamTimeline(), T0), T0 + MIN);
  const first = feedTimelineIntoMethodology("My own notes.", section);
  assert.ok(first.startsWith("My own notes.\n\n" + TIMELINE_SECTION_START));
  assert.ok(first.endsWith(TIMELINE_SECTION_END));
  const later = buildTimelineSection(startExamClock(emptyExamTimeline(), T0), T0 + 90 * MIN);
  const withTail = first + "\n\nAfter the timeline.";
  const second = feedTimelineIntoMethodology(withTail, later);
  assert.equal(second.split(TIMELINE_SECTION_START).length, 2);
  assert.ok(second.includes("Exam clock: 01:30:00 (running)"));
  assert.equal(second.includes("Exam clock: 00:01:00"), false);
  assert.ok(second.startsWith("My own notes."));
  assert.ok(second.endsWith("After the timeline."));
  assert.equal(feedTimelineIntoMethodology("", section).startsWith(TIMELINE_SECTION_START), true);

  const report = { ...blankReport(), methodologies: "Existing methodology." };
  const fed = feedTimelineIntoReport(report, emptyExamTimeline(), T0);
  assert.ok(fed.methodologies.startsWith("Existing methodology."));
  assert.equal(fed.summary, report.summary);
  assert.equal(report.methodologies, "Existing methodology.");
});

test("the timeline survives a localStorage round trip and bad data loads as empty", () => {
  const store = memory();
  let tl = startExamClock(emptyExamTimeline(), T0);
  tl = setActiveTarget(tl, "ad-foothold", T0 + MIN);
  tl = appendLogEntry(tl, "found creds", "ad-foothold", T0 + 2 * MIN);
  tl = pauseExamClock(tl, T0 + 10 * MIN);
  writeExamTimeline(store, tl);
  assert.deepEqual(readExamTimeline(store), tl);
  store.setItem(EXAM_TIMELINE_KEY, "{not json");
  assert.deepEqual(readExamTimeline(store), emptyExamTimeline());
  assert.equal(parseExamTimeline([1, 2]), null);
  assert.equal(parseExamTimeline({ log: "nope" }), null);
  const loose = parseExamTimeline({
    startedAt: T0,
    runningSince: T0,
    examMs: -5,
    activeTarget: "mars",
    targetMs: { "ad-dc": "x", "standalone-1": 4000 },
    log: [
      { at: T0, text: "ok" },
      { text: "no time" },
      null,
      { at: T0, text: "ok", id: "entry-" + T0 + "-0" },
    ],
  });
  assert.ok(loose);
  assert.equal(loose.examMs, 0);
  assert.equal(loose.activeTarget, null);
  assert.equal(loose.targetMs["standalone-1"], 4000);
  assert.equal(loose.targetMs["ad-dc"], 0);
  assert.equal(loose.log.length, 2);
  assert.equal(new Set(loose.log.map((entry) => entry.id)).size, 2);
  // A running stretch without a start is dropped.
  assert.equal(parseExamTimeline({ runningSince: T0 })?.runningSince, null);
  writeExamTimeline(store, emptyExamTimeline());
  assert.equal(store.getItem(EXAM_TIMELINE_KEY), null);
  assert.equal(timelineHasAny(emptyExamTimeline()), false);
  assert.equal(timelineHasAny(tl), true);
});

test("the desk backup round-trips the time tracker and older backups leave it alone", () => {
  const store = memory();
  (globalThis as { localStorage?: unknown }).localStorage = store;
  (globalThis as { window?: unknown }).window = {
    localStorage: store,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => true,
  };
  reloadExamTimeline();
  let tl = startExamClock(emptyExamTimeline(), T0);
  tl = setActiveTarget(tl, "standalone-2", T0);
  tl = appendLogEntry(tl, "foothold on standalone 2", "standalone-2", T0 + 3 * MIN);
  store.setItem(EXAM_TIMELINE_KEY, JSON.stringify(tl));
  reloadExamTimeline();
  updateExamFlags(setStandaloneFlag(getExamFlags(), 0, "proof", true));

  const when = new Date(T0);
  const file = exportDeskBackup(when);
  assert.equal(file.backup.schemaVersion, 2);
  assert.equal(file.included.includes("examTimeline"), true);
  assert.match(backupSavedNote(file.included), /exam time tracker/);
  assert.deepEqual(file.backup.examTimeline, tl);

  store.removeItem(EXAM_TIMELINE_KEY);
  reloadExamTimeline();
  assert.deepEqual(getExamTimeline(), emptyExamTimeline());
  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restored.includes("examTimeline"), true);
  assert.deepEqual(readExamTimeline(store), tl);
  assert.deepEqual(getExamTimeline(), tl);

  // A v2 backup from before the time tracker existed restores and keeps the saved timeline.
  const older = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    examFlags: {
      version: 1,
      standalones: [{ note: "older-box", local: true, proof: false }],
      ad: [],
    },
  });
  const olderRestored = importDeskBackup(older);
  assert.equal(olderRestored.ok, true);
  assert.deepEqual(readExamTimeline(store), tl);
  assert.equal(getExamFlags().standalones[0]?.note, "older-box");

  // A legacy card backup leaves it alone too.
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: {},
  });
  importDeskBackup(legacy);
  assert.deepEqual(readExamTimeline(store), tl);

  // A broken timeline section is skipped and the rest still restores.
  const broken = importDeskBackup(
    JSON.stringify({
      schemaVersion: 2,
      app: DESK_BACKUP_APP,
      examTimeline: "bad",
      examFlags: emptyExamFlags(),
    }),
  );
  assert.equal(broken.ok, true);
  if (!broken.ok) return;
  assert.equal(broken.skipped.includes("examTimeline"), true);
  assert.deepEqual(readExamTimeline(store), tl);

  // A file that only carries the timeline is still recognised as a desk backup.
  store.removeItem(EXAM_TIMELINE_KEY);
  const only = importDeskBackup(JSON.stringify({ app: DESK_BACKUP_APP, examTimeline: tl }));
  assert.equal(only.ok, true);
  assert.deepEqual(readExamTimeline(store), tl);
  assert.equal(typeof REPORT_STORE_KEY, "string");
  assert.equal(typeof EXAM_FLAGS_KEY, "string");
  assert.equal(typeof buildDeskBackup, "function");
});

test("logCapturedFlags writes newly captured flags into the live log", () => {
  const store = memory();
  (globalThis as { localStorage?: unknown }).localStorage = store;
  (globalThis as { window?: unknown }).window = {
    localStorage: store,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => true,
  };
  reloadExamTimeline();
  const before = emptyExamFlags();
  logCapturedFlags(before, setAdProof(before, "dc", true), T0);
  logCapturedFlags(before, before, T0);
  const live = getExamTimeline();
  assert.equal(live.log.length, 1);
  assert.equal(live.log[0]?.text, "Captured proof.txt on AD DC");
  assert.equal(live.log[0]?.target, "ad-dc");
  assert.equal(live.log[0]?.kind, "flag");
  assert.deepEqual(readExamTimeline(store).log, live.log);
});

test("the time tracker panel and flag tracker are wired without innerHTML or CSS animation", () => {
  const panel = readFileSync("src/components/exam-time-tracker.tsx", "utf8");
  const flags = readFileSync("src/components/exam-flag-tracker.tsx", "utf8");
  const home = readFileSync("src/components/global-config.tsx", "utf8");
  assert.equal(panel.includes("innerHTML"), false);
  assert.doesNotMatch(panel, /@keyframes|animation:/);
  assert.match(panel, /Add timeline to Report/);
  assert.match(flags, /logCapturedFlags\(before, after\)/);
  assert.match(home, /<ExamTimeTracker \/>/);
});
