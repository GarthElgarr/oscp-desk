/** Browser side of per-target workspaces: live store reloads and the switcher state. */

import { reloadCoverageDismissals } from "./coverage-dismiss.ts";
import { reloadGlobals } from "./desk-globals.ts";
import { reloadExamFlags } from "./exam-flags.ts";
import { reloadExamTimeline } from "./exam-timeline.ts";
import { reloadLoot } from "./loot.ts";
import { reloadNotes } from "./notes.ts";
import {
  DEFAULT_WORKSPACE_ID,
  WORKSPACE_EVENT,
  WORKSPACES_KEY,
  activeWorkspaceId,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  readWorkspaceDoc,
  renameWorkspace,
  switchWorkspace,
  type WorkspaceResult,
  type WorkspaceSummary,
} from "./workspaces.ts";
import { dropWorkspaceRuns } from "./workspace-runs.ts";

export { WORKSPACE_EVENT };

const EMPTY: WorkspaceSummary[] = [{ id: DEFAULT_WORKSPACE_ID, name: "Box 1", active: true }];
let cache: WorkspaceSummary[] = EMPTY;
let cacheRaw: string | null | undefined;
let activeCache = DEFAULT_WORKSPACE_ID;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function subscribeWorkspaces(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === WORKSPACES_KEY) listener();
  };
  window.addEventListener(WORKSPACE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WORKSPACE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getWorkspaceList(): WorkspaceSummary[] {
  const store = storage();
  if (!store) return EMPTY;
  const raw = store.getItem(WORKSPACES_KEY);
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cache = listWorkspaces(store);
  }
  return cache;
}

export function getWorkspaceListServer(): WorkspaceSummary[] {
  return EMPTY;
}

/** Active workspace id, read straight from storage so API calls are never stale. */
export function currentWorkspaceId(): string {
  const store = storage();
  if (!store) return activeCache;
  activeCache = activeWorkspaceId(store);
  return activeCache;
}

export function currentWorkspaceIdServer(): string {
  return DEFAULT_WORKSPACE_ID;
}

/** More than one workspace exists, so clears should stay inside the active one. */
export function hasMultipleWorkspaces(): boolean {
  const store = storage();
  return store ? readWorkspaceDoc(store).workspaces.length > 1 : false;
}

function reloadLiveStores() {
  reloadNotes();
  reloadLoot();
  reloadGlobals();
  reloadExamFlags();
  reloadExamTimeline();
  reloadCoverageDismissals();
}

function announce() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WORKSPACE_EVENT));
}

function finish(result: WorkspaceResult): WorkspaceResult {
  if (result.ok) {
    reloadLiveStores();
    announce();
  }
  return result;
}

export function switchWorkspaceLive(id: string): WorkspaceResult {
  const store = storage();
  if (!store) return { ok: false, error: "This browser could not switch workspace." };
  return finish(switchWorkspace(store, id));
}

export function createWorkspaceLive(name?: string): WorkspaceResult {
  const store = storage();
  if (!store) return { ok: false, error: "This browser could not add a workspace." };
  return finish(createWorkspace(store, name));
}

export function renameWorkspaceLive(id: string, name: string): WorkspaceResult {
  const store = storage();
  if (!store) return { ok: false, error: "This browser could not rename the workspace." };
  return finish(renameWorkspace(store, id, name));
}

export async function deleteWorkspaceLive(id: string): Promise<WorkspaceResult> {
  const store = storage();
  if (!store) return { ok: false, error: "This browser could not delete the workspace." };
  const result = deleteWorkspace(store, id);
  if (!result.ok) return result;
  finish(result);
  await dropWorkspaceRuns([id]);
  announce();
  return result;
}
