import { useEffect, useRef, useState } from "react";
import type { ExamReport } from "@/lib/report-model";
import { formatBackupWhen, parseBackup, serialiseBackup } from "@/lib/report-backup";
import {
  DISK_AUTOSAVE_FOLDER_PLACEHOLDER,
  DISK_AUTOSAVE_INTERVAL_MS,
  diskAutosaveContentKey,
  diskAutosaveStatusText,
  diskAutosaveUnchanged,
  formatSlotSize,
  latestOccupiedSlot,
  type DiskAutosaveStatus,
} from "@/lib/report-autosave";
import { deskFetch } from "@/lib/desk-fetch";
import { putShot, type StoredShot } from "@/lib/report-shots";

const button =
  "inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40";
const input = "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none";

const EMPTY_STATUS: DiskAutosaveStatus = {
  folder: "",
  nextSlot: 1,
  slots: [],
  insideRepo: false,
  warning: "",
};

async function readError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    if (typeof parsed.error === "string" && parsed.error) return parsed.error;
  } catch {
    // Plain text from the desk guard or body reader.
  }
  return text.trim() || "The desk did not save that copy.";
}

export function ReportDiskAutosave({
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
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<DiskAutosaveStatus>(EMPTY_STATUS);
  const [nextAt, setNextAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmSlot, setConfirmSlot] = useState<number | null>(null);
  const reportRef = useRef(report);
  const shotsRef = useRef(shots);
  const shotsReadyRef = useRef(shotsReady);
  const statusRef = useRef(status);
  const lastKeyRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const saveRef = useRef<(manual: boolean) => Promise<void>>(async () => undefined);

  reportRef.current = report;
  shotsRef.current = shots;
  shotsReadyRef.current = shotsReady;
  statusRef.current = status;

  async function rememberLatestKey(next: DiskAutosaveStatus) {
    const latest = latestOccupiedSlot(next.nextSlot, next.slots);
    if (!latest) {
      lastKeyRef.current = null;
      return;
    }
    const response = await deskFetch(`/api/report-autosave?slot=${latest}`, { cache: "no-store" });
    if (!response.ok) return;
    const loaded = (await response.json()) as { backupJson?: unknown };
    const parsed = parseBackup(typeof loaded.backupJson === "string" ? loaded.backupJson : "");
    if (!parsed) return;
    lastKeyRef.current = diskAutosaveContentKey(parsed.report, parsed.shots);
  }

  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const response = await deskFetch("/api/report-autosave", { cache: "no-store" });
        if (!response.ok || gone) return;
        const next = (await response.json()) as DiskAutosaveStatus;
        if (gone) return;
        setStatus(next);
        statusRef.current = next;
        if (next.folder) setDraft(next.folder);
        const latest = latestOccupiedSlot(next.nextSlot, next.slots);
        if (!latest) {
          lastKeyRef.current = null;
          return;
        }
        const slotResponse = await deskFetch(`/api/report-autosave?slot=${latest}`, { cache: "no-store" });
        if (!slotResponse.ok || gone) return;
        const loaded = (await slotResponse.json()) as { backupJson?: unknown };
        const parsed = parseBackup(typeof loaded.backupJson === "string" ? loaded.backupJson : "");
        if (!parsed || gone) return;
        lastKeyRef.current = diskAutosaveContentKey(parsed.report, parsed.shots);
      } catch {
        // The report still works from this browser when the desk API is closed.
      }
    })();
    return () => {
      gone = true;
    };
  }, []);

  async function post(body: Record<string, unknown>): Promise<Response> {
    return deskFetch("/api/report-autosave", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function saveFolder() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await post({ action: "set-folder", folder: draft });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const next = (await response.json()) as DiskAutosaveStatus;
      setStatus(next);
      statusRef.current = next;
      setDraft(next.folder);
      await rememberLatestKey(next);
      setNotice(next.folder ? "Save folder is set." : "Disk auto-save is off.");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "The save folder could not be set.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function clearFolder() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await post({ action: "set-folder", folder: "" });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const next = (await response.json()) as DiskAutosaveStatus;
      setStatus(next);
      statusRef.current = next;
      setDraft("");
      lastKeyRef.current = null;
      setNotice("Disk auto-save is off. Copies already on disk were left in place.");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "The save folder could not be cleared.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function save(manual: boolean) {
    if (busyRef.current) return;
    if (!statusRef.current.folder) {
      if (manual) {
        setNotice("");
        setError("Set a save folder first.");
      }
      return;
    }
    if (!shotsReadyRef.current) {
      if (manual) {
        setNotice("");
        setError("Screenshots are still opening.");
      }
      return;
    }
    if (diskAutosaveUnchanged(lastKeyRef.current, reportRef.current, shotsRef.current)) {
      if (manual) {
        setError("");
        setNotice("No change since the last disk copy.");
      }
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const json = serialiseBackup(reportRef.current, shotsRef.current, 1, new Date());
      const response = await post({ action: "save", backupJson: json });
      if (!response.ok) {
        setNotice("");
        setError(await readError(response));
        return;
      }
      const next = (await response.json()) as DiskAutosaveStatus & {
        slot: number;
        filename: string;
        savedAt: string;
      };
      setStatus(next);
      statusRef.current = next;
      lastKeyRef.current = diskAutosaveContentKey(reportRef.current, shotsRef.current);
      setError("");
      if (manual) setNotice(`Saved slot #${String(next.slot).padStart(2, "0")}.`);
    } catch (err) {
      setNotice("");
      setError(err instanceof Error && err.message ? err.message : "The report copy could not be written.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  saveRef.current = save;

  useEffect(() => {
    if (!status.folder) {
      setNextAt(null);
      return;
    }
    setNextAt(Date.now() + DISK_AUTOSAVE_INTERVAL_MS);
    const id = window.setInterval(() => {
      setNextAt(Date.now() + DISK_AUTOSAVE_INTERVAL_MS);
      void saveRef.current(false);
    }, DISK_AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [status.folder]);

  async function restoreSlot(slot: number) {
    if (busyRef.current) return;
    if (confirmSlot !== slot) {
      setConfirmSlot(slot);
      setError("");
      setNotice("");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const response = await deskFetch(`/api/report-autosave?slot=${slot}`, { cache: "no-store" });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const loaded = (await response.json()) as { backupJson?: unknown };
      const parsed = parseBackup(typeof loaded.backupJson === "string" ? loaded.backupJson : "");
      if (!parsed) {
        setError("That slot is not a report backup.");
        return;
      }
      const restored = new Map<string, StoredShot>();
      for (const [id, shot] of Object.entries(parsed.shots)) {
        const stored = { dataUrl: shot.dataUrl, w: shot.w, h: shot.h };
        await putShot(id, stored);
        restored.set(id, stored);
      }
      onRestore(parsed.report, restored);
      lastKeyRef.current = diskAutosaveContentKey(parsed.report, restored);
      setConfirmSlot(null);
      setError("");
      setNotice(`Restored disk slot #${String(slot).padStart(2, "0")}.`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not restore that copy.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const lastSlot = latestOccupiedSlot(status.nextSlot, status.slots);
  const lastSavedAt = status.slots.find((item) => item.slot === lastSlot)?.savedAt ?? null;

  return (
    <section className="rounded-lg border border-border bg-bg px-3 py-3" aria-label="Disk auto-save">
      <p className="font-mono text-xs tracking-wide text-muted">DISK AUTO-SAVE (10 ROTATING COPIES)</p>
      <p className="mt-1 text-sm text-muted">
        Writes the report and its screenshots to a folder on this machine. The last 10 copies stay.
        After slot 10 the next save replaces slot 1.
      </p>
      <label className="mt-2 flex min-w-0 flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">SAVE FOLDER</span>
        <input
          className={input}
          value={draft}
          placeholder={DISK_AUTOSAVE_FOLDER_PLACEHOLDER}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => void saveFolder()} disabled={busy} className={button}>
          Save folder
        </button>
        <button
          type="button"
          onClick={() => void clearFolder()}
          disabled={busy || !status.folder}
          className={button}
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => void save(true)}
          disabled={busy || !shotsReady || !status.folder}
          className={button}
        >
          Save now
        </button>
      </div>
      {status.folder ? (
        <p className="mt-2 text-sm text-fg">
          Folder: <span className="break-all font-semibold">{status.folder}</span>
        </p>
      ) : null}
      {status.warning ? <p className="mt-1 text-sm text-fg">{status.warning}</p> : null}
      <p className="mt-2 text-sm text-fg" aria-live="polite">
        {diskAutosaveStatusText({
          folder: status.folder,
          lastSlot,
          lastSavedAt,
          nextSlot: status.nextSlot,
          nextAt,
          formatWhen: formatBackupWhen,
        })}
      </p>
      {status.slots.length ? (
        <ul className="mt-2 flex flex-col gap-1">
          {status.slots.map((item) => (
            <li
              key={item.slot}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-2 py-2"
            >
              <span className="text-sm text-fg">
                #{String(item.slot).padStart(2, "0")}
                {item.latest ? " · latest" : ""} · {formatBackupWhen(item.savedAt)} ·{" "}
                {formatSlotSize(item.sizeBytes)}
              </span>
              <button
                type="button"
                onClick={() => void restoreSlot(item.slot)}
                disabled={busy}
                className={button}
              >
                {confirmSlot === item.slot ? "Confirm restore" : "Restore"}
              </button>
            </li>
          ))}
        </ul>
      ) : status.folder ? (
        <p className="mt-2 text-xs text-muted">No copies in that folder yet.</p>
      ) : null}
      {confirmSlot !== null ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-sm text-fg">
            Replace the current report with disk slot #{String(confirmSlot).padStart(2, "0")}?
          </p>
          <button
            type="button"
            onClick={() => setConfirmSlot(null)}
            disabled={busy}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm text-dead">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm text-muted">{notice}</p> : null}
    </section>
  );
}
