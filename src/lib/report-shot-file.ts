/** One path segment. Slashes and other filename punctuation become hyphens. */
export function sanitiseFileToken(value: string): string {
  return value
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 80);
}

/** UTC timestamp safe to put in a filename: YYYYMMDD-HHMMSSmmm. */
export function shotTimestamp(when: Date): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const date = `${when.getUTCFullYear()}${pad(when.getUTCMonth() + 1)}${pad(when.getUTCDate())}`;
  const time = `${pad(when.getUTCHours())}${pad(when.getUTCMinutes())}${pad(when.getUTCSeconds())}${pad(when.getUTCMilliseconds(), 3)}`;
  return `${date}-${time}`;
}

/** `<reportFileBase>-<host label or ip>-<timestamp>.jpg` */
export function shotJpegName(base: string, hostLabelOrIp: string, timestamp: string): string {
  const safeBase = sanitiseFileToken(base) || "OSCP-Exam-Report";
  const safeHost = sanitiseFileToken(hostLabelOrIp) || "host";
  const safeStamp = sanitiseFileToken(timestamp) || "shot";
  return `${safeBase}-${safeHost}-${safeStamp}.jpg`;
}

export type ShotSaveMode = "directory" | "download";

/** Folder picker when the File System Access API exists, otherwise a normal download. */
export function shotSaveMode(canPickDirectory: boolean): ShotSaveMode {
  return canPickDirectory ? "directory" : "download";
}

export const FOLDER_PICKER_FALLBACK =
  "This browser has no folder picker, so the screenshot was downloaded instead.";

export const SCREEN_CAPTURE_UNSUPPORTED =
  "This browser cannot capture the screen. Use Add screenshot to upload an image.";

export const SCREENSHOT_CROP_CANCELLED = "Screenshot crop was cancelled. No screenshot was added.";

export type DirPermission = "granted" | "denied" | "prompt" | "missing";
export type DirStep = "use" | "request" | "pick";

/**
 * Reuse a saved folder when readwrite is already granted.
 * Otherwise ask again, and pick a new folder when nothing is saved or the user asked to change it.
 */
export function directoryStep(repick: boolean, hasSaved: boolean, permission: DirPermission): DirStep {
  if (repick || !hasSaved || permission === "missing") return "pick";
  if (permission === "granted") return "use";
  return "request";
}

export function isDirectoryHandle(value: unknown): value is FileSystemDirectoryHandle {
  if (typeof value !== "object" || value === null) return false;
  const handle = value as { kind?: unknown; name?: unknown; getFileHandle?: unknown };
  return handle.kind === "directory" && typeof handle.name === "string" && typeof handle.getFileHandle === "function";
}

export function isUserCancel(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("name" in error)) return false;
  const name = (error as { name: unknown }).name;
  return name === "NotAllowedError" || name === "AbortError";
}

export function captureFailureMessage(error: unknown): string {
  if (isUserCancel(error)) return "Screen capture was cancelled.";
  if (error instanceof Error && error.message) return error.message;
  return "Could not capture the screen.";
}
