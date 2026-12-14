import { isDirectoryHandle } from "./report-shot-file.ts";

export const SHOT_DIR_DB = "oscp-report-fs";
export const SHOT_DIR_STORE = "handles";
export const SHOT_DIR_KEY = "shotDir";

const READWRITE = { mode: "readwrite" as const };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser cannot store the screenshot folder."));
      return;
    }
    const request = indexedDB.open(SHOT_DIR_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SHOT_DIR_STORE)) request.result.createObjectStore(SHOT_DIR_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the screenshot folder store."));
  });
}

export async function loadShotDir(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction(SHOT_DIR_STORE, "readonly").objectStore(SHOT_DIR_STORE).get(SHOT_DIR_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not read the screenshot folder."));
    });
    return isDirectoryHandle(value) ? value : null;
  } finally {
    db.close();
  }
}

export async function saveShotDir(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHOT_DIR_STORE, "readwrite");
      tx.objectStore(SHOT_DIR_STORE).put(handle, SHOT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not remember the screenshot folder."));
    });
  } finally {
    db.close();
  }
}

export function directoryPickerAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

export function pickShotDirectory(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ id: "oscp-report-shots", mode: "readwrite" });
}

export function shotDirPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  return handle.queryPermission(READWRITE);
}

export function requestShotPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  return handle.requestPermission(READWRITE);
}

export async function writeShotFile(dir: FileSystemDirectoryHandle, name: string, data: Blob): Promise<void> {
  const handle = await dir.getFileHandle(name, { create: true });
  const stream = await handle.createWritable();
  try {
    await stream.write(data);
  } finally {
    await stream.close();
  }
}
