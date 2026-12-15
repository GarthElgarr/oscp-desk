import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Camera, Download, ExternalLink, FolderDown } from "lucide-react";
import { ReportBackup } from "@/components/report-backup";
import {
  blankReport,
  hostLabel,
  hostStarted,
  hostTemplate,
  loadReport,
  REPORT_STORE_KEY,
  moveHost,
  reachedLabel,
  reachedWarning,
  reportFileBase,
  reportGaps,
  saveReport,
  type Access,
  type ExamReport,
  type HostReport,
} from "@/lib/report-model";
import { reportHtml } from "@/lib/report-html";
import { reportMarkdown } from "@/lib/report-md";
import { buildReportPdf } from "@/lib/report-pdf";
import { packCommands } from "@/lib/exam-rules";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { ScreenshotCrop } from "@/components/screenshot-crop";
import {
  captureScreenshot,
  screenCaptureAvailable,
  type ScreenshotCropChoice,
} from "@/lib/report-capture";
import {
  directoryPickerAvailable,
  loadShotDir,
  pickShotDirectory,
  requestShotPermission,
  saveShotDir,
  shotDirPermission,
  writeShotFile,
} from "@/lib/report-fs";
import { deleteShot, fileToShot, loadShots, putShot, shotBytes, type StoredShot } from "@/lib/report-shots";
import {
  FOLDER_PICKER_FALLBACK,
  SCREENSHOT_CROP_CANCELLED,
  captureFailureMessage,
  directoryStep,
  isUserCancel,
  shotJpegName,
  shotSaveMode,
  shotTimestamp,
} from "@/lib/report-shot-file";

const input = "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none";
const area = `${input} min-h-28 font-mono text-xs leading-relaxed`;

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

function reportHref(): string {
  if (typeof window === "undefined") return "/report";
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/report`;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

function PackChecklist({ base }: { base: string }) {
  const pack = packCommands(base);
  const [copied, setCopied] = useState("");
  function copy(text: string, id: string) {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      window.setTimeout(() => setCopied(""), 1200);
    }).catch(() => undefined);
  }
  return (
    <div className="rounded-lg border border-border bg-bg px-3 py-3 text-sm">
      <p className="font-mono text-xs tracking-wide text-muted">UPLOAD CHECK</p>
      <p className="mt-1 text-muted">{pack.note} File: {base}.pdf</p>
      <p className="mt-2 break-all font-mono text-xs">{pack.seven}</p>
      <button type="button" onClick={() => copy(pack.seven, "7z")} className="mt-1 underline">{copied === "7z" ? "Copied" : "Copy 7z"}</button>
      <p className="mt-2 break-all font-mono text-xs">{pack.md5}</p>
      <button type="button" onClick={() => copy(pack.md5, "md5")} className="mt-1 underline">{copied === "md5" ? "Copied" : "Copy md5"}</button>
    </div>
  );
}

export function ReportWriter() {
  const [report, setReport] = useState<ExamReport | null>(null);
  const [shots, setShots] = useState<Map<string, StoredShot>>(new Map());
  const [shotsReady, setShotsReady] = useState(false);
  const [openId, setOpenId] = useState<string>("standalone-1");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<"html" | "pdf" | "md" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [shotDirName, setShotDirName] = useState("");
  const [cropBitmap, setCropBitmap] = useState<ImageBitmap | null>(null);
  const [cropSession, setCropSession] = useState(0);
  const dirRef = useRef<FileSystemDirectoryHandle | null>(null);
  const cropRequest = useRef<{ resolve: (choice: ScreenshotCropChoice) => void } | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    const loaded = loadReport() ?? blankReport();
    setReport(loaded);
    setOpenId(loaded.hosts[0]?.id ?? "");
    const ids = loaded.hosts.flatMap((host) => host.shots.map((shot) => shot.id));
    void loadShots(ids)
      .then(setShots)
      .catch(() => setError("Screenshots saved in this browser could not be opened."))
      .finally(() => setShotsReady(true));
  }, []);

  // The report can be open in the desk and in its own tab. Pick up edits made in the other one,
  // so a stale copy here never writes over them.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== REPORT_STORE_KEY || event.newValue === null) return;
      const next = loadReport();
      if (!next) return;
      setReport(next);
      const ids = next.hosts.flatMap((host) => host.shots.map((shot) => shot.id));
      void loadShots(ids)
        .then((loaded) => setShots((current) => new Map([...current, ...loaded])))
        .catch(() => undefined);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!report) return;
    try {
      saveReport(report);
    } catch {
      setError("This browser could not save the report text. The last edit may be lost on refresh.");
    }
  }, [report]);

  useEffect(() => {
    let gone = false;
    void loadShotDir()
      .then((handle) => {
        if (gone || !handle) return;
        dirRef.current = handle;
        setShotDirName(handle.name);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      const pending = cropRequest.current;
      cropRequest.current = null;
      pending?.resolve({ action: "cancel" });
    };
  }, []);

  const html = useMemo(() => (report ? reportHtml(report, shots) : ""), [report, shots]);
  const gaps = report ? reportGaps(report, shotsReady ? new Set(shots.keys()) : undefined) : [];

  function patch(partial: Partial<ExamReport>) {
    setReport((current) => (current ? { ...current, ...partial } : current));
  }

  function patchHost(id: string, partial: Partial<HostReport>) {
    setReport((current) =>
      current ? { ...current, hosts: current.hosts.map((host) => (host.id === id ? { ...host, ...partial } : host)) } : current,
    );
  }

  function move(id: string, dir: -1 | 1) {
    setReport((current) => (current ? { ...current, hosts: moveHost(current.hosts, id, dir) } : current));
  }

  async function filesFor(current: ExamReport) {
    const ids = current.hosts.flatMap((host) => host.shots.map((shot) => shot.id));
    let stored = new Map<string, StoredShot>();
    try {
      stored = await loadShots(ids);
    } catch {
      stored = new Map();
    }
    const merged = new Map(stored);
    for (const id of ids) {
      const local = shots.get(id);
      if (local) merged.set(id, local);
    }
    setShots((prev) => {
      const next = new Map(prev);
      for (const [id, shot] of merged) next.set(id, shot);
      return next;
    });
    return merged;
  }

  async function addShot(hostId: string, file: File): Promise<boolean> {
    setError("");
    setNotice("");
    try {
      const shot = await fileToShot(file);
      const id = crypto.randomUUID();
      await putShot(id, shot);
      setShots((current) => new Map(current).set(id, shot));
      setReport((current) =>
        current
          ? {
              ...current,
              hosts: current.hosts.map((host) =>
                host.id === hostId ? { ...host, shots: [...host.shots, { id, caption: "" }] } : host,
              ),
            }
          : current,
      );
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that image.");
      return false;
    }
  }

  function rememberDir(handle: FileSystemDirectoryHandle) {
    dirRef.current = handle;
    setShotDirName(handle.name);
    void saveShotDir(handle).catch(() => undefined);
  }

  function takeDirectory(): Promise<FileSystemDirectoryHandle | null> {
    return pickShotDirectory()
      .then((handle) => {
        rememberDir(handle);
        return handle;
      })
      .catch((err: unknown) => {
        if (isUserCancel(err)) return null;
        throw err;
      });
  }

  async function directoryForSave(): Promise<FileSystemDirectoryHandle | null> {
    const saved = dirRef.current;
    if (!saved) return takeDirectory();
    let permission: "granted" | "denied" | "prompt" | "missing" = "missing";
    try {
      permission = await shotDirPermission(saved);
    } catch {
      permission = "missing";
    }
    const step = directoryStep(false, true, permission);
    if (step === "use") return saved;
    if (step === "request") {
      try {
        const next = await requestShotPermission(saved);
        if (next === "granted") return saved;
      } catch (err) {
        if (isUserCancel(err)) return null;
      }
    }
    return takeDirectory();
  }

  function changeFolder() {
    setError("");
    setNotice("");
    if (shotSaveMode(directoryPickerAvailable()) === "download") {
      setNotice("This browser has no folder picker. Screenshot + save downloads the JPEG instead.");
      return;
    }
    void takeDirectory()
      .then((handle) => {
        if (!handle) setError("Folder selection was cancelled.");
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not change the folder.");
      });
  }

  function chooseCrop(bitmap: ImageBitmap): Promise<ScreenshotCropChoice> {
    return new Promise((resolve) => {
      if (!aliveRef.current) {
        resolve({ action: "cancel" });
        return;
      }
      cropRequest.current = { resolve };
      setCropBitmap(bitmap);
      setCropSession((session) => session + 1);
    });
  }

  function settleCrop(choice: ScreenshotCropChoice) {
    const pending = cropRequest.current;
    if (!pending) return;
    cropRequest.current = null;
    if (choice.action !== "retake") setCropBitmap(null);
    pending.resolve(choice);
  }

  function shoot(host: HostReport, index: number, save: boolean) {
    if (!report || capturing) return;
    setError("");
    setNotice("");
    const current = report;
    const mode = save ? shotSaveMode(directoryPickerAvailable()) : null;
    const dirPromise = mode === "directory" ? directoryForSave() : null;
    setCapturing(true);
    void (async () => {
      try {
        let dir: FileSystemDirectoryHandle | null = null;
        if (dirPromise) {
          try {
            dir = await dirPromise;
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not open the screenshot folder.");
            return;
          }
          if (!dir) {
            setError("Folder selection was cancelled. No screenshot was taken.");
            return;
          }
        }
        let file: File | null;
        try {
          file = await captureScreenshot(chooseCrop);
        } catch (err) {
          setError(captureFailureMessage(err));
          return;
        }
        if (!file) {
          setError(SCREENSHOT_CROP_CANCELLED);
          return;
        }
        const added = await addShot(host.id, file);
        if (!added || !save) return;
        const name = shotJpegName(reportFileBase(current), hostLabel(host, index), shotTimestamp(new Date()));
        if (mode !== "directory" || !dir) {
          download(name, file);
          setNotice(FOLDER_PICKER_FALLBACK);
          return;
        }
        try {
          await writeShotFile(dir, name, file);
        } catch (err) {
          const detail = err instanceof Error ? err.message : "";
          setError(
            detail
              ? `The screenshot is on this host, but it was not written to the folder. ${detail}`
              : "The screenshot is on this host, but it was not written to the folder.",
          );
        }
      } finally {
        setCapturing(false);
      }
    })();
  }

  async function removeShot(hostId: string, shotId: string) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((host) =>
              host.id === hostId ? { ...host, shots: host.shots.filter((shot) => shot.id !== shotId) } : host,
            ),
          }
        : current,
    );
    setShots((current) => {
      const next = new Map(current);
      next.delete(shotId);
      return next;
    });
    await deleteShot(shotId).catch(() => undefined);
  }

  async function removeHost(id: string) {
    const host = report?.hosts.find((item) => item.id === id);
    setReport((current) => (current ? { ...current, hosts: current.hosts.filter((item) => item.id !== id) } : current));
    setConfirmId(null);
    if (!host) return;
    for (const shot of host.shots) {
      setShots((current) => {
        const next = new Map(current);
        next.delete(shot.id);
        return next;
      });
      await deleteShot(shot.id).catch(() => undefined);
    }
  }

  async function exportHtml() {
    if (!report) return;
    setBusy("html");
    setError("");
    try {
      const files = await filesFor(report);
      download(`${reportFileBase(report)}.html`, new Blob([reportHtml(report, files)], { type: "text/html" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The HTML could not be built.");
    } finally {
      setBusy(null);
    }
  }

  async function exportMarkdown() {
    if (!report) return;
    setBusy("md");
    setError("");
    try {
      download(`${reportFileBase(report)}.md`, new Blob([reportMarkdown(report)], { type: "text/markdown" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The Markdown could not be built.");
    } finally {
      setBusy(null);
    }
  }

  async function exportPdf() {
    if (!report) return;
    setBusy("pdf");
    setError("");
    try {
      const files = await filesFor(report);
      const images = new Map(
        [...files.entries()].map(([id, shot]) => [id, { jpeg: shotBytes(shot), w: shot.w, h: shot.h }] as const),
      );
      const bytes = buildReportPdf(report, images);
      const copy = new Uint8Array(bytes);
      download(`${reportFileBase(report)}.pdf`, new Blob([copy], { type: "application/pdf" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The PDF could not be built.");
    } finally {
      setBusy(null);
    }
  }

  if (!report) return null;

  return (
    <article id="panel-report" className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Report</p>
        <h2 className="text-lg font-semibold">OSCP exam report</h2>
        <p className="mt-1 text-sm text-muted">
          Same shape OffSec grades: who you are, a short summary, then each host as enumeration, initial access, privilege escalation, and proof. The PDF is the file you submit. HTML is the same document. Saved in this browser. A flag still needs one screenshot with id or whoami, the IP, and the file. Reset desk does not clear this. Reset report, on this page, does.
        </p>
      </div>
      <div className="flex flex-col gap-4 px-4 py-4">
        {gaps.length ? (
          <ul className="flex flex-col gap-1">
            {gaps.map((gap) => (
              <li key={gap.text} className={"text-sm " + (gap.level === "miss" ? "text-dead" : "text-muted")}>
                {gap.level === "miss" ? "Missing. " : "Check. "}
                {gap.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-alive">The hosts you started have a write-up, the flags you claimed, and a screenshot.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void exportPdf()} disabled={busy !== null} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40">
            <Download className="size-4" aria-hidden="true" />
            {busy === "pdf" ? "Building PDF" : "Download PDF"}
          </button>
          <button type="button" onClick={() => void exportHtml()} disabled={busy !== null} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40">
            <Download className="size-4" aria-hidden="true" />
            {busy === "html" ? "Building HTML" : "Download HTML"}
          </button>
          <button type="button" onClick={() => void exportMarkdown()} disabled={busy !== null} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40">
            <Download className="size-4" aria-hidden="true" />
            {busy === "md" ? "Building Markdown" : "Download Markdown"}
          </button>
          <a
            href={reportHref()}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Open in new tab
          </a>
          <button
            type="button"
            onClick={() => {
              if (!confirmReset || !report) {
                setConfirmReset(true);
                return;
              }
              const ids = report.hosts.flatMap((host) => host.shots.map((shot) => shot.id));
              void Promise.all(ids.map((id) => deleteShot(id).catch(() => undefined))).then(() => {
                const blank = blankReport();
                setShots(new Map());
                setReport(blank);
                setOpenId(blank.hosts[0]?.id ?? "");
                setConfirmReset(false);
              });
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-dead/40 px-3 text-sm text-dead"
          >
            {confirmReset ? "Confirm reset" : "Reset report"}
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview((value) => !value)} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
            {preview ? "Hide preview" : "Preview"}
          </button>
        </div>
        {error ? <p className="text-sm text-dead">{error}</p> : null}
        {notice ? <p className="text-sm text-muted">{notice}</p> : null}
        <ReportBackup
          report={report}
          shots={shots}
          shotsReady={shotsReady}
          onRestore={(next, nextShots) => {
            setShots(nextShots);
            setReport(next);
            setOpenId(next.hosts[0]?.id ?? "");
            setConfirmReset(false);
          }}
        />
        <PackChecklist base={reportFileBase(report)} />
        {preview ? <iframe title="Report preview" className="h-[70vh] w-full rounded-lg border border-border bg-white" srcDoc={html} /> : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="STUDENT NAME">
            <input className={input} value={report.name} onChange={(event) => patch({ name: event.target.value })} />
          </Field>
          <Field label="OSID" hint="OS-12345. The filename is built from this.">
            <input className={input} value={report.osid} onChange={(event) => patch({ osid: event.target.value })} placeholder="OS-12345" />
          </Field>
          <Field label="EMAIL">
            <input className={input} value={report.email} onChange={(event) => patch({ email: event.target.value })} />
          </Field>
          <Field label="EXAM DATE">
            <input className={input} type="date" value={report.examDate} onChange={(event) => patch({ examDate: event.target.value })} />
          </Field>
          <Field label="REPORT DATE">
            <input className={input} type="date" value={report.reportDate} onChange={(event) => patch({ reportDate: event.target.value })} />
          </Field>
        </div>

        <Field label="1. INTRODUCTION" hint="A few sentences. Do not explain what OSCP is.">
          <textarea className={area} value={report.intro} onChange={(event) => patch({ intro: event.target.value })} />
        </Field>
        <Field label="2. HIGH-LEVEL SUMMARY" hint="What fell, in plain language. The host table is added for you.">
          <textarea className={area} value={report.summary} onChange={(event) => patch({ summary: event.target.value })} placeholder="Three standalone hosts and one Active Directory set. The path that worked is in the sections below." />
        </Field>
        <Field label="3. RECOMMENDATIONS" hint="Optional overview. Each host can also carry its own fix.">
          <textarea className={area} value={report.recommendations} onChange={(event) => patch({ recommendations: event.target.value })} />
        </Field>
        <Field label="4. METHODOLOGIES" hint="How you looked, not a second copy of the exploit. Information gathering, the checks, and when you stopped.">
          <textarea className={area} value={report.methodologies} onChange={(event) => patch({ methodologies: event.target.value })} />
        </Field>
        <Field label="RAW POINTS" hint="Your tally only. OffSec scales it. The export says the number is not the published score.">
          <textarea className={area} value={report.rawPoints} onChange={(event) => patch({ rawPoints: event.target.value })} placeholder={"Standalone: 20\nActive Directory: 40\nRaw total: 60"} />
        </Field>
        <Field label="APPENDIX, OTHER CODE" hint="PoC that is not already pasted on a host. Each host's exploit code is copied into the appendix for you.">
          <textarea className={area} value={report.pocAppendix} onChange={(event) => patch({ pocAppendix: event.target.value })} />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="DOMAIN" hint="AD set only. Leave blank on a single practice box.">
            <input className={input} value={report.domain} onChange={(event) => patch({ domain: event.target.value })} placeholder="exam.local" />
          </Field>
          <Field label="STARTING CREDENTIAL" hint="The user the exam panel gave you. Not a password list.">
            <input className={input} value={report.adUser} onChange={(event) => patch({ adUser: event.target.value })} placeholder="exam.local\examuser" />
          </Field>
        </div>
        <Field label="AD CHAIN" hint="How you moved, in order. The host sections below are the detail.">
          <textarea className={area} value={report.adNarrative} onChange={(event) => patch({ adNarrative: event.target.value })} />
        </Field>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const id = crypto.randomUUID();
              setReport((current) => (current ? { ...current, hosts: [...current.hosts, hostTemplate("standalone", id)] } : current));
              setOpenId(id);
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
          >
            Add standalone
          </button>
          <button
            type="button"
            onClick={() => {
              const id = crypto.randomUUID();
              setReport((current) => (current ? { ...current, hosts: [...current.hosts, hostTemplate("ad", id)] } : current));
              setOpenId(id);
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
          >
            Add AD host
          </button>
        </div>

        {(["standalone", "ad"] as const).map((kind) => {
          const group = report.hosts.filter((host) => host.kind === kind);
          if (!group.length) return null;
          return (
            <div key={kind} className="flex flex-col gap-3">
              <p className="font-mono text-xs tracking-wide text-muted">
                {kind === "ad" ? "ACTIVE DIRECTORY HOSTS" : "STANDALONE HOSTS"}
              </p>
              {group.map((host) => {
          const index = group.indexOf(host);
          const open = openId === host.id;
          return (
            <div key={host.id} className="rounded-lg border border-border bg-bg">
              <button type="button" onClick={() => setOpenId(open ? "" : host.id)} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left">
                <span className="min-w-0">
                  <span className="font-mono text-xs text-primary">{host.kind === "ad" ? "AD" : "STANDALONE"}</span>
                  <span className="mt-0.5 block truncate text-sm font-semibold">{hostLabel(host, index)}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">{hostStarted(host) ? reachedLabel(host) : "empty"}</span>
              </button>
              {open ? (
                <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="HOSTNAME">
                      <input className={input} value={host.hostname} onChange={(event) => patchHost(host.id, { hostname: event.target.value })} />
                    </Field>
                    <Field label="IP">
                      <input className={input} value={host.ip} onChange={(event) => patchHost(host.id, { ip: event.target.value })} />
                    </Field>
                    <Field label="OS">
                      <input className={input} value={host.os} onChange={(event) => patchHost(host.id, { os: event.target.value })} placeholder="Linux or Windows" />
                    </Field>
                    <Field label="REACHED">
                      <select className={input} value={host.access} onChange={(event) => patchHost(host.id, { access: event.target.value as Access, accessSet: true })}>
                        <option value="none">Not compromised</option>
                        <option value="local">local.txt only</option>
                        <option value="full">local.txt and proof.txt</option>
                      </select>
                      {reachedWarning(host) ? <span className="text-sm text-fg">{reachedWarning(host)}</span> : null}
                    </Field>
                    <Field label="LOCAL.TXT">
                      <input className={input} value={host.localFlag} onChange={(event) => patchHost(host.id, { localFlag: event.target.value })} />
                    </Field>
                    <Field label="PROOF.TXT">
                      <input className={input} value={host.proofFlag} onChange={(event) => patchHost(host.id, { proofFlag: event.target.value })} />
                    </Field>
                  </div>
                  <Field label="SERVICE ENUMERATION" hint="The scan you ran and the ports that mattered. Not every filtered port.">
                    <textarea className={area} value={host.enumeration} onChange={(event) => patchHost(host.id, { enumeration: event.target.value })} />
                  </Field>
                  <Field label="INITIAL ACCESS" hint="What was vulnerable, the exact command, and the user you landed as.">
                    <textarea className={area} value={host.foothold} onChange={(event) => patchHost(host.id, { foothold: event.target.value })} />
                  </Field>
                  <Field label="PRIVILEGE ESCALATION" hint="The check that was alive, the command, and the privileged user. If you stopped at local.txt, say that.">
                    <textarea className={area} value={host.privesc} onChange={(event) => patchHost(host.id, { privesc: event.target.value })} />
                  </Field>
                  <Field label="FIX" hint="The one change that would have stopped this step.">
                    <textarea className={area} value={host.fix} onChange={(event) => patchHost(host.id, { fix: event.target.value })} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="VULNERABILITY NAME">
                      <input className={input} value={host.vulnName} onChange={(event) => patchHost(host.id, { vulnName: event.target.value })} />
                    </Field>
                    <Field label="SEVERITY" hint="A word is enough. Critical, high, medium, low.">
                      <input className={input} value={host.severity} onChange={(event) => patchHost(host.id, { severity: event.target.value })} />
                    </Field>
                  </div>
                  <Field label="VULNERABILITY EXPLANATION" hint="What was wrong, in one short paragraph. The command stays in initial access.">
                    <textarea className={area} value={host.vulnExplanation} onChange={(event) => patchHost(host.id, { vulnExplanation: event.target.value })} />
                  </Field>
                  <Field label="ORIGINAL EXPLOIT URL" hint="Where the public code came from. Leave blank if you wrote it.">
                    <input className={input} value={host.exploitUrl} onChange={(event) => patchHost(host.id, { exploitUrl: event.target.value })} />
                  </Field>
                  <Field label="MODIFIED EXPLOIT" hint="The code you actually ran.">
                    <textarea className={area} value={host.exploitCode} onChange={(event) => patchHost(host.id, { exploitCode: event.target.value })} />
                  </Field>
                  <Field label="WHAT CHANGED, AND WHY">
                    <textarea className={area} value={host.exploitChanges} onChange={(event) => patchHost(host.id, { exploitChanges: event.target.value })} />
                  </Field>
                  <div className="flex flex-col gap-2">
                    <span className="font-mono text-xs tracking-wide text-muted">SCREENSHOTS</span>
                    <p className="text-xs text-muted">One frame per flag: the command, id or whoami, the IP, and the flag. Do not crop the prompt. After you share a screen or window, drag a rectangle to trim desktop chrome and other windows from that frame. Screenshot + save also writes that JPEG into a folder you choose.</p>
                    {!screenCaptureAvailable() ? (
                      <p className="text-xs text-muted">Screen capture is not available in this browser. Use Add screenshot to upload an image instead.</p>
                    ) : null}
                    {host.shots.map((shot) => {
                      const file = shots.get(shot.id);
                      return (
                        <div key={shot.id} className="rounded-lg border border-border p-2">
                          {file && file.dataUrl.startsWith("data:image/jpeg;base64,") ? (
                            <img alt="" src={file.dataUrl} className="mb-2 max-h-48 max-w-full rounded" />
                          ) : (
                            <p className={"mb-2 text-sm " + (shotsReady ? "text-dead" : "text-muted")}>
                              {shotsReady ? "This image did not load." : "Opening screenshot."}
                            </p>
                          )}
                          <input
                            className={input}
                            value={shot.caption}
                            placeholder="local.txt as www-data, with id and the IP"
                            onChange={(event) =>
                              patchHost(host.id, {
                                shots: host.shots.map((item) => (item.id === shot.id ? { ...item, caption: event.target.value } : item)),
                              })
                            }
                          />
                          <button type="button" onClick={() => void removeShot(host.id, shot.id)} className="mt-2 inline-flex min-h-11 items-center text-sm text-muted">
                            Remove screenshot
                          </button>
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex min-h-11 w-fit items-center rounded-lg border border-border px-3 text-sm text-fg">
                        Add screenshot
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) void addShot(host.id, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={capturing || !screenCaptureAvailable()}
                        title={!screenCaptureAvailable() ? "Screen capture is not available in this browser" : undefined}
                        onClick={() => shoot(host, index, false)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
                      >
                        <Camera className="size-4" aria-hidden="true" />
                        Screenshot
                      </button>
                      <button
                        type="button"
                        disabled={capturing || !screenCaptureAvailable()}
                        title={!screenCaptureAvailable() ? "Screen capture is not available in this browser" : undefined}
                        onClick={() => shoot(host, index, true)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
                      >
                        <FolderDown className="size-4" aria-hidden="true" />
                        Screenshot + save
                      </button>
                      <button
                        type="button"
                        onClick={changeFolder}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted"
                      >
                        Change folder
                      </button>
                      {shotDirName ? <span className="text-xs text-muted">Folder: {shotDirName}</span> : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => move(host.id, -1)} disabled={moveHost(report.hosts, host.id, -1) === report.hosts} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40">Up</button>
                    <button type="button" onClick={() => move(host.id, 1)} disabled={moveHost(report.hosts, host.id, 1) === report.hosts} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40">Down</button>
                    <button type="button" onClick={() => setConfirmId(confirmId === host.id ? null : host.id)} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
                      {confirmId === host.id ? "Cancel" : "Remove host"}
                    </button>
                    {confirmId === host.id ? (
                      <button type="button" onClick={() => void removeHost(host.id)} className="inline-flex min-h-11 items-center rounded-lg border border-dead px-3 text-sm text-dead">
                        Confirm remove
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
              })}
            </div>
          );
        })}
      </div>
      {cropBitmap ? (
        <ScreenshotCrop
          key={cropSession}
          bitmap={cropBitmap}
          onConfirm={(rect) => settleCrop({ action: "use", rect })}
          onRetake={() => settleCrop({ action: "retake" })}
          onCancel={() => settleCrop({ action: "cancel" })}
        />
      ) : null}
    </article>
  );
}
