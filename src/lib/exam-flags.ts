/** Compact OSCP exam flag tracker. Flags only, not a score bar. */

export const EXAM_FLAGS_KEY = "oscp-desk-exam-flags-v1";

export const STANDALONE_COUNT = 3;
export const AD_COUNT = 3;
export const STANDALONE_FLAG_MAX = STANDALONE_COUNT * 2;
export const AD_FLAG_MAX = AD_COUNT;
export const EXAM_FLAG_MAX = STANDALONE_FLAG_MAX + AD_FLAG_MAX;

export const AD_MACHINES = [
  { id: "foothold", label: "Foothold" },
  { id: "ms01", label: "MS01" },
  { id: "dc", label: "DC" },
] as const;

export type AdMachineId = (typeof AD_MACHINES)[number]["id"];

export type StandaloneFlags = {
  note: string;
  local: boolean;
  proof: boolean;
};

export type AdFlags = {
  id: AdMachineId;
  note: string;
  proof: boolean;
};

export type ExamFlagTracker = {
  version: 1;
  standalones: [StandaloneFlags, StandaloneFlags, StandaloneFlags];
  ad: [AdFlags, AdFlags, AdFlags];
};

export type ExamFlagCounts = {
  standalone: number;
  ad: number;
  total: number;
};

export type FlagStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const NOTE_CAP = 64;
const EMPTY_STANDALONE: StandaloneFlags = { note: "", local: false, proof: false };

function emptyAd(): [AdFlags, AdFlags, AdFlags] {
  return [
    { id: "foothold", note: "", proof: false },
    { id: "ms01", note: "", proof: false },
    { id: "dc", note: "", proof: false },
  ];
}

export function emptyExamFlags(): ExamFlagTracker {
  return {
    version: 1,
    standalones: [{ ...EMPTY_STANDALONE }, { ...EMPTY_STANDALONE }, { ...EMPTY_STANDALONE }],
    ad: emptyAd(),
  };
}

function cleanNote(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = "";
  for (const ch of value.trim()) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue;
    out += ch;
    if (out.length >= NOTE_CAP) break;
  }
  return out;
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asStandalone(value: unknown): StandaloneFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...EMPTY_STANDALONE };
  const row = value as Record<string, unknown>;
  return {
    note: cleanNote(row.note),
    local: asBool(row.local),
    proof: asBool(row.proof),
  };
}

function asAd(id: AdMachineId, value: unknown): AdFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { id, note: "", proof: false };
  const row = value as Record<string, unknown>;
  return {
    id,
    note: cleanNote(row.note),
    proof: asBool(row.proof),
  };
}

function adById(rows: unknown, id: AdMachineId): unknown {
  if (!Array.isArray(rows)) return null;
  return rows.find((item) => item && typeof item === "object" && !Array.isArray(item) && (item as { id?: unknown }).id === id) ?? null;
}

function adRow(rows: unknown, id: AdMachineId, index: number): unknown {
  if (!Array.isArray(rows)) return null;
  const named = adById(rows, id);
  if (named) return named;
  const anyNamed = rows.some(
    (item) => item && typeof item === "object" && !Array.isArray(item) && typeof (item as { id?: unknown }).id === "string",
  );
  if (anyNamed) return null;
  return rows[index] ?? null;
}

/** Null means the document is not a usable tracker. Missing rows stay empty. */
export function parseExamFlags(value: unknown): ExamFlagTracker | null {
  if (value == null) return emptyExamFlags();
  if (typeof value === "string") {
    try {
      return parseExamFlags(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.standalones !== undefined && !Array.isArray(row.standalones)) return null;
  if (row.ad !== undefined && !Array.isArray(row.ad)) return null;
  const standalones = Array.isArray(row.standalones) ? row.standalones : [];
  return {
    version: 1,
    standalones: [asStandalone(standalones[0]), asStandalone(standalones[1]), asStandalone(standalones[2])],
    ad: [asAd("foothold", adRow(row.ad, "foothold", 0)), asAd("ms01", adRow(row.ad, "ms01", 1)), asAd("dc", adRow(row.ad, "dc", 2))],
  };
}

export function parseStoredExamFlags(raw: string | null): ExamFlagTracker {
  if (!raw) return emptyExamFlags();
  return parseExamFlags(raw) ?? emptyExamFlags();
}

export function serialiseExamFlags(tracker: ExamFlagTracker): string {
  return JSON.stringify(tracker);
}

export function readExamFlags(storage: FlagStorage): ExamFlagTracker {
  return parseStoredExamFlags(storage.getItem(EXAM_FLAGS_KEY));
}

export function writeExamFlags(storage: FlagStorage, tracker: ExamFlagTracker): void {
  if (!examFlagsHaveAny(tracker)) storage.removeItem(EXAM_FLAGS_KEY);
  else storage.setItem(EXAM_FLAGS_KEY, serialiseExamFlags(tracker));
}

export function examFlagsHaveAny(tracker: ExamFlagTracker): boolean {
  return (
    tracker.standalones.some((row) => row.local || row.proof || row.note.length > 0) ||
    tracker.ad.some((row) => row.proof || row.note.length > 0)
  );
}

export function countExamFlags(tracker: ExamFlagTracker): ExamFlagCounts {
  let standalone = 0;
  for (const row of tracker.standalones) {
    if (row.local) standalone += 1;
    if (row.proof) standalone += 1;
  }
  const ad = tracker.ad.filter((row) => row.proof).length;
  return { standalone, ad, total: standalone + ad };
}

export function examFlagBadge(tracker: ExamFlagTracker): string {
  const counts = countExamFlags(tracker);
  return `${counts.total} / ${EXAM_FLAG_MAX} flags`;
}

export function examFlagDetail(tracker: ExamFlagTracker): string {
  const counts = countExamFlags(tracker);
  return `${counts.standalone} / ${STANDALONE_FLAG_MAX} standalone · ${counts.ad} / ${AD_FLAG_MAX} AD`;
}

export function setStandaloneFlag(
  tracker: ExamFlagTracker,
  index: 0 | 1 | 2,
  field: "local" | "proof",
  value: boolean,
): ExamFlagTracker {
  const standalones = tracker.standalones.map((row, i) => (i === index ? { ...row, [field]: value } : row)) as ExamFlagTracker["standalones"];
  return { ...tracker, standalones };
}

export function setStandaloneNote(tracker: ExamFlagTracker, index: 0 | 1 | 2, note: string): ExamFlagTracker {
  const standalones = tracker.standalones.map((row, i) => (i === index ? { ...row, note: cleanNote(note) } : row)) as ExamFlagTracker["standalones"];
  return { ...tracker, standalones };
}

export function setAdProof(tracker: ExamFlagTracker, id: AdMachineId, proof: boolean): ExamFlagTracker {
  const ad = tracker.ad.map((row) => (row.id === id ? { ...row, proof } : row)) as ExamFlagTracker["ad"];
  return { ...tracker, ad };
}

export function setAdNote(tracker: ExamFlagTracker, id: AdMachineId, note: string): ExamFlagTracker {
  const ad = tracker.ad.map((row) => (row.id === id ? { ...row, note: cleanNote(note) } : row)) as ExamFlagTracker["ad"];
  return { ...tracker, ad };
}

const EMPTY = emptyExamFlags();
let current: ExamFlagTracker = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function browserStorage(): FlagStorage | null {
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
  current = storage ? readExamFlags(storage) : emptyExamFlags();
}

function save(next: ExamFlagTracker) {
  current = next;
  const storage = browserStorage();
  if (storage) writeExamFlags(storage, current);
  emit();
}

export function subscribeExamFlags(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getExamFlags(): ExamFlagTracker {
  ensure();
  return current;
}

export function getExamFlagsServer(): ExamFlagTracker {
  return EMPTY;
}

export function replaceExamFlags(value: unknown): ExamFlagTracker {
  ensure();
  const next = parseExamFlags(value) ?? emptyExamFlags();
  save(next);
  return next;
}

export function updateExamFlags(next: ExamFlagTracker): ExamFlagTracker {
  ensure();
  save(parseExamFlags(next) ?? emptyExamFlags());
  return current;
}

export function resetExamFlags(): ExamFlagTracker {
  ensure();
  save(emptyExamFlags());
  return current;
}

/** Re-read the tracker from storage and tell the desk. */
export function reloadExamFlags(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  current = storage ? readExamFlags(storage) : emptyExamFlags();
  emit();
}
