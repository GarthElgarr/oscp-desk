/**
 * Per-target workspaces. Each workspace keeps its own Target IP, notes, loot,
 * exam flag tracker, exam time tracker, methodology ticks, unsure marks, the
 * AD hour checklist, coverage nudge dismissals, searchsploit notes, and saved runs. Everything else on the
 * desk (custom cards, edits, layout, colors, Kali IP, interface, exam lock,
 * the report) is shared.
 *
 * The live localStorage keys always hold the active workspace, so every
 * existing reader keeps working unchanged. Inactive workspaces are parked in
 * one document under WORKSPACES_KEY.
 */

import type { StorageLike } from "./card-edits.ts";
import { DESK_GLOBALS_KEY } from "./desk-globals.ts";
import { AD_HOUR_KEY, METHOD_DONE_KEY, METHOD_UNSURE_KEY } from "./desk-ticks.ts";
import { EXAM_FLAGS_KEY } from "./exam-flags.ts";
import { EXAM_TIMELINE_KEY } from "./exam-timeline.ts";
import { LOOT_STORE_KEY } from "./loot.ts";
import { NOTES_STORE_KEY } from "./notes.ts";
import { SEARCH_INTEREST_KEY, SEARCH_NOTES_KEY } from "./desk-prefs.ts";
import { COVERAGE_DISMISS_KEY } from "./coverage-dismiss.ts";

export const WORKSPACES_KEY = "oscp-desk-workspaces-v1";
export const WORKSPACE_EVENT = "oscp-desk-workspace-changed";
export const WORKSPACE_HEADER = "x-desk-workspace";
export const DEFAULT_WORKSPACE_ID = "default";
export const DEFAULT_WORKSPACE_NAME = "Box 1";
export const MAX_WORKSPACES = 24;
export const MAX_WORKSPACE_NAME = 40;

/** Plain keys copied whole between workspaces. */
export const WORKSPACE_KEYS = [
  NOTES_STORE_KEY,
  LOOT_STORE_KEY,
  EXAM_FLAGS_KEY,
  EXAM_TIMELINE_KEY,
  METHOD_DONE_KEY,
  METHOD_UNSURE_KEY,
  AD_HOUR_KEY,
  SEARCH_NOTES_KEY,
  SEARCH_INTEREST_KEY,
  COVERAGE_DISMISS_KEY,
] as const;

/** Snapshot field for the Target IP, which lives inside the shared desk globals. */
export const TARGET_FIELD = "target";

export type WorkspaceData = Record<string, string>;

export type Workspace = {
  id: string;
  name: string;
  data: WorkspaceData;
};

export type WorkspaceDoc = {
  version: 1;
  activeId: string;
  workspaces: Workspace[];
};

export type WorkspaceSummary = { id: string; name: string; active: boolean };

export type WorkspaceResult = { ok: true; doc: WorkspaceDoc } | { ok: false; error: string };

const ID_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const MAX_VALUE_CHARS = 4_000_000;

export function isWorkspaceId(value: unknown): value is string {
  return typeof value === "string" && ID_RE.test(value);
}

export function cleanWorkspaceName(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = "";
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue;
    out += ch;
  }
  return out.replace(/\s+/g, " ").trim().slice(0, MAX_WORKSPACE_NAME);
}

function cleanTarget(value: unknown): string {
  return typeof value === "string" ? value.replace(/[^\w./:-]/g, "").slice(0, 64) : "";
}

function readGlobalsRow(storage: StorageLike): Record<string, unknown> {
  try {
    const parsed = JSON.parse(storage.getItem(DESK_GLOBALS_KEY) ?? "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    /* unreadable globals read as empty */
  }
  return {};
}

/** Copy the live per-target keys into a snapshot. */
export function captureWorkspace(storage: StorageLike): WorkspaceData {
  const data: WorkspaceData = {};
  for (const key of WORKSPACE_KEYS) {
    const raw = storage.getItem(key);
    if (raw !== null && raw.length <= MAX_VALUE_CHARS) data[key] = raw;
  }
  const target = cleanTarget(readGlobalsRow(storage).target);
  if (target) data[TARGET_FIELD] = target;
  return data;
}

function cleanData(value: unknown): WorkspaceData {
  const data: WorkspaceData = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return data;
  const row = value as Record<string, unknown>;
  for (const key of WORKSPACE_KEYS) {
    const raw = row[key];
    if (typeof raw === "string" && raw.length <= MAX_VALUE_CHARS) data[key] = raw;
  }
  const target = cleanTarget(row[TARGET_FIELD]);
  if (target) data[TARGET_FIELD] = target;
  return data;
}

/** Write a snapshot into the live keys. Kali IP and interface in the globals stay. */
export function applyWorkspace(storage: StorageLike, data: WorkspaceData): void {
  const clean = cleanData(data);
  for (const key of WORKSPACE_KEYS) {
    if (clean[key] !== undefined) storage.setItem(key, clean[key]!);
    else storage.removeItem(key);
  }
  const globals = readGlobalsRow(storage);
  const next = {
    ...globals,
    localIp: typeof globals.localIp === "string" ? globals.localIp : "",
    iface: typeof globals.iface === "string" ? globals.iface : "",
    target: clean[TARGET_FIELD] ?? "",
  };
  storage.setItem(DESK_GLOBALS_KEY, JSON.stringify(next));
}

function defaultDoc(): WorkspaceDoc {
  return {
    version: 1,
    activeId: DEFAULT_WORKSPACE_ID,
    workspaces: [{ id: DEFAULT_WORKSPACE_ID, name: DEFAULT_WORKSPACE_NAME, data: {} }],
  };
}

/** Parse a stored or backed-up document. Null when it is not usable. */
export function parseWorkspaceDoc(value: unknown): WorkspaceDoc | null {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const row = parsed as { workspaces?: unknown; activeId?: unknown };
  if (!Array.isArray(row.workspaces)) return null;
  const seen = new Set<string>();
  const workspaces: Workspace[] = [];
  for (const item of row.workspaces) {
    if (!item || typeof item !== "object") continue;
    const entry = item as { id?: unknown; name?: unknown; data?: unknown };
    if (!isWorkspaceId(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const name = cleanWorkspaceName(entry.name) || `Workspace ${workspaces.length + 1}`;
    workspaces.push({ id: entry.id, name, data: cleanData(entry.data) });
    if (workspaces.length >= MAX_WORKSPACES) break;
  }
  if (workspaces.length === 0) return null;
  const activeId = isWorkspaceId(row.activeId) && seen.has(row.activeId) ? row.activeId : workspaces[0]!.id;
  return { version: 1, activeId, workspaces };
}

/**
 * Read the document. A desk that never made a workspace reads as one default
 * workspace, which is the current single-workspace state.
 */
export function readWorkspaceDoc(storage: StorageLike): WorkspaceDoc {
  const raw = storage.getItem(WORKSPACES_KEY);
  if (!raw) return defaultDoc();
  return parseWorkspaceDoc(raw) ?? defaultDoc();
}

function writeDoc(storage: StorageLike, doc: WorkspaceDoc): void {
  storage.setItem(WORKSPACES_KEY, JSON.stringify(doc));
}

/** Document with the active workspace's parked copy refreshed from the live keys. */
export function snapshotWorkspaces(storage: StorageLike): WorkspaceDoc {
  const doc = readWorkspaceDoc(storage);
  const live = captureWorkspace(storage);
  return {
    ...doc,
    workspaces: doc.workspaces.map((ws) => (ws.id === doc.activeId ? { ...ws, data: live } : ws)),
  };
}

export function listWorkspaces(storage: StorageLike): WorkspaceSummary[] {
  const doc = readWorkspaceDoc(storage);
  return doc.workspaces.map((ws) => ({ id: ws.id, name: ws.name, active: ws.id === doc.activeId }));
}

export function activeWorkspaceId(storage: StorageLike): string {
  return readWorkspaceDoc(storage).activeId;
}

function parkActive(doc: WorkspaceDoc, storage: StorageLike): Workspace[] {
  const live = captureWorkspace(storage);
  return doc.workspaces.map((ws) => (ws.id === doc.activeId ? { ...ws, data: live } : ws));
}

function nextId(doc: WorkspaceDoc, random: () => string): string {
  for (let i = 0; i < 50; i += 1) {
    const id = `ws-${random().replace(/[^a-z0-9]/g, "").slice(0, 10) || String(i)}`;
    if (isWorkspaceId(id) && !doc.workspaces.some((ws) => ws.id === id)) return id;
  }
  return `ws-${Date.now().toString(36)}`;
}

function defaultRandom(): string {
  return Math.random().toString(36).slice(2, 12);
}

function uniqueName(doc: WorkspaceDoc, base: string): string {
  const names = new Set(doc.workspaces.map((ws) => ws.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base} ${n}`.slice(0, MAX_WORKSPACE_NAME);
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
  return base;
}

/** Save the current workspace and open a fresh empty one. */
export function createWorkspace(storage: StorageLike, name?: string, random: () => string = defaultRandom): WorkspaceResult {
  const doc = readWorkspaceDoc(storage);
  if (doc.workspaces.length >= MAX_WORKSPACES) return { ok: false, error: `You can keep up to ${MAX_WORKSPACES} workspaces.` };
  const wanted = cleanWorkspaceName(name) || uniqueName(doc, `Box ${doc.workspaces.length + 1}`);
  const id = nextId(doc, random);
  const parked = parkActive(doc, storage);
  const next: WorkspaceDoc = {
    version: 1,
    activeId: id,
    workspaces: [...parked, { id, name: wanted, data: {} }],
  };
  applyWorkspace(storage, {});
  writeDoc(storage, next);
  return { ok: true, doc: next };
}

export function switchWorkspace(storage: StorageLike, id: string): WorkspaceResult {
  const doc = readWorkspaceDoc(storage);
  const target = doc.workspaces.find((ws) => ws.id === id);
  if (!target) return { ok: false, error: "That workspace does not exist." };
  if (id === doc.activeId) return { ok: true, doc };
  const parked = parkActive(doc, storage);
  applyWorkspace(storage, target.data);
  const next: WorkspaceDoc = { version: 1, activeId: id, workspaces: parked };
  writeDoc(storage, next);
  return { ok: true, doc: next };
}

export function renameWorkspace(storage: StorageLike, id: string, name: string): WorkspaceResult {
  const doc = readWorkspaceDoc(storage);
  if (!doc.workspaces.some((ws) => ws.id === id)) return { ok: false, error: "That workspace does not exist." };
  const clean = cleanWorkspaceName(name);
  if (!clean) return { ok: false, error: "Type a name for the workspace." };
  const next: WorkspaceDoc = {
    ...doc,
    workspaces: doc.workspaces.map((ws) => (ws.id === id ? { ...ws, name: clean } : ws)),
  };
  writeDoc(storage, next);
  return { ok: true, doc: next };
}

/** Delete a workspace. The last remaining workspace is never deleted. */
export function deleteWorkspace(storage: StorageLike, id: string): WorkspaceResult {
  const doc = readWorkspaceDoc(storage);
  const index = doc.workspaces.findIndex((ws) => ws.id === id);
  if (index < 0) return { ok: false, error: "That workspace does not exist." };
  if (doc.workspaces.length <= 1) return { ok: false, error: "The last workspace cannot be deleted." };
  const parked = parkActive(doc, storage);
  const remaining = parked.filter((ws) => ws.id !== id);
  let activeId = doc.activeId;
  if (id === doc.activeId) {
    const fallback = remaining[Math.max(0, index - 1)] ?? remaining[0]!;
    activeId = fallback.id;
    applyWorkspace(storage, fallback.data);
  }
  const next: WorkspaceDoc = { version: 1, activeId, workspaces: remaining };
  writeDoc(storage, next);
  return { ok: true, doc: next };
}

/**
 * Restore workspaces from a desk backup.
 * - A backup with a workspaces section restores every workspace, then loads the
 *   active one from the live keys the backup's own sections just restored.
 * - An older backup without workspaces becomes the single default workspace.
 * Returns the workspace ids that no longer exist, so their saved runs can go.
 */
export function restoreWorkspacesFromBackup(storage: StorageLike, section: unknown): { restored: boolean; removed: string[] } {
  const before = readWorkspaceDoc(storage);
  if (section === undefined) {
    const fresh = defaultDoc();
    writeDoc(storage, fresh);
    const kept = new Set([DEFAULT_WORKSPACE_ID]);
    return { restored: true, removed: before.workspaces.map((ws) => ws.id).filter((id) => !kept.has(id)) };
  }
  const parsed = parseWorkspaceDoc(section);
  if (!parsed) return { restored: false, removed: [] };
  const live = captureWorkspace(storage);
  const next: WorkspaceDoc = {
    ...parsed,
    workspaces: parsed.workspaces.map((ws) => (ws.id === parsed.activeId ? { ...ws, data: live } : ws)),
  };
  writeDoc(storage, next);
  const kept = new Set(next.workspaces.map((ws) => ws.id));
  return { restored: true, removed: before.workspaces.map((ws) => ws.id).filter((id) => !kept.has(id)) };
}

/** True when the backup should carry the workspaces section. */
export function workspacesHaveAny(doc: WorkspaceDoc): boolean {
  return doc.workspaces.length > 1;
}
