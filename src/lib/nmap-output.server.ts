import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import type { NmapOutputState } from "./nmap-output.ts";
import { writePrivateFile } from "./private-file.ts";

const SYSTEM_DIRS = ["/etc", "/bin", "/sbin", "/usr", "/lib", "/lib64", "/proc", "/sys", "/dev", "/boot"];

type NmapOutputConfig = { folder: string };

/** Default nmap output is the repo scans/ folder. */
export function defaultNmapOutputDir(): string {
  return path.resolve(process.cwd(), "scans");
}

/** OSCP_NMAP_OUTPUT_CONFIG overrides the saved folder. The default is data/nmap-output-config.json. */
export function nmapOutputConfigPath(): string {
  const fromEnv = process.env.OSCP_NMAP_OUTPUT_CONFIG?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "nmap-output-config.json");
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

/** Absolute folder nmap may write .nmap, .xml, and .gnmap into. `~/` expands to the home directory. */
export function validateNmapOutputFolder(folder: string): { path: string } | { error: string } {
  if (folder.includes("\0")) return { error: "The folder path cannot contain a NUL byte." };
  const trimmed = folder.trim();
  if (!trimmed) return { error: "Enter an absolute folder path, such as ~/exam/box1/scans." };
  if (hasDotDot(trimmed)) return { error: "The folder path cannot contain .." };
  const expanded = expandHome(trimmed);
  if (hasDotDot(expanded)) return { error: "The folder path cannot contain .." };
  if (!path.isAbsolute(expanded)) {
    return { error: "The save folder must be an absolute path, such as ~/exam/box1/scans." };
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

function emptyConfig(): NmapOutputConfig {
  return { folder: "" };
}

export function readNmapOutputConfig(): NmapOutputConfig {
  let raw = "";
  try {
    raw = readFileSync(nmapOutputConfigPath(), "utf8");
  } catch {
    return emptyConfig();
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return emptyConfig();
    const folder = typeof (parsed as { folder?: unknown }).folder === "string" ? (parsed as { folder: string }).folder : "";
    if (!folder) return emptyConfig();
    const valid = validateNmapOutputFolder(folder);
    if ("error" in valid) return emptyConfig();
    return { folder: valid.path };
  } catch {
    return emptyConfig();
  }
}

function writeNmapOutputConfig(folder: string): void {
  writePrivateFile(nmapOutputConfigPath(), `${JSON.stringify({ folder }, null, 2)}\n`);
}

function ensureSaveFolder(folder: string): { path: string } | { error: string } {
  const valid = validateNmapOutputFolder(folder);
  if ("error" in valid) return valid;
  try {
    mkdirSync(valid.path, { recursive: true, mode: 0o700 });
    chmodSync(valid.path, 0o700);
    const linked = lstatSync(valid.path);
    if (!linked.isDirectory() && !linked.isSymbolicLink()) return { error: "That path is not a folder." };
    const real = realpathSync(valid.path);
    const st = lstatSync(real);
    if (!st.isDirectory()) return { error: "That path is not a folder." };
    if (isSystemDir(real) || real === path.parse(real).root) {
      return { error: "Pick a folder you created, not a system directory." };
    }
    chmodSync(real, 0o700);
    return { path: real };
  } catch (err) {
    return { error: folderFailure(err) };
  }
}

/** Active folder for nmap -oA, listing, and XML reads. Unset config uses scans/. */
export function nmapOutputDir(): string {
  const custom = readNmapOutputConfig().folder;
  return custom || defaultNmapOutputDir();
}

export function readNmapOutputState(): NmapOutputState {
  const defaultFolder = defaultNmapOutputDir();
  const custom = readNmapOutputConfig().folder;
  if (!custom) return { folder: defaultFolder, isCustom: false, defaultFolder };
  return { folder: custom, isCustom: true, defaultFolder };
}

export function setNmapOutputFolder(folder: string): NmapOutputState | { error: string } {
  const trimmed = folder.trim();
  if (!trimmed) {
    writeNmapOutputConfig("");
    return readNmapOutputState();
  }
  const ready = ensureSaveFolder(trimmed);
  if ("error" in ready) return ready;
  writeNmapOutputConfig(ready.path);
  return readNmapOutputState();
}

export function resetNmapOutputFolder(): NmapOutputState {
  writeNmapOutputConfig("");
  return readNmapOutputState();
}
