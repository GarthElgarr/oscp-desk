import {
  FALLBACK_BACKUP_CAP,
  backupFilesToClear,
  isDeskBackupName,
  latestBackupName,
  parseBackup,
  parseBackupFilename,
  versionsToDrop,
  backupContentKey,
  type BackupMeta,
} from "./report-backup.ts";
import { isDirectoryHandle } from "./report-shot-file.ts";

const DB_NAME = "oscp-report-backup";
const HANDLES = "handles";
const META = "meta";
const COPIES = "copies";
const HANDLE_KEY = "backupDir";
const META_KEY = "state";

const READWRITE = { mode: "readwrite" as const };

export type FallbackBackup = {
  version: number;
  name: string;
  savedAt: string;
  contentKey: string;
  raw: string;
};

export type DirEntry = { name: string; kind: string };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser cannot store backups."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HANDLES)) db.createObjectStore(HANDLES);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      if (!db.objectStoreNames.contains(COPIES)) db.createObjectStore(COPIES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open backups."));
  });
}

export async function loadBackupDir(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction(HANDLES, "readonly").objectStore(HANDLES).get(HANDLE_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Could not read the backup folder."));
    });
    return isDirectoryHandle(value) ? value : null;
  } finally {
    db.close();
  }
}

export async function saveBackupDir(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDLES, "readwrite");
      tx.objectStore(HANDLES).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not remember the backup folder."));
    });
  } finally {
    db.close();
  }
}

export function pickBackupDirectory(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ id: "oscp-report-backups", mode: "readwrite" });
}

export function backupDirPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  return handle.queryPermission(READWRITE);
}

export function requestBackupPermission(
  handle: FileSystemDirectoryHandle,
): Promise<PermissionState> {
  return handle.requestPermission(READWRITE);
}

function asMeta(value: unknown): BackupMeta | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<BackupMeta>;
  if (typeof row.version !== "number" || !Number.isInteger(row.version) || row.version < 1)
    return null;
  if (typeof row.savedAt !== "string" || typeof row.contentKey !== "string" || !row.contentKey)
    return null;
  if (typeof row.name !== "string" || !isDeskBackupName(row.name)) return null;
  return { version: row.version, savedAt: row.savedAt, contentKey: row.contentKey, name: row.name };
}

export async function loadBackupMeta(): Promise<BackupMeta | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction(META, "readonly").objectStore(META).get(META_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not read the last backup."));
    });
    return asMeta(value);
  } finally {
    db.close();
  }
}

export async function saveBackupMeta(meta: BackupMeta): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META, "readwrite");
      tx.objectStore(META).put(meta, META_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not remember the last backup."));
    });
  } finally {
    db.close();
  }
}

export async function clearBackupMeta(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META, "readwrite");
      tx.objectStore(META).delete(META_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not forget the last backup."));
    });
  } finally {
    db.close();
  }
}

export async function listBackupEntries(dir: FileSystemDirectoryHandle): Promise<DirEntry[]> {
  if (typeof dir.entries !== "function")
    throw new Error("This browser cannot list the backup folder.");
  const entries: DirEntry[] = [];
  for await (const [name, handle] of dir.entries()) {
    entries.push({ name, kind: handle.kind });
  }
  return entries;
}

export async function readBackupText(
  dir: FileSystemDirectoryHandle,
  name: string,
): Promise<string> {
  if (!isDeskBackupName(name)) throw new Error("That file is not a desk backup.");
  const handle = await dir.getFileHandle(name);
  const file = await handle.getFile();
  return file.text();
}

async function backupNameExists(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "name" in error &&
      error.name === "NotFoundError"
    ) {
      return false;
    }
    throw error;
  }
}

/** Write a new file. Refuses any name that is not a desk backup, and refuses to replace one that is already there. */
export async function writeNewBackupFile(
  dir: FileSystemDirectoryHandle,
  name: string,
  json: string,
): Promise<void> {
  if (!isDeskBackupName(name) || !parseBackup(json)) throw new Error("Could not build the backup.");
  if (await backupNameExists(dir, name)) throw new Error("That backup name already exists.");
  const handle = await dir.getFileHandle(name, { create: true });
  const stream = await handle.createWritable();
  try {
    await stream.write(json);
  } finally {
    await stream.close();
  }
}

/**
 * Delete desk backup files in this folder and nothing else.
 * `removeEntry` is called with the file name only, never recursively.
 */
export async function clearDeskBackupFiles(
  dir: FileSystemDirectoryHandle,
): Promise<{ removed: number; failed: number }> {
  const entries = await listBackupEntries(dir);
  const fileNames = entries.filter((entry) => entry.kind === "file").map((entry) => entry.name);
  const victims = backupFilesToClear(fileNames).filter(
    (name) => isDeskBackupName(name) && fileNames.includes(name),
  );
  let removed = 0;
  let failed = 0;
  for (const name of victims) {
    try {
      await dir.removeEntry(name);
      removed += 1;
    } catch {
      failed += 1;
    }
  }
  return { removed, failed };
}

/** Read the newest backup when our remembered version is behind the folder, so a reload does not write a duplicate. */
export async function resolveFolderMeta(
  dir: FileSystemDirectoryHandle,
  meta: BackupMeta | null,
): Promise<{ meta: BackupMeta | null; names: string[] }> {
  const entries = await listBackupEntries(dir);
  const names = entries.filter((entry) => entry.kind === "file").map((entry) => entry.name);
  const latest = latestBackupName(names);
  if (!latest) return { meta: null, names };
  const parsedName = parseBackupFilename(latest);
  if (!parsedName) return { meta: null, names };
  if (meta && meta.contentKey && meta.version === parsedName.version) return { meta, names };
  try {
    const raw = await readBackupText(dir, latest);
    const document = parseBackup(raw);
    if (!document) return { meta: null, names };
    return {
      names,
      meta: {
        version: parsedName.version,
        savedAt: document.savedAt,
        contentKey: backupContentKey(document.report, document.shots),
        name: latest,
      },
    };
  } catch {
    return { meta: null, names };
  }
}

function asFallback(value: unknown): FallbackBackup | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<FallbackBackup>;
  if (typeof row.version !== "number" || !Number.isInteger(row.version) || row.version < 1)
    return null;
  if (typeof row.name !== "string" || !isDeskBackupName(row.name)) return null;
  if (typeof row.savedAt !== "string" || typeof row.contentKey !== "string" || !row.contentKey)
    return null;
  if (typeof row.raw !== "string" || !parseBackup(row.raw)) return null;
  return {
    version: row.version,
    name: row.name,
    savedAt: row.savedAt,
    contentKey: row.contentKey,
    raw: row.raw,
  };
}

export async function listFallbackBackups(): Promise<FallbackBackup[]> {
  const db = await openDb();
  try {
    const values = await new Promise<unknown[]>((resolve, reject) => {
      const request = db.transaction(COPIES, "readonly").objectStore(COPIES).getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error ?? new Error("Could not read backups."));
    });
    return values.map(asFallback).filter((row): row is FallbackBackup => Boolean(row));
  } finally {
    db.close();
  }
}

export async function loadLatestFallback(): Promise<FallbackBackup | null> {
  const copies = await listFallbackBackups();
  let best: FallbackBackup | null = null;
  for (const copy of copies) {
    if (!best || copy.version > best.version) best = copy;
  }
  return best;
}

/** Store one browser backup and drop the oldest past the cap. Does not download. */
export async function putFallbackBackup(record: FallbackBackup): Promise<void> {
  if (!parseBackup(record.raw) || !isDeskBackupName(record.name)) {
    throw new Error("Could not build the backup.");
  }
  const db = await openDb();
  try {
    const existing = await new Promise<unknown[]>((resolve, reject) => {
      const request = db.transaction(COPIES, "readonly").objectStore(COPIES).getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error ?? new Error("Could not read backups."));
    });
    const versions = existing.map(asFallback).flatMap((row) => (row ? [row.version] : []));
    versions.push(record.version);
    const drop = versionsToDrop(versions, FALLBACK_BACKUP_CAP).filter(
      (version) => version !== record.version,
    );
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COPIES, "readwrite");
      const store = tx.objectStore(COPIES);
      store.put(record, record.version);
      for (const version of drop) store.delete(version);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not store the backup."));
    });
  } finally {
    db.close();
  }
}

export async function clearFallbackBackups(): Promise<number> {
  const db = await openDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(COPIES, "readwrite");
      const store = tx.objectStore(COPIES);
      const request = store.getAllKeys();
      request.onsuccess = () => {
        store.clear();
      };
      request.onerror = () => reject(request.error ?? new Error("Could not read backups."));
      tx.oncomplete = () => resolve(request.result.length);
      tx.onerror = () => reject(tx.error ?? new Error("Could not clear backups."));
    });
  } finally {
    db.close();
  }
}
