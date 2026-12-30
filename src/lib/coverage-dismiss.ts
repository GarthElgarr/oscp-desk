/**
 * Dismissed coverage nudges, kept per workspace (the Target IP, or "default").
 * Once dismissed, a nudge stays dismissed for that workspace across reloads.
 */

export const COVERAGE_DISMISS_KEY = "oscp-desk-coverage-dismissed-v1";

export type CoverageDismissals = {
  version: 1;
  /** Workspace key to dismissed rule ids. */
  dismissed: Record<string, string[]>;
};

export type CoverageStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const MAX_WORKSPACES = 200;
const MAX_IDS = 200;
const MAX_LEN = 80;

export function emptyCoverageDismissals(): CoverageDismissals {
  return { version: 1, dismissed: {} };
}

function cleanToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim().toLowerCase();
  if (!token || token.length > MAX_LEN) return null;
  return token;
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    const id = cleanToken(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= MAX_IDS) break;
  }
  return ids;
}

/**
 * Null means the value is not a usable dismissal document.
 * Accepts the stored object, its JSON string, or a bare list (treated as the default workspace).
 */
export function parseCoverageDismissals(value: unknown): CoverageDismissals | null {
  if (value == null) return emptyCoverageDismissals();
  if (typeof value === "string") {
    if (!value.trim()) return emptyCoverageDismissals();
    try {
      return parseCoverageDismissals(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) {
    const ids = cleanIds(value);
    return ids.length ? { version: 1, dismissed: { default: ids } } : emptyCoverageDismissals();
  }
  if (typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const source = row.dismissed === undefined ? {} : row.dismissed;
  if (!source || typeof source !== "object" || Array.isArray(source)) return null;
  const dismissed: Record<string, string[]> = {};
  let count = 0;
  for (const [key, ids] of Object.entries(source as Record<string, unknown>)) {
    const workspace = cleanToken(key);
    if (!workspace) continue;
    const clean = cleanIds(ids);
    if (clean.length === 0) continue;
    dismissed[workspace] = clean;
    count += 1;
    if (count >= MAX_WORKSPACES) break;
  }
  return { version: 1, dismissed };
}

export function readCoverageDismissals(storage: CoverageStorage): CoverageDismissals {
  return (
    parseCoverageDismissals(storage.getItem(COVERAGE_DISMISS_KEY)) ?? emptyCoverageDismissals()
  );
}

export function coverageDismissalsHaveAny(doc: CoverageDismissals): boolean {
  return Object.values(doc.dismissed).some((ids) => ids.length > 0);
}

export function writeCoverageDismissals(storage: CoverageStorage, doc: CoverageDismissals): void {
  if (!coverageDismissalsHaveAny(doc)) storage.removeItem(COVERAGE_DISMISS_KEY);
  else storage.setItem(COVERAGE_DISMISS_KEY, JSON.stringify(doc));
}

export function dismissedFor(doc: CoverageDismissals, workspace: string): string[] {
  return doc.dismissed[workspace] ?? [];
}

export function dismissCoverage(
  doc: CoverageDismissals,
  workspace: string,
  ruleId: string,
): CoverageDismissals {
  const key = cleanToken(workspace) ?? "default";
  const id = cleanToken(ruleId);
  if (!id) return doc;
  const current = dismissedFor(doc, key);
  if (current.includes(id)) return doc;
  return { version: 1, dismissed: { ...doc.dismissed, [key]: [...current, id] } };
}

export function restoreCoverage(doc: CoverageDismissals, workspace: string): CoverageDismissals {
  const key = cleanToken(workspace) ?? "default";
  if (!(key in doc.dismissed)) return doc;
  const next = { ...doc.dismissed };
  delete next[key];
  return { version: 1, dismissed: next };
}

// Live browser store -------------------------------------------------------

let current: CoverageDismissals = emptyCoverageDismissals();
let loaded = false;
const listeners = new Set<() => void>();
const SERVER: CoverageDismissals = emptyCoverageDismissals();

function browserStorage(): CoverageStorage | null {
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
  current = storage ? readCoverageDismissals(storage) : emptyCoverageDismissals();
}

function save(next: CoverageDismissals) {
  current = next;
  const storage = browserStorage();
  if (storage) writeCoverageDismissals(storage, current);
  for (const listener of listeners) listener();
}

export function subscribeCoverageDismissals(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCoverageDismissals(): CoverageDismissals {
  ensure();
  return current;
}

export function getCoverageDismissalsServer(): CoverageDismissals {
  return SERVER;
}

export function dismissCoverageNudge(workspace: string, ruleId: string): void {
  ensure();
  save(dismissCoverage(current, workspace, ruleId));
}

export function restoreCoverageWorkspace(workspace: string): void {
  ensure();
  save(restoreCoverage(current, workspace));
}

/** Re-read from storage after a backup restore or New box. */
export function reloadCoverageDismissals(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  current = storage ? readCoverageDismissals(storage) : emptyCoverageDismissals();
  for (const listener of listeners) listener();
}

/** New box: forget every dismissal, matching the cleared ticks. */
export function clearCoverageDismissals(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  save(emptyCoverageDismissals());
}
