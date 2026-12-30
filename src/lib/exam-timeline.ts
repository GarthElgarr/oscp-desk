/**
 * Exam time tracker and timestamped activity log.
 * One exam clock, elapsed time per exam target (the three standalones and the
 * AD set from the Exam Flag Tracker), and a log the Report can pull into
 * section 4, Methodologies.
 */

import { AD_MACHINES, type ExamFlagTracker } from "./exam-flags.ts";
import { blankReport, loadReport, publishReport, type ExamReport } from "./report-model.ts";

export const EXAM_TIMELINE_KEY = "oscp-desk-exam-timeline-v1";

export const TIMELINE_TARGETS = [
  { id: "standalone-1", label: "Standalone 1" },
  { id: "standalone-2", label: "Standalone 2" },
  { id: "standalone-3", label: "Standalone 3" },
  { id: "ad-foothold", label: "AD Foothold" },
  { id: "ad-ms01", label: "AD MS01" },
  { id: "ad-dc", label: "AD DC" },
] as const;

export type TimelineTargetId = (typeof TIMELINE_TARGETS)[number]["id"];

export type TimelineEntryKind = "manual" | "flag" | "clock" | "target";

export type TimelineEntry = {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  text: string;
  target: TimelineTargetId | null;
  kind: TimelineEntryKind;
};

export type ExamTimeline = {
  version: 1;
  /** First time the exam clock was started. */
  startedAt: number | null;
  /** When the current running stretch began. Null while paused or not started. */
  runningSince: number | null;
  /** Exam time banked before the current running stretch. */
  examMs: number;
  activeTarget: TimelineTargetId | null;
  /** Time banked per target before the current running stretch. */
  targetMs: Record<TimelineTargetId, number>;
  log: TimelineEntry[];
};

export type TimelineStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const TEXT_CAP = 200;
const LOG_CAP = 1000;
const MAX_MS = 366 * 24 * 60 * 60 * 1000;

export const TIMELINE_SECTION_START = "--- Exam timeline ---";
export const TIMELINE_SECTION_END = "--- End exam timeline ---";

export function isTimelineTarget(value: unknown): value is TimelineTargetId {
  return typeof value === "string" && TIMELINE_TARGETS.some((target) => target.id === value);
}

export function targetBaseLabel(id: TimelineTargetId): string {
  return TIMELINE_TARGETS.find((target) => target.id === id)?.label ?? id;
}

/** "Standalone 2" or "Standalone 2 (hostname or IP)" when the flag tracker has a note. */
export function timelineTargetLabel(id: TimelineTargetId, flags?: ExamFlagTracker | null): string {
  const base = targetBaseLabel(id);
  if (!flags) return base;
  let note = "";
  if (id.startsWith("standalone-")) {
    const index = Number(id.slice("standalone-".length)) - 1;
    note = flags.standalones[index]?.note ?? "";
  } else {
    const adId = id.slice("ad-".length);
    note = flags.ad.find((row) => row.id === adId)?.note ?? "";
  }
  note = note.trim();
  return note ? `${base} (${note})` : base;
}

function emptyTargetMs(): Record<TimelineTargetId, number> {
  return {
    "standalone-1": 0,
    "standalone-2": 0,
    "standalone-3": 0,
    "ad-foothold": 0,
    "ad-ms01": 0,
    "ad-dc": 0,
  };
}

export function emptyExamTimeline(): ExamTimeline {
  return {
    version: 1,
    startedAt: null,
    runningSince: null,
    examMs: 0,
    activeTarget: null,
    targetMs: emptyTargetMs(),
    log: [],
  };
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = "";
  for (const ch of value.replace(/\s+/g, " ").trim()) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue;
    out += ch;
    if (out.length >= TEXT_CAP) break;
  }
  return out;
}

function asTime(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value);
}

function asMs(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.floor(value), MAX_MS);
}

function asKind(value: unknown): TimelineEntryKind {
  return value === "flag" || value === "clock" || value === "target" ? value : "manual";
}

function asEntry(value: unknown, index: number): TimelineEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const at = asTime(row.at);
  const text = cleanText(row.text);
  if (at === null || !text) return null;
  const id =
    typeof row.id === "string" && row.id.trim() && row.id.length <= 64
      ? row.id.trim()
      : `entry-${at}-${index}`;
  return {
    id,
    at,
    text,
    target: isTimelineTarget(row.target) ? row.target : null,
    kind: asKind(row.kind),
  };
}

function sortLog(log: TimelineEntry[]): TimelineEntry[] {
  return [...log].sort((a, b) => a.at - b.at);
}

/** Null means the document is not a usable timeline. */
export function parseExamTimeline(value: unknown): ExamTimeline | null {
  if (value == null) return emptyExamTimeline();
  if (typeof value === "string") {
    try {
      return parseExamTimeline(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.log !== undefined && !Array.isArray(row.log)) return null;
  if (
    row.targetMs !== undefined &&
    (!row.targetMs || typeof row.targetMs !== "object" || Array.isArray(row.targetMs))
  ) {
    return null;
  }
  const targetMs = emptyTargetMs();
  const stored = (row.targetMs ?? {}) as Record<string, unknown>;
  for (const target of TIMELINE_TARGETS) targetMs[target.id] = asMs(stored[target.id]);
  const log: TimelineEntry[] = [];
  const seen = new Set<string>();
  const rows = Array.isArray(row.log) ? row.log : [];
  for (let i = 0; i < rows.length && log.length < LOG_CAP; i += 1) {
    const entry = asEntry(rows[i], i);
    if (!entry) continue;
    let id = entry.id;
    let n = 2;
    while (seen.has(id)) id = `${entry.id}-${n++}`;
    seen.add(id);
    log.push(id === entry.id ? entry : { ...entry, id });
  }
  const startedAt = asTime(row.startedAt);
  return {
    version: 1,
    startedAt,
    runningSince: startedAt === null ? null : asTime(row.runningSince),
    examMs: asMs(row.examMs),
    activeTarget: isTimelineTarget(row.activeTarget) ? row.activeTarget : null,
    targetMs,
    log: sortLog(log),
  };
}

export function serialiseExamTimeline(timeline: ExamTimeline): string {
  return JSON.stringify(timeline);
}

export function readExamTimeline(storage: TimelineStorage): ExamTimeline {
  return parseExamTimeline(storage.getItem(EXAM_TIMELINE_KEY)) ?? emptyExamTimeline();
}

export function timelineHasAny(timeline: ExamTimeline): boolean {
  return (
    timeline.startedAt !== null ||
    timeline.examMs > 0 ||
    timeline.activeTarget !== null ||
    timeline.log.length > 0 ||
    TIMELINE_TARGETS.some((target) => timeline.targetMs[target.id] > 0)
  );
}

export function writeExamTimeline(storage: TimelineStorage, timeline: ExamTimeline): void {
  if (!timelineHasAny(timeline)) storage.removeItem(EXAM_TIMELINE_KEY);
  else storage.setItem(EXAM_TIMELINE_KEY, serialiseExamTimeline(timeline));
}

export function isExamRunning(timeline: ExamTimeline): boolean {
  return timeline.runningSince !== null;
}

function stretch(timeline: ExamTimeline, now: number): number {
  if (timeline.runningSince === null) return 0;
  return Math.max(0, now - timeline.runningSince);
}

/** Exam clock: banked time plus the current running stretch. */
export function examElapsedMs(timeline: ExamTimeline, now: number): number {
  return timeline.examMs + stretch(timeline, now);
}

/** Time spent on one target. The active target grows while the exam clock runs. */
export function targetElapsedMs(timeline: ExamTimeline, id: TimelineTargetId, now: number): number {
  const live = timeline.activeTarget === id ? stretch(timeline, now) : 0;
  return timeline.targetMs[id] + live;
}

/** Bank the current running stretch into the exam clock and the active target. */
function bank(timeline: ExamTimeline, now: number): ExamTimeline {
  if (timeline.runningSince === null) return timeline;
  const add = stretch(timeline, now);
  const targetMs = { ...timeline.targetMs };
  if (timeline.activeTarget) targetMs[timeline.activeTarget] += add;
  return { ...timeline, examMs: timeline.examMs + add, targetMs, runningSince: null };
}

function nextId(timeline: ExamTimeline, at: number): string {
  let n = timeline.log.length + 1;
  const ids = new Set(timeline.log.map((entry) => entry.id));
  while (ids.has(`e${at.toString(36)}-${n}`)) n += 1;
  return `e${at.toString(36)}-${n}`;
}

export function appendLogEntry(
  timeline: ExamTimeline,
  text: string,
  target: TimelineTargetId | null,
  at: number,
  kind: TimelineEntryKind = "manual",
): ExamTimeline {
  const clean = cleanText(text);
  if (!clean) return timeline;
  const stamp = Math.max(1, Math.floor(at));
  const entry: TimelineEntry = {
    id: nextId(timeline, stamp),
    at: stamp,
    text: clean,
    target: isTimelineTarget(target) ? target : null,
    kind,
  };
  const log = sortLog([...timeline.log, entry]);
  return { ...timeline, log: log.length > LOG_CAP ? log.slice(log.length - LOG_CAP) : log };
}

export function removeLogEntry(timeline: ExamTimeline, id: string): ExamTimeline {
  return { ...timeline, log: timeline.log.filter((entry) => entry.id !== id) };
}

export function startExamClock(timeline: ExamTimeline, now: number): ExamTimeline {
  if (timeline.runningSince !== null) return timeline;
  const first = timeline.startedAt === null;
  const next: ExamTimeline = {
    ...timeline,
    startedAt: timeline.startedAt ?? now,
    runningSince: now,
  };
  return appendLogEntry(
    next,
    first ? "Exam clock started" : "Exam clock resumed",
    null,
    now,
    "clock",
  );
}

export function pauseExamClock(timeline: ExamTimeline, now: number): ExamTimeline {
  if (timeline.runningSince === null) return timeline;
  return appendLogEntry(bank(timeline, now), "Exam clock paused", null, now, "clock");
}

/** Make a target active. Null clears the active target. Time already banked stays. */
export function setActiveTarget(
  timeline: ExamTimeline,
  id: TimelineTargetId | null,
  now: number,
): ExamTimeline {
  const next = isTimelineTarget(id) ? id : null;
  if (next === timeline.activeTarget) return timeline;
  const running = timeline.runningSince !== null;
  const banked = bank(timeline, now);
  const moved: ExamTimeline = { ...banked, activeTarget: next, runningSince: running ? now : null };
  const text = next ? `Switched to ${targetBaseLabel(next)}` : "No active target";
  return appendLogEntry(moved, text, next, now, "target");
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

/** HH:MM:SS. Hours keep counting past 24. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** Local wall-clock stamp, YYYY-MM-DD HH:MM:SS. */
export function formatStamp(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** One log line: "2026-12-30 09:14:02 [Standalone 1] foothold". */
export function formatLogEntry(entry: TimelineEntry, flags?: ExamFlagTracker | null): string {
  const tag = entry.target ? ` [${timelineTargetLabel(entry.target, flags)}]` : "";
  return `${formatStamp(entry.at)}${tag} ${entry.text}`;
}

/** The timeline block for the Report methodology section, without markers. */
export function buildTimelineSection(
  timeline: ExamTimeline,
  now: number,
  flags?: ExamFlagTracker | null,
): string {
  const lines: string[] = ["Exam timeline"];
  const state =
    timeline.startedAt === null ? "not started" : isExamRunning(timeline) ? "running" : "paused";
  lines.push(`Exam clock: ${formatDuration(examElapsedMs(timeline, now))} (${state})`);
  if (timeline.startedAt !== null) lines.push(`Exam started: ${formatStamp(timeline.startedAt)}`);
  lines.push(
    `Active target: ${timeline.activeTarget ? timelineTargetLabel(timeline.activeTarget, flags) : "none"}`,
  );
  lines.push("", "Time per target:");
  for (const target of TIMELINE_TARGETS) {
    lines.push(
      `- ${timelineTargetLabel(target.id, flags)}: ${formatDuration(targetElapsedMs(timeline, target.id, now))}`,
    );
  }
  lines.push("", "Activity log:");
  if (timeline.log.length === 0) lines.push("- No entries yet.");
  for (const entry of timeline.log) lines.push(`- ${formatLogEntry(entry, flags)}`);
  return lines.join("\n");
}

/**
 * Append the timeline to the methodology text. An earlier timeline block
 * (between the markers) is replaced, so feeding twice never duplicates it.
 */
export function feedTimelineIntoMethodology(existing: string, section: string): string {
  const block = `${TIMELINE_SECTION_START}\n${section.trim()}\n${TIMELINE_SECTION_END}`;
  const start = existing.indexOf(TIMELINE_SECTION_START);
  const end =
    start === -1
      ? -1
      : existing.indexOf(TIMELINE_SECTION_END, start + TIMELINE_SECTION_START.length);
  if (start !== -1 && end !== -1) {
    return existing.slice(0, start) + block + existing.slice(end + TIMELINE_SECTION_END.length);
  }
  const before = existing.replace(/\s+$/, "");
  return before ? `${before}\n\n${block}` : block;
}

export function feedTimelineIntoReport(
  report: ExamReport,
  timeline: ExamTimeline,
  now: number,
  flags?: ExamFlagTracker | null,
): ExamReport {
  return {
    ...report,
    methodologies: feedTimelineIntoMethodology(
      report.methodologies,
      buildTimelineSection(timeline, now, flags),
    ),
  };
}

/** Load the saved report, write the timeline into Methodologies, and publish so an open writer reloads. */
export function publishTimelineToReport(
  timeline: ExamTimeline,
  now: number,
  flags?: ExamFlagTracker | null,
): ExamReport {
  const next = feedTimelineIntoReport(loadReport() ?? blankReport(), timeline, now, flags);
  publishReport(next);
  return next;
}

export type FlagCapture = { target: TimelineTargetId; text: string };

/** Flags that went from not captured to captured between two tracker states. */
export function newlyCapturedFlags(before: ExamFlagTracker, after: ExamFlagTracker): FlagCapture[] {
  const out: FlagCapture[] = [];
  for (const index of [0, 1, 2] as const) {
    const prev = before.standalones[index];
    const next = after.standalones[index];
    const target = `standalone-${index + 1}` as TimelineTargetId;
    const label = targetBaseLabel(target);
    if (!prev.local && next.local) out.push({ target, text: `Captured local.txt on ${label}` });
    if (!prev.proof && next.proof) out.push({ target, text: `Captured proof.txt on ${label}` });
  }
  for (const machine of AD_MACHINES) {
    const prev = before.ad.find((row) => row.id === machine.id);
    const next = after.ad.find((row) => row.id === machine.id);
    if (next?.proof && !prev?.proof) {
      const target = `ad-${machine.id}` as TimelineTargetId;
      out.push({ target, text: `Captured proof.txt on ${targetBaseLabel(target)}` });
    }
  }
  return out;
}

// Live store, same shape as the Exam Flag Tracker store.

const EMPTY = emptyExamTimeline();
let current: ExamTimeline = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function browserStorage(): TimelineStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  current = storage ? readExamTimeline(storage) : emptyExamTimeline();
}

function save(next: ExamTimeline) {
  current = next;
  const storage = browserStorage();
  if (storage) writeExamTimeline(storage, current);
  emit();
}

export function subscribeExamTimeline(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getExamTimeline(): ExamTimeline {
  ensure();
  return current;
}

export function getExamTimelineServer(): ExamTimeline {
  return EMPTY;
}

export function updateExamTimeline(change: (timeline: ExamTimeline) => ExamTimeline): ExamTimeline {
  ensure();
  save(parseExamTimeline(change(current)) ?? current);
  return current;
}

export function resetExamTimeline(): ExamTimeline {
  ensure();
  save(emptyExamTimeline());
  return current;
}

/** Re-read the timeline from storage and tell the desk. */
export function reloadExamTimeline(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  current = storage ? readExamTimeline(storage) : emptyExamTimeline();
  emit();
}

/** Called by the Exam Flag Tracker after it saves, so newly ticked flags land in the log. */
export function logCapturedFlags(
  before: ExamFlagTracker,
  after: ExamFlagTracker,
  now = Date.now(),
): void {
  const captures = newlyCapturedFlags(before, after);
  if (captures.length === 0) return;
  updateExamTimeline((timeline) => {
    let next = timeline;
    for (const capture of captures)
      next = appendLogEntry(next, capture.text, capture.target, now, "flag");
    return next;
  });
}
