/**
 * Start a fresh practice box. Clears the current-box working state and
 * leaves custom cards, layout, colors, builder edits, Kali IP, and exam
 * settings in place.
 */

import { getGlobals, setGlobals } from "./desk-globals.ts";
import { AD_HOUR_KEY, METHOD_DONE_KEY, METHOD_UNSURE_KEY } from "./desk-ticks.ts";
import { clearRunsAndLoot } from "./live-jobs.ts";
import { clearLoot } from "./loot.ts";
import { clearNotes } from "./notes.ts";
import { COVERAGE_DISMISS_KEY } from "./coverage-dismiss.ts";

export const NEW_BOX_EVENT = "oscp-desk-new-box";

export type NewBoxResult = { ok: true } | { ok: false; error: string };

export type NewBoxClearRuns = () => Promise<string | null>;

function browserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function clearTickKeys(storage: Storage) {
  storage.removeItem(METHOD_DONE_KEY);
  storage.removeItem(METHOD_UNSURE_KEY);
  storage.removeItem(AD_HOUR_KEY);
  storage.removeItem(COVERAGE_DISMISS_KEY);
}

function notifyLiveDesk() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NEW_BOX_EVENT));
}

/** Wipe per-box browser stores. Kali IP, interface, exam lock, and customisations stay. */
export function clearNewBoxStores(): void {
  const globals = getGlobals();
  setGlobals({ localIp: globals.localIp, iface: globals.iface, target: "" });
  clearLoot();
  clearNotes();
  const storage = browserStorage();
  if (storage) clearTickKeys(storage);
  notifyLiveDesk();
}

export function newBoxConfirmNote(): string {
  return "This clears Target IP, loot, notes, saved runs, methodology ticks, unsure marks, the AD hour checklist, and coverage dismissals. Custom cards, card edits, card order, hidden cards, card colors, layout, builder and tunnel edits, Kali IP, interface, ports, theme, Matrix color, NET I/O, exam lock, the exam flag tracker, and the report stay.";
}

export function newBoxDoneNote(): string {
  return "New box is ready. Target IP, loot, notes, saved runs, methodology ticks, and coverage dismissals were cleared. Custom cards, layout, colors, Kali IP, and settings stayed.";
}

/**
 * Clear the current box. Refuses while a run is still going, matching Clear run log.
 * `clearRuns` is injectable so tests can skip the jobs API.
 */
export async function resetNewBox(clearRuns: NewBoxClearRuns = clearRunsAndLoot): Promise<NewBoxResult> {
  const runError = await clearRuns();
  if (runError) return { ok: false, error: runError };
  clearNewBoxStores();
  return { ok: true };
}
