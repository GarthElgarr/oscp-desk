import { lstat, mkdir, readFile, readdir, realpath, unlink } from "node:fs/promises";
import path from "node:path";
import type { UploadSource } from "./upload-path.ts";
import { writePrivateFileAsync } from "./private-file.ts";

export type { UploadSource } from "./upload-path.ts";

export type UploadFile = {
  name: string;
  size: number;
  mtime: number;
  source: UploadSource;
};

export type UploadTarget = UploadSource;

export type HostedFiles = {
  root: string;
  customRoot: string;
  files: UploadFile[];
  customError: string;
};

const MAX_BYTES = 200 * 1024 * 1024;
export const UPLOAD_REQUEST_CAP = 210 * 1024 * 1024;
export const UPLOAD_BATCH_CAP = 10;

/** True when Content-Length is over 210 MB. A missing length is refused separately. */
export function uploadRequestTooLarge(lengthHeader: string | null): boolean {
  if (lengthHeader == null || lengthHeader === "") return false;
  if (!/^\d+$/.test(lengthHeader)) return true;
  return Number(lengthHeader) > UPLOAD_REQUEST_CAP;
}

/** 411 when the length is missing, 413 when it is over the cap, otherwise the body may be read. */
export function uploadLengthStatus(lengthHeader: string | null): 411 | 413 | null {
  if (lengthHeader == null || lengthHeader.trim() === "") return 411;
  if (uploadRequestTooLarge(lengthHeader)) return 413;
  return null;
}

export function uploadsRoot(): string {
  const fromEnv = process.env.OSCP_UPLOADS?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "uploads");
}

/** OSCP_FILE_HOST_CONFIG overrides the saved custom folder. The default is data/file-host-config.json. */
export function fileHostConfigPath(): string {
  const fromEnv = process.env.OSCP_FILE_HOST_CONFIG?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "file-host-config.json");
}

/** Path segments inside one folder, or null if the name tries to leave it. */
export function safeParts(rel: string): string[] | null {
  const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("\0")) return null;
  const parts = cleaned.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".." || part.startsWith("."))) return null;
  return parts;
}

export function validateCustomFolder(folder: string): { path: string } | { error: string } {
  if (folder.includes("\0")) return { error: "The folder path cannot contain a NUL byte." };
  const trimmed = folder.trim();
  if (!trimmed) return { error: "Enter an absolute folder path, such as /tmp/transfer." };
  if (!path.isAbsolute(trimmed)) return { error: "The custom folder must be an absolute path, such as /tmp/transfer." };
  const resolved = path.resolve(trimmed);
  if (resolved === path.parse(resolved).root) return { error: "Pick a folder you created, not the filesystem root." };
  const blocked = ["/etc", "/proc", "/sys", "/dev", "/root", "/boot", "/bin", "/sbin", "/usr", "/lib", "/lib64", "/var", "/run"];
  if (blocked.some((prefix) => resolved === prefix || resolved.startsWith(`${prefix}/`))) {
    return { error: "Pick a transfer folder you created, not a system directory." };
  }
  const desk = path.resolve(process.cwd());
  for (const name of ["data", "scans", ".git"]) {
    const hidden = path.join(desk, name);
    if (resolved === hidden || resolved.startsWith(`${hidden}${path.sep}`)) {
      return { error: "Pick a transfer folder, not the desk data or scans folder." };
    }
  }
  return { path: resolved };
}

type FileHostConfig = { customFolder: string };

export async function readFileHostConfig(): Promise<FileHostConfig> {
  let raw = "";
  try {
    raw = await readFile(fileHostConfigPath(), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { customFolder: "" };
    return { customFolder: "" };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || !("customFolder" in parsed)) return { customFolder: "" };
    const folder = (parsed as { customFolder: unknown }).customFolder;
    if (typeof folder !== "string" || !folder) return { customFolder: "" };
    const valid = validateCustomFolder(folder);
    if ("error" in valid) return { customFolder: "" };
    return { customFolder: valid.path };
  } catch {
    return { customFolder: "" };
  }
}

async function writeFileHostConfig(customFolder: string): Promise<void> {
  await writePrivateFileAsync(fileHostConfigPath(), `${JSON.stringify({ customFolder }, null, 2)}\n`);
}

function folderFailure(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === "EACCES" || code === "EPERM") return "That folder could not be created or opened. Check the path and permissions.";
  if (code === "ENOTDIR" || code === "EEXIST") return "That path is not a folder.";
  if (code === "ELOOP") return "That folder is a symlink loop. The desk will not follow it.";
  return "That folder could not be created or opened.";
}

/** Save an absolute custom folder, creating it when it is missing. The default uploads folder is unchanged. */
export async function setCustomFolder(folder: string): Promise<{ path: string } | { error: string }> {
  const valid = validateCustomFolder(folder);
  if ("error" in valid) return valid;
  let real = "";
  try {
    await mkdir(valid.path, { recursive: true });
    const linked = await lstat(valid.path);
    if (!linked.isDirectory() && !linked.isSymbolicLink()) return { error: "That path is not a folder." };
    real = await realpath(valid.path);
    const st = await lstat(real);
    if (!st.isDirectory()) return { error: "That path is not a folder." };
    const configuredDefault = path.resolve(uploadsRoot());
    const defaultRoot = await realpath(configuredDefault).catch(() => configuredDefault);
    if (real === defaultRoot || real === configuredDefault) {
      return { error: "That folder is already the default uploads folder. Pick a different one." };
    }
  } catch (err) {
    return { error: folderFailure(err) };
  }
  try {
    await writeFileHostConfig(real);
  } catch {
    return { error: "That folder is ready, but the setting could not be saved." };
  }
  return { path: real };
}

export async function clearCustomFolder(): Promise<void> {
  await writeFileHostConfig("");
}

function insideDir(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/**
 * A symlink is listed and served only when it points at a regular file that stays
 * inside the same folder. Links that leave the folder, dangle, or loop are skipped.
 */
async function linkedFileInside(rootReal: string, full: string): Promise<{ size: number; mtime: number } | null> {
  const real = await realpath(full).catch(() => null);
  if (!real || !insideDir(rootReal, real)) return null;
  const target = await lstat(real).catch(() => null);
  if (!target?.isFile()) return null;
  return { size: target.size, mtime: target.mtimeMs };
}

async function listTree(rootReal: string, source: UploadSource, skipReal: string): Promise<UploadFile[]> {
  const files: UploadFile[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      // Judge each entry by its own lstat, not the directory record, so the type is always known.
      const st = await lstat(full).catch(() => null);
      if (!st) continue;
      if (st.isSymbolicLink()) {
        const linked = await linkedFileInside(rootReal, full);
        if (linked) {
          files.push({
            name: path.relative(rootReal, full).split(path.sep).join("/"),
            size: linked.size,
            mtime: linked.mtime,
            source,
          });
        }
        continue;
      }
      if (st.isDirectory()) {
        if (skipReal) {
          const child = await realpath(full).catch(() => null);
          if (child && child === skipReal) continue;
        }
        await walk(full);
        continue;
      }
      if (!st.isFile()) continue;
      files.push({
        name: path.relative(rootReal, full).split(path.sep).join("/"),
        size: st.size,
        mtime: st.mtimeMs,
        source,
      });
    }
  }

  await walk(rootReal);
  files.sort((a, b) => a.name.localeCompare(b.name));
  return files;
}

export async function listUploads(): Promise<{ root: string; files: UploadFile[] }> {
  const configured = uploadsRoot();
  await mkdir(configured, { recursive: true });
  const root = await realpath(configured);
  const files = await listTree(root, "default", "");
  return { root, files };
}

/** Default uploads plus the custom folder, when one is saved. A missing custom folder is reported, not recreated. */
export async function listHostedFiles(): Promise<HostedFiles> {
  const listing = await listUploads();
  const configured = (await readFileHostConfig()).customFolder;
  if (!configured) return { root: listing.root, customRoot: "", files: listing.files, customError: "" };
  let customRoot = "";
  let customError = "";
  try {
    const linked = await lstat(configured);
    if (!linked.isDirectory() && !linked.isSymbolicLink()) customError = "The custom folder is not a folder.";
    else {
      customRoot = await realpath(configured);
      const st = await lstat(customRoot);
      if (!st.isDirectory()) customError = "The custom folder is not a folder.";
    }
  } catch (err) {
    customError = (err as NodeJS.ErrnoException).code === "ENOENT" ? "The custom folder is missing." : "The custom folder could not be opened.";
  }
  const sameAsDefault = Boolean(customRoot) && customRoot === listing.root;
  if (sameAsDefault) customError = "The custom folder is the same as the default folder.";
  const files = listing.files.filter((file) => {
    if (!customRoot || sameAsDefault || !insideDir(listing.root, customRoot)) return true;
    const full = path.resolve(listing.root, ...file.name.split("/"));
    return full !== customRoot && !insideDir(customRoot, full);
  });
  if (customRoot && !customError) {
    try {
      files.push(...(await listTree(customRoot, "custom", listing.root)));
    } catch {
      customError = "The custom folder could not be read.";
    }
  }
  files.sort((a, b) => (a.source === b.source ? a.name.localeCompare(b.name) : a.source === "default" ? -1 : 1));
  return { root: listing.root, customRoot: customRoot || configured, files, customError };
}

async function readInside(root: string, rel: string): Promise<{ name: string; bytes: Buffer } | null> {
  const parts = safeParts(rel);
  if (!parts) return null;
  const realRoot = await realpath(root).catch(() => null);
  if (!realRoot) return null;
  const full = path.resolve(realRoot, ...parts);
  const inside = path.relative(realRoot, full);
  if (inside.startsWith("..") || path.isAbsolute(inside)) return null;
  const st = await lstat(full).catch(() => null);
  if (!st) return null;
  if (st.isSymbolicLink()) {
    // Same rule as the listing: a link to a file inside this folder can be downloaded.
    if (!(await linkedFileInside(realRoot, full))) return null;
  } else if (!st.isFile() || st.size > MAX_BYTES) return null;
  const real = await realpath(full);
  const stillInside = path.relative(realRoot, real);
  if (stillInside.startsWith("..") || path.isAbsolute(stillInside)) return null;
  const target = await lstat(real).catch(() => null);
  if (!target?.isFile() || target.size > MAX_BYTES) return null;
  return { name: path.basename(full), bytes: await readFile(real) };
}

export async function readUpload(rel: string): Promise<{ name: string; bytes: Buffer } | null> {
  return readInside(uploadsRoot(), rel);
}

/**
 * `/custom/<name>` reads the custom folder.
 * `/<name>` reads the default folder, then the custom folder when the default file is absent.
 * A file that already lives at uploads/custom/ stays reachable when the custom folder has no such name.
 */
export async function readHosted(rel: string): Promise<{ name: string; bytes: Buffer } | null> {
  const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned === "custom" || cleaned.startsWith("custom/")) {
    const inner = cleaned === "custom" ? "" : cleaned.slice("custom/".length);
    if (inner) {
      const customRoot = (await readFileHostConfig()).customFolder;
      if (customRoot) {
        const fromCustom = await readInside(customRoot, inner);
        if (fromCustom) return fromCustom;
      }
    }
    return readInside(uploadsRoot(), cleaned);
  }
  const fromDefault = await readInside(uploadsRoot(), cleaned);
  if (fromDefault) return fromDefault;
  const customRoot = (await readFileHostConfig()).customFolder;
  if (!customRoot) return null;
  return readInside(customRoot, cleaned);
}

/** The name that will be saved. Folders and odd characters are refused. */
export function uploadName(name: string): string | null {
  const base = name.split(/[/\\]/).pop()?.trim() ?? "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(base)) return null;
  return base;
}

async function folderFor(target: UploadTarget): Promise<{ root: string; place: string } | { error: string }> {
  if (target === "default") return { root: uploadsRoot(), place: "uploads folder" };
  const customRoot = (await readFileHostConfig()).customFolder;
  if (!customRoot) return { error: "Set a custom folder before uploading into it." };
  return { root: customRoot, place: "custom folder" };
}

export async function saveUpload(
  name: string,
  bytes: Buffer,
  overwrite = false,
  target: UploadTarget = "default",
): Promise<{ name: string } | { error: string }> {
  const safe = uploadName(name);
  if (!safe) return { error: `${name || "That file"} needs a plain name, such as linpeas.sh or chisel_agent.exe.` };
  if (bytes.byteLength > MAX_BYTES) return { error: `${safe} is over 200 MB.` };
  const dest = await folderFor(target);
  if ("error" in dest) return dest;
  await mkdir(dest.root, { recursive: true });
  const realRoot = await realpath(dest.root);
  const full = path.resolve(realRoot, safe);
  const inside = path.relative(realRoot, full);
  if (inside.startsWith("..") || path.isAbsolute(inside)) return { error: `${safe} is not inside the ${dest.place}.` };
  const existing = await lstat(full).catch(() => null);
  if (existing && !overwrite) return { error: `${safe} is already in the ${dest.place}. Send overwrite=1 to replace it.` };
  try {
    await writePrivateFileAsync(full, bytes);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ELOOP") return { error: `${safe} is a symlink. The desk will not follow it.` };
    throw err;
  }
  return { name: safe };
}

export async function removeUpload(rel: string, target: UploadTarget = "default"): Promise<{ name: string } | { error: string }> {
  const parts = safeParts(rel);
  const dest = await folderFor(target);
  if ("error" in dest) return dest;
  if (!parts) return { error: `That file is not in the ${dest.place}.` };
  const realRoot = await realpath(dest.root).catch(() => null);
  if (!realRoot) return { error: `The ${dest.place} is not there.` };
  const full = path.resolve(realRoot, ...parts);
  const inside = path.relative(realRoot, full);
  if (inside.startsWith("..") || path.isAbsolute(inside)) return { error: `That file is not in the ${dest.place}.` };
  const st = await lstat(full).catch(() => null);
  if (!st?.isFile()) return { error: `That file is not in the ${dest.place}.` };
  const real = await realpath(full);
  const stillInside = path.relative(realRoot, real);
  if (stillInside.startsWith("..") || path.isAbsolute(stillInside)) return { error: `That file is not in the ${dest.place}.` };
  await unlink(real);
  return { name: parts.join("/") };
}
