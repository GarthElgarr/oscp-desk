import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, FolderDown } from "lucide-react";
import type { ExamReport } from "@/lib/report-model";
import {
  BACKUP_BROWSER_HINT,
  BACKUP_FOLDER_HINT,
  BACKUP_INTERVAL_MS,
  BACKUP_PERMISSION_ERROR,
  backupStatusText,
  backupStoreMode,
  formatBackupWhen,
  planBackupWrite,
  parseBackup,
  removedBackupsMessage,
  type BackupDocument,
  type BackupMeta,
} from "@/lib/report-backup";
import {
  backupDirPermission,
  clearBackupMeta,
  clearDeskBackupFiles,
  clearFallbackBackups,
  listFallbackBackups,
  loadBackupDir,
  loadBackupMeta,
  loadLatestFallback,
  pickBackupDirectory,
  putFallbackBackup,
  requestBackupPermission,
  resolveFolderMeta,
  saveBackupDir,
  saveBackupMeta,
  writeNewBackupFile,
} from "@/lib/report-backup-store";
import { directoryPickerAvailable } from "@/lib/report-fs";
import { isUserCancel } from "@/lib/report-shot-file";
import { putShot, type StoredShot } from "@/lib/report-shots";

const button =
  "inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40";

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function restorePrompt(pending: BackupDocument): string {
  const count = Object.keys(pending.shots).length;
  const images =
    count === 0
      ? "This file has no screenshots."
      : count === 1
        ? "1 screenshot comes back too."
        : `${count} screenshots come back too.`;
  const when = formatBackupWhen(pending.savedAt);
  return `Replace the current report with backup v${pending.version}${when ? ` from ${when}` : ""}? ${images}`;
}

export function ReportBackup({
  report,
  shots,
  shotsReady,
  onRestore,
}: {
  report: ExamReport;
  shots: Map<string, StoredShot>;
  shotsReady: boolean;
  onRestore: (report: ExamReport, shots: Map<string, StoredShot>) => void;
}) {
  const mode = backupStoreMode(directoryPickerAvailable());
  const [folderName, setFolderName] = useState("");
  const [meta, setMeta] = useState<BackupMeta | null>(null);
  const [nextAt, setNextAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, setPending] = useState<BackupDocument | null>(null);
  const [needsGrant, setNeedsGrant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const dirRef = useRef<FileSystemDirectoryHandle | null>(null);
  const metaRef = useRef<BackupMeta | null>(null);
  const reportRef = useRef(report);
  const shotsRef = useRef(shots);
  const shotsReadyRef = useRef(shotsReady);
  const busyRef = useRef(false);
  const saveRef = useRef<(manual: boolean) => Promise<void>>(async () => undefined);

  reportRef.current = report;
  shotsRef.current = shots;
  shotsReadyRef.current = shotsReady;
  metaRef.current = meta;

  useEffect(() => {
    let gone = false;
    if (mode === "browser") {
      void loadLatestFallback()
        .then((latest) => {
          if (gone || !latest) return;
          const next = {
            version: latest.version,
            savedAt: latest.savedAt,
            contentKey: latest.contentKey,
            name: latest.name,
          };
          metaRef.current = next;
          setMeta(next);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!gone) setOpened(true);
        });
      return () => {
        gone = true;
      };
    }
    void loadBackupDir()
      .then(async (handle) => {
        if (gone || !handle) return;
        dirRef.current = handle;
        setFolderName(handle.name);
        let permission: PermissionState | "missing" = "missing";
        try {
          permission = await backupDirPermission(handle);
        } catch {
          permission = "missing";
        }
        if (gone) return;
        const stored = await loadBackupMeta().catch(() => null);
        if (permission !== "granted") {
          setNeedsGrant(true);
          setError(BACKUP_PERMISSION_ERROR);
          if (stored) {
            metaRef.current = stored;
            setMeta(stored);
          }
          return;
        }
        const resolved = await resolveFolderMeta(handle, stored);
        if (gone) return;
        metaRef.current = resolved.meta;
        setMeta(resolved.meta);
        if (resolved.meta) await saveBackupMeta(resolved.meta);
        else await clearBackupMeta();
      })
      .catch(() => undefined)
      .finally(() => {
        if (!gone) setOpened(true);
      });
    return () => {
      gone = true;
    };
  }, [mode]);

  async function rememberMeta(next: BackupMeta | null) {
    metaRef.current = next;
    setMeta(next);
    if (next) await saveBackupMeta(next);
    else await clearBackupMeta();
  }

  async function saveFolder(manual: boolean) {
    const dir = dirRef.current;
    if (!dir) {
      if (manual) {
        setNotice("");
        setError(opened ? "Pick a backup folder first." : "The backup folder is still opening.");
      }
      return;
    }
    let permission: PermissionState | "missing" = "missing";
    try {
      permission = await backupDirPermission(dir);
    } catch {
      permission = "missing";
    }
    if (permission !== "granted" && manual) {
      try {
        permission = await requestBackupPermission(dir);
      } catch (err) {
        if (isUserCancel(err)) {
          setNeedsGrant(true);
          setNotice("");
          setError(BACKUP_PERMISSION_ERROR);
          return;
        }
        throw err;
      }
    }
    if (permission !== "granted") {
      setNeedsGrant(true);
      setNotice("");
      setError(BACKUP_PERMISSION_ERROR);
      return;
    }
    setNeedsGrant(false);
    const resolved = await resolveFolderMeta(dir, metaRef.current);
    if (resolved.meta) await rememberMeta(resolved.meta);
    const plan = planBackupWrite({
      names: resolved.names,
      previousKey: resolved.meta?.contentKey ?? null,
      previousVersion: resolved.meta?.version ?? null,
      report: reportRef.current,
      shots: shotsRef.current,
      now: new Date(),
    });
    if (plan.action === "skip") {
      if (manual) {
        setError("");
        setNotice(`No change since backup v${plan.version}.`);
      } else {
        setError((current) => (current === BACKUP_PERMISSION_ERROR ? "" : current));
      }
      return;
    }
    await writeNewBackupFile(dir, plan.name, plan.json);
    await rememberMeta({
      version: plan.version,
      savedAt: plan.savedAt,
      contentKey: plan.contentKey,
      name: plan.name,
    });
    setError("");
    if (manual) setNotice(`Saved backup v${plan.version}.`);
  }

  async function saveBrowser(manual: boolean) {
    // Kept in this browser. A timer must not start a download.
    const copies = await listFallbackBackups();
    let previous: BackupMeta | null = null;
    for (const copy of copies) {
      if (!previous || copy.version > previous.version) {
        previous = {
          version: copy.version,
          savedAt: copy.savedAt,
          contentKey: copy.contentKey,
          name: copy.name,
        };
      }
    }
    const plan = planBackupWrite({
      names: copies.map((copy) => copy.name),
      previousKey: previous?.contentKey ?? null,
      previousVersion: previous?.version ?? null,
      report: reportRef.current,
      shots: shotsRef.current,
      now: new Date(),
    });
    if (plan.action === "skip") {
      if (previous) await rememberMeta(previous);
      if (manual) {
        setError("");
        setNotice(`No change since backup v${plan.version}.`);
      }
      return;
    }
    await putFallbackBackup({
      version: plan.version,
      name: plan.name,
      savedAt: plan.savedAt,
      contentKey: plan.contentKey,
      raw: plan.json,
    });
    await rememberMeta({
      version: plan.version,
      savedAt: plan.savedAt,
      contentKey: plan.contentKey,
      name: plan.name,
    });
    setError("");
    if (manual) setNotice(`Saved backup v${plan.version}.`);
  }

  async function save(manual: boolean) {
    if (busyRef.current) return;
    if (!shotsReadyRef.current) {
      if (manual) {
        setNotice("");
        setError("Screenshots are still opening.");
      }
      return;
    }
    busyRef.current = true;
    setBusy(true);
    if (manual) setConfirmClear(false);
    try {
      if (mode === "browser") await saveBrowser(manual);
      else await saveFolder(manual);
    } catch (err) {
      setNotice("");
      setError(err instanceof Error && err.message ? err.message : "Could not save the backup.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  saveRef.current = save;

  useEffect(() => {
    setNextAt(Date.now() + BACKUP_INTERVAL_MS);
    const id = window.setInterval(() => {
      setNextAt(Date.now() + BACKUP_INTERVAL_MS);
      void saveRef.current(false);
    }, BACKUP_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  async function pickFolder() {
    setConfirmClear(false);
    setNotice("");
    setError("");
    try {
      const handle = await pickBackupDirectory();
      dirRef.current = handle;
      setFolderName(handle.name);
      setNeedsGrant(false);
      try {
        await saveBackupDir(handle);
      } catch {
        setError(
          "This browser could not remember the backup folder. It will work until you reload.",
        );
      }
      const resolved = await resolveFolderMeta(handle, null);
      await rememberMeta(resolved.meta);
    } catch (err) {
      if (isUserCancel(err)) {
        setError("Folder selection was cancelled.");
        return;
      }
      setError(err instanceof Error && err.message ? err.message : "Could not open that folder.");
    }
  }

  async function grant() {
    const dir = dirRef.current;
    if (!dir || busyRef.current) return;
    setConfirmClear(false);
    busyRef.current = true;
    setBusy(true);
    try {
      const next = await requestBackupPermission(dir);
      if (next !== "granted") {
        setNeedsGrant(true);
        setNotice("");
        setError(BACKUP_PERMISSION_ERROR);
        return;
      }
      setNeedsGrant(false);
      setFolderName(dir.name);
      const resolved = await resolveFolderMeta(dir, metaRef.current);
      await rememberMeta(resolved.meta);
      setError("");
      setNotice("Backup folder access is back.");
    } catch (err) {
      setNeedsGrant(true);
      setNotice("");
      setError(
        isUserCancel(err)
          ? BACKUP_PERMISSION_ERROR
          : err instanceof Error && err.message
            ? err.message
            : BACKUP_PERMISSION_ERROR,
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function clearBackups() {
    if (mode === "folder" && !dirRef.current) {
      setConfirmClear(false);
      setNotice("");
      setError("Pick a backup folder first.");
      return;
    }
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    void runClear();
  }

  async function runClear() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (mode === "browser") {
        const removed = await clearFallbackBackups();
        await rememberMeta(null);
        setError("");
        setNotice(removedBackupsMessage(removed, 0));
        return;
      }
      const dir = dirRef.current;
      if (!dir) {
        setError("Pick a backup folder first.");
        return;
      }
      let permission: PermissionState | "missing" = "missing";
      try {
        permission = await backupDirPermission(dir);
      } catch {
        permission = "missing";
      }
      if (permission !== "granted") {
        try {
          permission = await requestBackupPermission(dir);
        } catch (err) {
          if (isUserCancel(err)) {
            setNeedsGrant(true);
            setNotice("");
            setError(BACKUP_PERMISSION_ERROR);
            return;
          }
          throw err;
        }
      }
      if (permission !== "granted") {
        setNeedsGrant(true);
        setNotice("");
        setError(BACKUP_PERMISSION_ERROR);
        return;
      }
      setNeedsGrant(false);
      const result = await clearDeskBackupFiles(dir);
      await rememberMeta(null);
      setError("");
      setNotice(removedBackupsMessage(result.removed, result.failed));
    } catch (err) {
      setNotice("");
      setError(err instanceof Error && err.message ? err.message : "Could not clear backups.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function downloadLatest() {
    try {
      const copies = await listFallbackBackups();
      let latest: (typeof copies)[number] | null = null;
      for (const copy of copies) {
        if (!latest || copy.version > latest.version) latest = copy;
      }
      if (!latest) {
        setNotice("");
        setError("No backup to download yet.");
        return;
      }
      download(latest.name, new Blob([latest.raw], { type: "application/json" }));
      setError("");
      setNotice(`Downloaded backup v${latest.version}.`);
    } catch (err) {
      setNotice("");
      setError(
        err instanceof Error && err.message ? err.message : "Could not download the backup.",
      );
    }
  }

  function onRestoreFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setConfirmClear(false);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseBackup(typeof reader.result === "string" ? reader.result : "");
      if (!parsed) {
        setPending(null);
        setNotice("");
        setError("That file is not a report backup.");
        return;
      }
      setError("");
      setNotice("");
      setPending(parsed);
    };
    reader.onerror = () => {
      setNotice("");
      setError("Could not read that file.");
    };
    reader.readAsText(file);
  }

  async function confirmRestore() {
    if (!pending || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const restored = new Map<string, StoredShot>();
      for (const [id, shot] of Object.entries(pending.shots)) {
        const stored = { dataUrl: shot.dataUrl, w: shot.w, h: shot.h };
        await putShot(id, stored);
        restored.set(id, stored);
      }
      onRestore(pending.report, restored);
      setPending(null);
      setError("");
      setNotice(`Restored backup v${pending.version}.`);
    } catch (err) {
      setNotice("");
      setError(
        err instanceof Error && err.message ? err.message : "Could not restore that backup.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-bg px-3 py-3" aria-label="Backup">
      <p className="font-mono text-xs tracking-wide text-muted">BACKUP</p>
      <p className="mt-1 text-sm text-muted">
        A copy of the report and its screenshots, kept on this machine.
      </p>
      {mode === "folder" && folderName ? (
        <div className="mt-2">
          <p className="text-sm text-fg">
            Folder: <span className="font-semibold">{folderName}</span>
          </p>
          <p className="text-xs text-muted">{BACKUP_FOLDER_HINT}</p>
        </div>
      ) : null}
      {mode === "browser" ? <p className="mt-2 text-xs text-muted">{BACKUP_BROWSER_HINT}</p> : null}
      <p className="mt-2 text-sm text-fg" aria-live="polite">
        {backupStatusText(meta, nextAt)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {mode === "folder" ? (
          <button
            type="button"
            onClick={() => void pickFolder()}
            disabled={busy}
            className={button}
          >
            <FolderDown className="size-4" aria-hidden="true" />
            {folderName ? "Change folder" : "Pick backup folder"}
          </button>
        ) : null}
        {needsGrant ? (
          <button type="button" onClick={() => void grant()} disabled={busy} className={button}>
            Grant access
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void save(true)}
          disabled={busy || !shotsReady}
          title={shotsReady ? undefined : "Screenshots are still opening."}
          className={button}
        >
          Save backup now
        </button>
        {mode === "browser" ? (
          <button
            type="button"
            onClick={() => void downloadLatest()}
            disabled={busy}
            className={button}
          >
            <Download className="size-4" aria-hidden="true" />
            Download backup
          </button>
        ) : null}
        <button
          type="button"
          onClick={clearBackups}
          disabled={busy}
          className="inline-flex min-h-11 items-center rounded-lg border border-dead/40 px-3 text-sm text-dead disabled:opacity-40"
        >
          {confirmClear ? "Confirm clear" : "Clear backups"}
        </button>
        <label className={busy ? `${button} pointer-events-none opacity-40` : button}>
          Restore from backup
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={onRestoreFile}
            disabled={busy}
          />
        </label>
      </div>
      {pending ? (
        <div className="mt-2 rounded-lg border border-border px-3 py-3">
          <p className="text-sm text-fg">{restorePrompt(pending)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void confirmRestore()}
              disabled={busy}
              className={button}
            >
              Confirm restore
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm text-dead">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm text-muted">{notice}</p> : null}
    </section>
  );
}
