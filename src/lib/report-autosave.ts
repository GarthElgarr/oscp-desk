import { backupContentKey, backupUnchanged } from "./report-backup.ts";
import type { ExamReport } from "./report-model.ts";
import type { StoredShot } from "./report-shots.ts";

/** Disk copies kept in the chosen folder. Slot 10 is followed by slot 1. */
export const DISK_AUTOSAVE_SLOT_COUNT = 10;
/** Auto-save cadence while a save folder is set and the report desk is open. */
export const DISK_AUTOSAVE_INTERVAL_MS = 120_000;
export const DISK_AUTOSAVE_FOLDER_PLACEHOLDER = "~/exam/report-backups";
export const DISK_AUTOSAVE_REPO_WARNING =
  "That folder is inside this desk's repo. Pick a folder outside the repo so report backups are not committed.";

export type DiskAutosaveSlot = {
  slot: number;
  filename: string;
  savedAt: string;
  sizeBytes: number;
  latest: boolean;
};

export type DiskAutosaveStatus = {
  folder: string;
  nextSlot: number;
  slots: DiskAutosaveSlot[];
  insideRepo: boolean;
  warning: string;
};

export function slotFilename(slot: number): string {
  if (!Number.isInteger(slot) || slot < 1 || slot > DISK_AUTOSAVE_SLOT_COUNT) {
    throw new Error("That backup slot is not 1 to 10.");
  }
  return `report-autosave-${String(slot).padStart(2, "0")}.json`;
}

export function parseSlot(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;
  if (!Number.isInteger(n) || n < 1 || n > DISK_AUTOSAVE_SLOT_COUNT) return null;
  return n;
}

/** Slot that follows `slot`. After 10 the ring returns to 1. */
export function nextRingSlot(slot: number): number {
  const current = parseSlot(slot);
  if (current === null) return 1;
  return current === DISK_AUTOSAVE_SLOT_COUNT ? 1 : current + 1;
}

/** Slot written immediately before `nextSlot`. */
export function previousRingSlot(nextSlot: number): number {
  const current = parseSlot(nextSlot) ?? 1;
  return current === 1 ? DISK_AUTOSAVE_SLOT_COUNT : current - 1;
}

export function occupiedSlots(slots: readonly { slot: number }[]): number[] {
  return slots.map((item) => item.slot).filter((slot) => parseSlot(slot) !== null);
}

/** Newest occupied slot, preferring the one written just before nextSlot. */
export function latestOccupiedSlot(
  nextSlot: number,
  slots: readonly { slot: number; savedAt: string }[],
): number | null {
  if (slots.length === 0) return null;
  const previous = previousRingSlot(nextSlot);
  if (slots.some((item) => item.slot === previous)) return previous;
  let best = slots[0];
  for (const item of slots) {
    if (item.savedAt > best.savedAt) best = item;
  }
  return best.slot;
}

/** True when the report and screenshots match the last disk copy. Idle ticks must skip. */
export function diskAutosaveUnchanged(
  previousKey: string | null,
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): boolean {
  return backupUnchanged(previousKey, report, shots);
}

export function diskAutosaveContentKey(
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): string {
  return backupContentKey(report, shots);
}

export function formatSlotSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) return "";
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function diskAutosaveStatusText(input: {
  folder: string;
  lastSlot: number | null;
  lastSavedAt: string | null;
  nextSlot: number;
  nextAt: number | null;
  formatWhen: (when: string | number) => string;
}): string {
  if (!input.folder) return "No disk folder yet. Type an absolute path, or one starting with ~/, such as ~/exam/report-backups.";
  const last =
    input.lastSlot && input.lastSavedAt
      ? `Last saved slot #${String(input.lastSlot).padStart(2, "0")}, ${input.formatWhen(input.lastSavedAt)}.`
      : "No disk copy yet.";
  const next = `Next slot #${String(input.nextSlot).padStart(2, "0")}.`;
  const cadence = "Saves every 2 minutes when the report has changed.";
  if (input.nextAt === null || Number.isNaN(input.nextAt)) return `${last} ${next} ${cadence}`;
  const when = input.formatWhen(input.nextAt);
  return when ? `${last} ${next} ${cadence} Next check ${when}.` : `${last} ${next} ${cadence}`;
}
