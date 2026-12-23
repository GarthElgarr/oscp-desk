/** Searchsploit notes, desk globals, rain colour, exam lock, terminal size, and NET I/O style. */

import { DESK_GLOBALS_KEY, type DeskGlobals } from "./desk-globals.ts";
import { EXAM_LOCK_KEY, type ExamLock } from "./exam-lock.ts";
import { MATRIX_COLOR_KEY } from "./matrix-color.ts";
import {
  NET_TRAFFIC_STYLE_DEFAULT,
  NET_TRAFFIC_STYLE_KEY,
  parseNetTrafficStyle,
  type NetTrafficStyle,
} from "./net-traffic.ts";

export const SEARCH_INTEREST_KEY = "oscp-search-interest-v1";
export const SEARCH_NOTES_KEY = "oscp-search-notes-v1";
export const TERM_BOX_KEY = "oscp-term-box-v1";

export type SearchInterest = { id: string; note: string };

export type TermBoxSize = { w: number; h: number };

export type DeskPreferences = {
  searchInterest: SearchInterest[];
  searchNotes: string;
  matrixColor: string;
  deskGlobals: DeskGlobals;
  examLock: ExamLock;
  termBox: TermBoxSize | null;
  netTrafficStyle: NetTrafficStyle;
};

export type PrefStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const MAX_INTEREST = 40;
const MAX_NOTE = 240;
const MAX_SEARCH_NOTES = 20_000;

function hexOk(value: string): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(value.trim());
  return match ? `#${match[1].toLowerCase()}` : "";
}

function cleanGlobal(value: string): string {
  return value.replace(/[^\w./:-]/g, "").slice(0, 64);
}

function cleanHost(value: string): string {
  return value.trim().replace(/[^\w.:-]/g, "").slice(0, 64);
}

export function emptyPreferences(): DeskPreferences {
  return {
    searchInterest: [],
    searchNotes: "",
    matrixColor: "",
    deskGlobals: { localIp: "", iface: "", target: "" },
    examLock: { on: true, host: "", startedAt: 0 },
    termBox: null,
    netTrafficStyle: NET_TRAFFIC_STYLE_DEFAULT,
  };
}

export function parseSearchInterest(value: unknown): SearchInterest[] {
  if (!Array.isArray(value)) return [];
  const rows: SearchInterest[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as { id?: unknown; note?: unknown };
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!/^\d{1,7}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const note = typeof row.note === "string" ? row.note.slice(0, MAX_NOTE) : "";
    rows.push({ id, note });
    if (rows.length >= MAX_INTEREST) break;
  }
  return rows;
}

export function parseDeskGlobals(value: unknown): DeskGlobals | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Partial<DeskGlobals>;
  return {
    localIp: cleanGlobal(typeof row.localIp === "string" ? row.localIp : ""),
    iface: cleanGlobal(typeof row.iface === "string" ? row.iface : ""),
    target: cleanGlobal(typeof row.target === "string" ? row.target : ""),
  };
}

export function parseExamLock(value: unknown): ExamLock | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Partial<ExamLock>;
  return {
    on: row.on !== false,
    host: cleanHost(typeof row.host === "string" ? row.host : ""),
    startedAt: typeof row.startedAt === "number" && row.startedAt > 0 ? row.startedAt : 0,
  };
}

export function parseTermBox(value: unknown): TermBoxSize | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Partial<TermBoxSize>;
  if (typeof row.h !== "number" || row.h < 160) return null;
  return { w: typeof row.w === "number" && row.w >= 280 ? row.w : 0, h: row.h };
}

export function parsePreferences(value: unknown): DeskPreferences | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const prefs = emptyPreferences();
  if (row.searchInterest !== undefined) prefs.searchInterest = parseSearchInterest(row.searchInterest);
  if (typeof row.searchNotes === "string") prefs.searchNotes = row.searchNotes.slice(0, MAX_SEARCH_NOTES);
  if (typeof row.matrixColor === "string") prefs.matrixColor = hexOk(row.matrixColor);
  const globals = parseDeskGlobals(row.deskGlobals);
  if (globals) prefs.deskGlobals = globals;
  const exam = parseExamLock(row.examLock);
  if (exam) prefs.examLock = exam;
  if (row.termBox !== undefined) prefs.termBox = parseTermBox(row.termBox);
  if (row.netTrafficStyle !== undefined) prefs.netTrafficStyle = parseNetTrafficStyle(row.netTrafficStyle);
  return prefs;
}

function readJson(storage: PrefStorage, key: string): unknown {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function readPreferences(storage: PrefStorage): DeskPreferences {
  const interestRaw = readJson(storage, SEARCH_INTEREST_KEY);
  const globals = parseDeskGlobals(readJson(storage, DESK_GLOBALS_KEY)) ?? emptyPreferences().deskGlobals;
  const exam = parseExamLock(readJson(storage, EXAM_LOCK_KEY)) ?? emptyPreferences().examLock;
  return {
    searchInterest: parseSearchInterest(interestRaw),
    searchNotes: (storage.getItem(SEARCH_NOTES_KEY) ?? "").slice(0, MAX_SEARCH_NOTES),
    matrixColor: hexOk(storage.getItem(MATRIX_COLOR_KEY) ?? ""),
    deskGlobals: globals,
    examLock: exam,
    termBox: parseTermBox(readJson(storage, TERM_BOX_KEY)),
    netTrafficStyle: parseNetTrafficStyle(storage.getItem(NET_TRAFFIC_STYLE_KEY)),
  };
}

export function writePreferences(storage: PrefStorage, prefs: DeskPreferences, present: PreferenceFields): void {
  if (present.searchInterest) {
    if (prefs.searchInterest.length === 0) storage.removeItem(SEARCH_INTEREST_KEY);
    else storage.setItem(SEARCH_INTEREST_KEY, JSON.stringify(prefs.searchInterest));
  }
  if (present.searchNotes) {
    if (prefs.searchNotes) storage.setItem(SEARCH_NOTES_KEY, prefs.searchNotes);
    else storage.removeItem(SEARCH_NOTES_KEY);
  }
  if (present.matrixColor) {
    if (prefs.matrixColor) storage.setItem(MATRIX_COLOR_KEY, prefs.matrixColor);
    else storage.removeItem(MATRIX_COLOR_KEY);
  }
  if (present.deskGlobals) storage.setItem(DESK_GLOBALS_KEY, JSON.stringify(prefs.deskGlobals));
  if (present.examLock) storage.setItem(EXAM_LOCK_KEY, JSON.stringify(prefs.examLock));
  if (present.termBox) {
    if (prefs.termBox) storage.setItem(TERM_BOX_KEY, JSON.stringify(prefs.termBox));
    else storage.removeItem(TERM_BOX_KEY);
  }
  if (present.netTrafficStyle) {
    if (prefs.netTrafficStyle === NET_TRAFFIC_STYLE_DEFAULT) storage.removeItem(NET_TRAFFIC_STYLE_KEY);
    else storage.setItem(NET_TRAFFIC_STYLE_KEY, prefs.netTrafficStyle);
  }
}

export type PreferenceFields = {
  searchInterest: boolean;
  searchNotes: boolean;
  matrixColor: boolean;
  deskGlobals: boolean;
  examLock: boolean;
  termBox: boolean;
  netTrafficStyle: boolean;
};

export function preferenceFields(value: unknown): PreferenceFields {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    searchInterest: Array.isArray(row.searchInterest),
    searchNotes: typeof row.searchNotes === "string",
    matrixColor: typeof row.matrixColor === "string",
    deskGlobals: parseDeskGlobals(row.deskGlobals) !== null,
    examLock: parseExamLock(row.examLock) !== null,
    termBox: row.termBox === null || parseTermBox(row.termBox) !== null,
    netTrafficStyle: typeof row.netTrafficStyle === "string",
  };
}

export function preferencesHaveAny(prefs: DeskPreferences): boolean {
  return (
    prefs.searchInterest.length > 0 ||
    prefs.searchNotes.length > 0 ||
    prefs.matrixColor.length > 0 ||
    prefs.deskGlobals.localIp.length > 0 ||
    prefs.deskGlobals.iface.length > 0 ||
    prefs.deskGlobals.target.length > 0 ||
    prefs.examLock.on === false ||
    prefs.examLock.host.length > 0 ||
    prefs.examLock.startedAt > 0 ||
    prefs.termBox !== null ||
    prefs.netTrafficStyle !== NET_TRAFFIC_STYLE_DEFAULT
  );
}
