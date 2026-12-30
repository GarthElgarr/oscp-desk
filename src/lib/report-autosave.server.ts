import { chmod, lstat, mkdir, readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { parseBackup } from "./report-backup.ts";
import {
  DISK_AUTOSAVE_REPO_WARNING,
  DISK_AUTOSAVE_SLOT_COUNT,
  latestOccupiedSlot,
  nextRingSlot,
  parseSlot,
  slotFilename,
  type DiskAutosaveSlot,
  type DiskAutosaveStatus,
} from "./report-autosave.ts";
import { writePrivateFileAsync } from "./private-file.ts";

export const REPORT_AUTOSAVE_BODY_CAP = 80_000_000;

const SYSTEM_DIRS = ["/etc", "/bin", "/sbin", "/usr", "/lib", "/lib64", "/proc", "/sys", "/dev", "/boot"];

type AutosaveConfig = {
  folder: string;
  nextSlot: number;
};

export type AutosaveSaveResult = DiskAutosaveStatus & {
  slot: number;
  filename: string;
  savedAt: string;
};

/** OSCP_REPORT_AUTOSAVE_CONFIG overrides the saved folder. The default is data/report-autosave-config.json. */
export function reportAutosaveConfigPath(): string {
  const fromEnv = process.env.OSCP_REPORT_AUTOSAVE_CONFIG?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "report-autosave-config.json");
}

function expandHome(folder: string): string {
  if (folder === "~") return homedir();
  if (folder.startsWith("~/")) return path.join(homedir(), folder.slice(2));
  return folder;
}

function hasDotDot(folder: string): boolean {
  return folder.split(/[/\\]/).includes("..");
}

function isSystemDir(resolved: string): boolean {
  if (resolved === path.parse(resolved).root) return true;
  return SYSTEM_DIRS.some((prefix) => resolved === prefix || resolved.startsWith(`${prefix}/`));
}

export function folderInsideRepo(folder: string, repoRoot = process.cwd()): boolean {
  const root = path.resolve(repoRoot);
  const resolved = path.resolve(folder);
  if (resolved === root) return true;
  const rel = path.relative(root, resolved);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Absolute folder the desk may write report copies into. `~/` expands to the home directory. */
export function validateAutosaveFolder(folder: string): { path: string } | { error: string } {
  if (folder.includes("\0")) return { error: "The folder path cannot contain a NUL byte." };
  const trimmed = folder.trim();
  if (!trimmed) return { error: "Enter an absolute folder path, or one starting with ~/, such as ~/exam/report-backups." };
  if (hasDotDot(trimmed)) return { error: "The folder path cannot contain .." };
  const expanded = expandHome(trimmed);
  if (hasDotDot(expanded)) return { error: "The folder path cannot contain .." };
  if (!path.isAbsolute(expanded)) {
    return { error: "The save folder must be an absolute path, or start with ~/, such as ~/exam/report-backups." };
  }
  const resolved = path.resolve(expanded);
  if (resolved === path.parse(resolved).root) {
    return { error: "Pick a folder you created, not the filesystem root." };
  }
  if (isSystemDir(resolved)) return { error: "Pick a folder you created, not a system directory." };
  return { path: resolved };
}

function folderFailure(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === "EACCES" || code === "EPERM") {
    return "That folder could not be created or opened. Check the path and permissions.";
  }
  if (code === "ENOTDIR" || code === "EEXIST") return "That path is not a folder.";
  if (code === "ELOOP") return "That folder is a symlink loop. The desk will not follow it.";
  return "That folder could not be created or opened.";
}

function emptyConfig(): AutosaveConfig {
  return { folder: "", nextSlot: 1 };
}

function clampSlot(value: unknown): number {
  return parseSlot(value) ?? 1;
}

export async function readAutosaveConfig(): Promise<AutosaveConfig> {
  let raw = "";
  try {
    raw = await readFile(reportAutosaveConfigPath(), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return emptyConfig();
    return emptyConfig();
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return emptyConfig();
    const row = parsed as { folder?: unknown; nextSlot?: unknown };
    const folder = typeof row.folder === "string" ? row.folder : "";
    if (!folder) return { folder: "", nextSlot: clampSlot(row.nextSlot) };
    const valid = validateAutosaveFolder(folder);
    if ("error" in valid) return emptyConfig();
    return { folder: valid.path, nextSlot: clampSlot(row.nextSlot) };
  } catch {
    return emptyConfig();
  }
}

async function writeAutosaveConfig(config: AutosaveConfig): Promise<void> {
  await writePrivateFileAsync(
    reportAutosaveConfigPath(),
    `${JSON.stringify({ folder: config.folder, nextSlot: config.nextSlot }, null, 2)}\n`,
  );
}

async function ensureSaveFolder(folder: string): Promise<{ path: string } | { error: string }> {
  const valid = validateAutosaveFolder(folder);
  if ("error" in valid) return valid;
  try {
    await mkdir(valid.path, { recursive: true, mode: 0o700 });
    await chmod(valid.path, 0o700);
    const linked = await lstat(valid.path);
    if (!linked.isDirectory() && !linked.isSymbolicLink()) return { error: "That path is not a folder." };
    const real = await realpath(valid.path);
    const st = await lstat(real);
    if (!st.isDirectory()) return { error: "That path is not a folder." };
    if (isSystemDir(real) || real === path.parse(real).root) {
      return { error: "Pick a folder you created, not a system directory." };
    }
    await chmod(real, 0o700);
    return { path: real };
  } catch (err) {
    return { error: folderFailure(err) };
  }
}

async function readSlotMeta(folder: string, slot: number): Promise<DiskAutosaveSlot | null> {
  const filename = slotFilename(slot);
  const full = path.join(folder, filename);
  const st = await lstat(full).catch(() => null);
  if (!st?.isFile() || st.isSymbolicLink()) return null;
  let savedAt = new Date(st.mtimeMs).toISOString();
  try {
    const raw = await readFile(full, "utf8");
    const parsed = parseBackup(raw);
    if (parsed) savedAt = parsed.savedAt;
  } catch {
    // Keep the file mtime when the copy cannot be read as a backup.
  }
  return { slot, filename, savedAt, sizeBytes: st.size, latest: false };
}

async function listSlots(folder: string, nextSlot: number): Promise<DiskAutosaveSlot[]> {
  if (!folder) return [];
  const found: DiskAutosaveSlot[] = [];
  for (let slot = 1; slot <= DISK_AUTOSAVE_SLOT_COUNT; slot += 1) {
    const meta = await readSlotMeta(folder, slot);
    if (meta) found.push(meta);
  }
  const latest = latestOccupiedSlot(nextSlot, found);
  for (const item of found) item.latest = item.slot === latest;
  found.sort((a, b) => {
    if (a.savedAt !== b.savedAt) return a.savedAt < b.savedAt ? 1 : -1;
    return b.slot - a.slot;
  });
  return found;
}

function statusPayload(folder: string, nextSlot: number, slots: DiskAutosaveSlot[]): DiskAutosaveStatus {
  const insideRepo = Boolean(folder) && folderInsideRepo(folder);
  return {
    folder,
    nextSlot,
    slots,
    insideRepo,
    warning: insideRepo ? DISK_AUTOSAVE_REPO_WARNING : "",
  };
}

async function nextSlotFromFiles(folder: string): Promise<number> {
  const slots = await listSlots(folder, 1);
  if (slots.length === 0) return 1;
  const newest = [...slots].sort((a, b) => {
    if (a.savedAt !== b.savedAt) return a.savedAt < b.savedAt ? 1 : -1;
    return b.slot - a.slot;
  })[0];
  return newest ? nextRingSlot(newest.slot) : 1;
}

export async function readAutosaveStatus(): Promise<DiskAutosaveStatus> {
  const config = await readAutosaveConfig();
  if (!config.folder) return statusPayload("", 1, []);
  const nextSlot = parseSlot(config.nextSlot) ?? (await nextSlotFromFiles(config.folder));
  const slots = await listSlots(config.folder, nextSlot);
  return statusPayload(config.folder, nextSlot, slots);
}

export async function setAutosaveFolder(folder: string): Promise<DiskAutosaveStatus | { error: string }> {
  const trimmed = folder.trim();
  if (!trimmed) {
    await writeAutosaveConfig(emptyConfig());
    return statusPayload("", 1, []);
  }
  const ready = await ensureSaveFolder(trimmed);
  if ("error" in ready) return ready;
  const nextSlot = await nextSlotFromFiles(ready.path);
  await writeAutosaveConfig({ folder: ready.path, nextSlot });
  const slots = await listSlots(ready.path, nextSlot);
  return statusPayload(ready.path, nextSlot, slots);
}

function backupText(backupJson: unknown): string | null {
  if (typeof backupJson === "string") return backupJson;
  if (backupJson && typeof backupJson === "object") {
    try {
      return JSON.stringify(backupJson);
    } catch {
      return null;
    }
  }
  return null;
}

export async function saveAutosaveBackup(
  backupJson: unknown,
): Promise<AutosaveSaveResult | { error: string }> {
  const raw = backupText(backupJson);
  if (!raw) return { error: "That backup is not a report backup." };
  const parsed = parseBackup(raw);
  if (!parsed) return { error: "That backup is not a report backup." };
  const config = await readAutosaveConfig();
  if (!config.folder) return { error: "Set a save folder first." };
  const ready = await ensureSaveFolder(config.folder);
  if ("error" in ready) return ready;
  const slot = parseSlot(config.nextSlot) ?? (await nextSlotFromFiles(ready.path));
  const filename = slotFilename(slot);
  const dest = path.join(ready.path, filename);
  try {
    await writePrivateFileAsync(dest, raw.endsWith("\n") ? raw : `${raw}\n`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ELOOP") {
      return { error: `${filename} is a symlink. The desk will not follow it.` };
    }
    return { error: "The report copy could not be written." };
  }
  const nextSlot = nextRingSlot(slot);
  await writeAutosaveConfig({ folder: ready.path, nextSlot });
  const slots = await listSlots(ready.path, nextSlot);
  return {
    ...statusPayload(ready.path, nextSlot, slots),
    slot,
    filename,
    savedAt: parsed.savedAt,
  };
}

export async function loadAutosaveSlot(
  slotValue: unknown,
): Promise<{ slot: number; filename: string; backupJson: string } | { error: string }> {
  const slot = parseSlot(slotValue);
  if (slot === null) return { error: "That backup slot is not 1 to 10." };
  const config = await readAutosaveConfig();
  if (!config.folder) return { error: "Set a save folder first." };
  const filename = slotFilename(slot);
  const full = path.join(config.folder, filename);
  const st = await lstat(full).catch(() => null);
  if (!st?.isFile() || st.isSymbolicLink()) return { error: "That slot is empty." };
  let raw = "";
  try {
    raw = await readFile(full, "utf8");
  } catch {
    return { error: "That slot could not be read." };
  }
  if (!parseBackup(raw)) return { error: "That slot is not a report backup." };
  return { slot, filename, backupJson: raw };
}
