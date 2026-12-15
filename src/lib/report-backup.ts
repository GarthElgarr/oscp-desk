import { hostShotList, parseReport, reportFileBase, type ExamReport } from "./report-model.ts";
import { shotTimestamp } from "./report-shot-file.ts";
import type { StoredShot } from "./report-shots.ts";

export const BACKUP_KIND = "oscp-desk-report-backup";
export const BACKUP_FORMAT = 1;
/** Auto-save cadence while the report desk is open. */
export const BACKUP_INTERVAL_MS = 5 * 60 * 1000;
/** How many browser-stored backups to keep when there is no folder picker. */
export const FALLBACK_BACKUP_CAP = 20;

export const BACKUP_FOLDER_HINT = "Shown by name only; it's the folder you picked.";
export const BACKUP_BROWSER_HINT =
  "This browser has no folder picker. Backups stay in this browser (the last 20). Nothing is downloaded on a timer.";
export const BACKUP_PERMISSION_ERROR =
  "Backup folder access was lost. Grant access to keep saving.";

const BASE_RE = /^OSCP-OS-[A-Za-z0-9-]+-Exam-Report$/;
const NAME_RE = /^OSCP-OS-[A-Za-z0-9-]+-Exam-Report-backup-v([1-9]\d*)-(\d{8}-\d{9})\.json$/;

export type BackupStoreMode = "folder" | "browser";

/** Folder files when the picker exists. Otherwise keep copies in this browser, and do not download on a timer. */
export function backupStoreMode(canPickDirectory: boolean): BackupStoreMode {
  return canPickDirectory ? "folder" : "browser";
}

export type BackupShot = { dataUrl: string; w: number; h: number };

export type BackupDocument = {
  kind: typeof BACKUP_KIND;
  format: typeof BACKUP_FORMAT;
  version: number;
  savedAt: string;
  report: ExamReport;
  shots: Record<string, BackupShot>;
};

export type BackupMeta = {
  version: number;
  savedAt: string;
  contentKey: string;
  name: string;
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatBackupWhen(when: string | number): string {
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

export function backupStatusText(
  last: { version: number; savedAt: string } | null,
  nextAt: number | null,
): string {
  const head = last
    ? `Last backup v${last.version}, ${formatBackupWhen(last.savedAt)}.`
    : "No backup yet.";
  if (nextAt === null || Number.isNaN(nextAt)) return head;
  const next = formatBackupWhen(nextAt);
  return next ? `${head} Next auto-save ${next}.` : head;
}

export function removedBackupsMessage(removed: number, failed: number): string {
  const gone = removed === 1 ? "Removed 1 backup." : `Removed ${removed} backups.`;
  if (failed <= 0) return gone;
  const left = failed === 1 ? "1 could not be deleted." : `${failed} could not be deleted.`;
  return `${gone} ${left}`;
}

/** True only for a file this desk would write. Used so Clear never touches anything else. */
export function isDeskBackupName(name: string): boolean {
  return NAME_RE.test(name);
}

export function parseBackupFilename(name: string): { version: number; stamp: string } | null {
  const match = NAME_RE.exec(name);
  if (!match) return null;
  const version = Number(match[1]);
  if (!Number.isInteger(version) || version < 1) return null;
  return { version, stamp: match[2] };
}

export function parseBackupStamp(stamp: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(\d{3})$/.exec(stamp);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const ms = Number(match[7]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59)
    return null;
  const time = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const date = new Date(time);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second ||
    date.getUTCMilliseconds() !== ms
  ) {
    return null;
  }
  return time;
}

export function backupFilename(base: string, version: number, stamp: string): string {
  if (!Number.isInteger(version) || version < 1 || version > 1_000_000) {
    throw new Error("Could not name that backup.");
  }
  if (!BASE_RE.test(base) || parseBackupStamp(stamp) === null) {
    throw new Error("Could not name that backup.");
  }
  const name = `${base}-backup-v${version}-${stamp}.json`;
  if (!isDeskBackupName(name)) throw new Error("Could not name that backup.");
  return name;
}

export function backupStamp(when: Date): string {
  return shotTimestamp(when);
}

/** Next unused version. Unrelated names are ignored. An empty folder starts at v1. */
export function nextBackupVersion(names: readonly string[]): number {
  let highest = 0;
  for (const name of names) {
    const parsed = parseBackupFilename(name);
    if (parsed && parsed.version > highest) highest = parsed.version;
  }
  return highest + 1;
}

export function latestBackupName(names: readonly string[]): string | null {
  let best: { name: string; version: number; stamp: string } | null = null;
  for (const name of names) {
    const parsed = parseBackupFilename(name);
    if (!parsed) continue;
    if (
      !best ||
      parsed.version > best.version ||
      (parsed.version === best.version && parsed.stamp > best.stamp)
    ) {
      best = { name, version: parsed.version, stamp: parsed.stamp };
    }
  }
  return best?.name ?? null;
}

/** Names Clear is allowed to delete. Anything that is not a desk backup is left out. */
export function backupFilesToClear(names: readonly string[]): string[] {
  return names.filter(isDeskBackupName);
}

export function uniqueBackupFilename(
  existing: readonly string[],
  base: string,
  version: number,
  when: Date,
): string {
  const taken = new Set(existing);
  let cursor = when.getTime();
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const name = backupFilename(base, version, backupStamp(new Date(cursor)));
    if (!taken.has(name)) return name;
    cursor += 1;
  }
  throw new Error("Could not name that backup.");
}

/** Oldest versions beyond `cap`. The newest `cap` stay. */
export function versionsToDrop(versions: readonly number[], cap: number): number[] {
  const limit = Number.isInteger(cap) && cap > 0 ? cap : 0;
  const unique = [
    ...new Set(versions.filter((version) => Number.isInteger(version) && version > 0)),
  ].sort((a, b) => a - b);
  if (unique.length <= limit) return [];
  return unique.slice(0, unique.length - limit);
}

function isBackupShot(value: unknown): value is BackupShot {
  if (!value || typeof value !== "object") return false;
  const shot = value as Partial<BackupShot>;
  return (
    typeof shot.dataUrl === "string" &&
    shot.dataUrl.startsWith("data:image/jpeg;base64,") &&
    shot.dataUrl.length > "data:image/jpeg;base64,".length &&
    typeof shot.w === "number" &&
    Number.isInteger(shot.w) &&
    shot.w > 0 &&
    typeof shot.h === "number" &&
    Number.isInteger(shot.h) &&
    shot.h > 0
  );
}

function shotMap(
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): ReadonlyMap<string, StoredShot> {
  if (shots instanceof Map) return shots;
  return new Map(Object.entries(shots));
}

function referencedShotIds(report: ExamReport): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const host of report.hosts) {
    for (const shot of hostShotList(host)) {
      if (seen.has(shot.id)) continue;
      seen.add(shot.id);
      ids.push(shot.id);
    }
  }
  if (report.logoId && !seen.has(report.logoId)) ids.push(report.logoId);
  return ids;
}

export function canonicalReport(report: ExamReport): ExamReport {
  const parsed = parseReport(JSON.stringify(report));
  if (!parsed) throw new Error("Could not read the report.");
  return parsed;
}

/** Screenshots the report actually points at, in a stable order. Missing or non-JPEG shots are left out. */
export function collectBackupShots(
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): Record<string, BackupShot> {
  const map = shotMap(shots);
  const out: Record<string, BackupShot> = {};
  for (const id of referencedShotIds(report).sort()) {
    const shot = map.get(id);
    if (!isBackupShot(shot)) continue;
    out[id] = { dataUrl: shot.dataUrl, w: shot.w, h: shot.h };
  }
  return out;
}

/** Identity of the report text and its screenshots. Version and save time are not part of it. */
export function backupContentKey(
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): string {
  return JSON.stringify({
    report: canonicalReport(report),
    shots: collectBackupShots(report, shots),
  });
}

export function backupUnchanged(
  previousKey: string | null,
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
): boolean {
  if (!previousKey) return false;
  return previousKey === backupContentKey(report, shots);
}

export function serialiseBackup(
  report: ExamReport,
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>,
  version: number,
  savedAt: Date,
): string {
  if (!Number.isInteger(version) || version < 1) throw new Error("Could not build the backup.");
  const document: BackupDocument = {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    version,
    savedAt: savedAt.toISOString(),
    report: canonicalReport(report),
    shots: collectBackupShots(report, shots),
  };
  return JSON.stringify(document);
}

export function parseBackup(raw: string): BackupDocument | null {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const row = value as Partial<BackupDocument>;
    if (row.kind !== BACKUP_KIND || row.format !== BACKUP_FORMAT) return null;
    if (typeof row.version !== "number" || !Number.isInteger(row.version) || row.version < 1)
      return null;
    if (typeof row.savedAt !== "string" || Number.isNaN(Date.parse(row.savedAt))) return null;
    if (!row.report || typeof row.report !== "object") return null;
    const report = parseReport(JSON.stringify(row.report));
    if (!report) return null;
    if (!row.shots || typeof row.shots !== "object" || Array.isArray(row.shots)) return null;
    const shots: Record<string, BackupShot> = {};
    for (const [id, shot] of Object.entries(row.shots)) {
      if (!id || id.length > 80 || !isBackupShot(shot)) continue;
      shots[id] = { dataUrl: shot.dataUrl, w: shot.w, h: shot.h };
    }
    return {
      kind: BACKUP_KIND,
      format: BACKUP_FORMAT,
      version: row.version,
      savedAt: new Date(row.savedAt).toISOString(),
      report,
      shots,
    };
  } catch {
    return null;
  }
}

export type BackupWritePlan =
  | { action: "skip"; version: number }
  | {
      action: "write";
      version: number;
      name: string;
      json: string;
      contentKey: string;
      savedAt: string;
    };

/**
 * Decide the next file. Skip when the newest backup already has this report.
 * A cleared folder writes again, starting at v1. Existing names are never reused.
 */
export function planBackupWrite(input: {
  names: readonly string[];
  previousKey: string | null;
  previousVersion: number | null;
  report: ExamReport;
  shots: ReadonlyMap<string, StoredShot> | Readonly<Record<string, StoredShot>>;
  now: Date;
}): BackupWritePlan {
  const highest = nextBackupVersion(input.names) - 1;
  const contentKey = backupContentKey(input.report, input.shots);
  if (
    input.previousKey &&
    input.previousKey === contentKey &&
    input.previousVersion !== null &&
    input.previousVersion === highest &&
    highest >= 1
  ) {
    return { action: "skip", version: highest };
  }
  const version = highest + 1;
  const name = uniqueBackupFilename(input.names, reportFileBase(input.report), version, input.now);
  return {
    action: "write",
    version,
    name,
    json: serialiseBackup(input.report, input.shots, version, input.now),
    contentKey,
    savedAt: input.now.toISOString(),
  };
}
