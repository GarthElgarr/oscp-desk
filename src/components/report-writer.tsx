import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Camera, Download, ExternalLink, FolderDown, Package } from "lucide-react";
import { ReportBackup } from "@/components/report-backup";
import { ReportDiskAutosave } from "@/components/report-disk-autosave";
import {
  ReportCountsLine,
  ReportFlagChecklist,
  SubmissionZipNote,
} from "@/components/report-submission-panel";
import { REPORT_THEMES, resolveTheme } from "@/lib/report-theme";
import {
  addShotMeta,
  addStep,
  blankReport,
  figureMap,
  hostLabel,
  hostShotList,
  hostStarted,
  hostTemplate,
  loadReport,
  httpUrl,
  isPhaseKey,
  moveBlock,
  moveBlockToStep,
  moveHost,
  moveShots,
  moveStep,
  moveStepToPhase,
  phaseSteps,
  removeHost as withoutHost,
  stepBlocks,
  stepShotMetas,
  withStepBlocks,
  REPORT_EXTERNAL_EVENT,
  REPORT_STORE_KEY,
  reachedLabel,
  reachedWarning,
  removeShotMeta,
  removeStep,
  reportFileBase,
  reportGaps,
  saveReport,
  updateShotCaption,
  withPhaseSteps,
  type Access,
  type ExamReport,
  type HostReport,
  type PhaseKey,
  type ShotMeta,
  type ShotTarget,
  type StepBlock,
  type WalkStep,
} from "@/lib/report-model";
import { reportHtml } from "@/lib/report-html";
import { reportMarkdown } from "@/lib/report-md";
import { buildReportPdf } from "@/lib/report-pdf";
import { reportCounts, submissionManifest, submissionReadme } from "@/lib/report-submission";
import { buildZip, type ZipEntry } from "@/lib/zip-store";
import { TERM_HINT, wrapTermSelection } from "@/lib/report-term";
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
import {
  deleteShot,
  fileToShot,
  loadShots,
  putShot,
  shotBytes,
  type StoredShot,
} from "@/lib/report-shots";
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
const stepArea = `${input} min-h-20 font-mono text-xs leading-relaxed`;
const moveSelect =
  "h-11 w-[7.75rem] shrink-0 rounded-lg border border-border bg-bg px-2 text-sm text-muted";

const PHASE_MENU: { phase: PhaseKey; label: string }[] = [
  { phase: "enumeration", label: "Enumeration" },
  { phase: "foothold", label: "Initial Access" },
  { phase: "privesc", label: "Privilege Escalation" },
];

type PhaseMenu = { phase: PhaseKey; label: string; steps: WalkStep[] }[];

function phaseMenu(host: HostReport): PhaseMenu {
  return PHASE_MENU.map((item) => ({ ...item, steps: phaseSteps(host, item.phase) }));
}

function encodeDest(phase: PhaseKey, stepId: string): string {
  return `${phase}\t${stepId}`;
}

function decodeDest(value: string): { phase: PhaseKey; stepId: string } | null {
  const split = value.indexOf("\t");
  if (split < 0) return null;
  const phase = value.slice(0, split);
  if (!isPhaseKey(phase)) return null;
  return { phase, stepId: value.slice(split + 1) };
}

function MoveSelect({
  label,
  onValue,
  children,
}: {
  label: string;
  onValue: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      aria-label={label}
      className={moveSelect}
      value=""
      onChange={(event) => {
        const value = event.target.value;
        if (value) onValue(value);
      }}
    >
      <option value="">Move to…</option>
      {children}
    </select>
  );
}

function TextTermField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const selection = useRef({ start: 0, end: 0 });
  const pending = useRef<{ start: number; end: number } | null>(null);

  function remember() {
    const el = areaRef.current;
    if (!el) return;
    selection.current = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
  }

  function applyWrap() {
    const el = areaRef.current;
    const live = Boolean(el && document.activeElement === el);
    const start = live ? (el?.selectionStart ?? 0) : selection.current.start;
    const end = live ? (el?.selectionEnd ?? 0) : selection.current.end;
    const next = wrapTermSelection(value, start, end);
    pending.current = { start: next.start, end: next.end };
    onChange(next.text);
  }

  useEffect(() => {
    const sel = pending.current;
    const el = areaRef.current;
    if (!sel || !el) return;
    pending.current = null;
    el.focus();
    el.setSelectionRange(sel.start, sel.end);
    selection.current = sel;
  }, [value]);

  return (
    <div className="flex flex-col gap-2">
      <div>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={applyWrap}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
        >
          Terminal
        </button>
      </div>
      <textarea
        ref={areaRef}
        className={stepArea}
        value={value}
        placeholder="What you ran, what came back, and which user you were."
        onSelect={remember}
        onKeyUp={remember}
        onClick={remember}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="text-xs text-muted">{TERM_HINT}</p>
    </div>
  );
}

function reportShotIds(current: ExamReport): string[] {
  return current.hosts.flatMap((host) => hostShotList(host).map((shot) => shot.id));
}

function assetIds(current: ExamReport): string[] {
  const ids = reportShotIds(current);
  if (current.logoId && !ids.includes(current.logoId)) ids.push(current.logoId);
  return ids;
}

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
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(id);
        window.setTimeout(() => setCopied(""), 1200);
      })
      .catch(() => undefined);
  }
  return (
    <div className="rounded-lg border border-border bg-bg px-3 py-3 text-sm">
      <p className="font-mono text-xs tracking-wide text-muted">UPLOAD CHECK</p>
      <p className="mt-1 text-muted">
        {pack.note} File: {base}.pdf
      </p>
      <p className="mt-2 break-all font-mono text-xs">{pack.seven}</p>
      <button type="button" onClick={() => copy(pack.seven, "7z")} className="mt-1 underline">
        {copied === "7z" ? "Copied" : "Copy 7z"}
      </button>
      <p className="mt-2 break-all font-mono text-xs">{pack.md5}</p>
      <button type="button" onClick={() => copy(pack.md5, "md5")} className="mt-1 underline">
        {copied === "md5" ? "Copied" : "Copy md5"}
      </button>
    </div>
  );
}

function EvidenceActions({
  capturing,
  onFile,
  onCapture,
  onCaptureSave,
}: {
  capturing: boolean;
  onFile: (file: File) => void;
  onCapture: () => void;
  onCaptureSave: () => void;
}) {
  const canCapture = screenCaptureAvailable();
  const title = canCapture ? undefined : "Screen capture is not available in this browser";
  return (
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
            if (file) onFile(file);
          }}
        />
      </label>
      <button
        type="button"
        disabled={capturing || !canCapture}
        title={title}
        onClick={onCapture}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
      >
        <Camera className="size-4" aria-hidden="true" />
        Screenshot
      </button>
      <button
        type="button"
        disabled={capturing || !canCapture}
        title={title}
        onClick={onCaptureSave}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
      >
        <FolderDown className="size-4" aria-hidden="true" />
        Screenshot + save
      </button>
    </div>
  );
}

function ShotCards({
  list,
  files,
  shotsReady,
  figures,
  onCaption,
  onRemove,
  onMove,
  canMove,
  bare = false,
}: {
  list: ShotMeta[];
  files: Map<string, StoredShot>;
  shotsReady: boolean;
  figures: Map<string, number>;
  onCaption: (shotId: string, caption: string) => void;
  onRemove: (shotId: string) => void;
  onMove: (shotId: string, dir: -1 | 1) => void;
  canMove: (shotId: string, dir: -1 | 1) => boolean;
  bare?: boolean;
}) {
  return (
    <>
      {list.map((shot) => {
        const file = files.get(shot.id);
        const figure = figures.get(shot.id);
        return (
          <div key={shot.id} className="rounded-lg border border-border p-2">
            <p className="mb-2 font-mono text-xs tracking-wide text-muted">
              {figure ? `Figure ${figure}` : "Figure"}
            </p>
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
              onChange={(event) => onCaption(shot.id, event.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onMove(shot.id, -1)}
                disabled={!canMove(shot.id, -1)}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
              >
                Up
              </button>
              <button
                type="button"
                onClick={() => onMove(shot.id, 1)}
                disabled={!canMove(shot.id, 1)}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
              >
                Down
              </button>
              {bare ? null : (
                <button
                  type="button"
                  onClick={() => onRemove(shot.id)}
                  className="inline-flex min-h-11 items-center text-sm text-muted"
                >
                  Remove screenshot
                </button>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}

function PhaseWalk({
  label,
  hint,
  phase,
  menu,
  intro,
  steps,
  capturing,
  files,
  shotsReady,
  figures,
  onIntro,
  onAdd,
  onCommit,
  onMove,
  onMoveToPhase,
  onMoveBlockTo,
  onRemove,
  onFile,
  onCapture,
  onCaption,
  onRemoveShot,
}: {
  label: string;
  hint: string;
  phase: PhaseKey;
  menu: PhaseMenu;
  intro: string;
  steps: WalkStep[];
  capturing: boolean;
  files: Map<string, StoredShot>;
  shotsReady: boolean;
  figures: Map<string, number>;
  onIntro: (value: string) => void;
  onAdd: () => void;
  onCommit: (stepId: string, blocks: StepBlock[]) => void;
  onMove: (stepId: string, dir: -1 | 1) => void;
  onMoveToPhase: (stepId: string, toPhase: PhaseKey) => void;
  onMoveBlockTo: (stepId: string, blockId: string, to: { phase: PhaseKey; stepId: string }) => void;
  onRemove: (stepId: string) => void;
  onFile: (stepId: string, file: File) => void;
  onCapture: (stepId: string, save: boolean) => void;
  onCaption: (shotId: string, caption: string) => void;
  onRemoveShot: (shotId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Field label={label} hint={hint}>
        <textarea
          className={area}
          value={intro}
          onChange={(event) => onIntro(event.target.value)}
        />
      </Field>
      {steps.map((step, index) => {
        const blocks = step.blocks ?? stepBlocks(step);
        const commit = (next: StepBlock[]) => onCommit(step.id, next);
        return (
          <div key={step.id} className="flex flex-col gap-2 rounded-lg border border-border p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs tracking-wide text-muted">STEP {index + 1}</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onMove(step.id, -1)}
                  disabled={moveStep(steps, step.id, -1) === steps}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                >
                  Up
                </button>
                <button
                  type="button"
                  onClick={() => onMove(step.id, 1)}
                  disabled={moveStep(steps, step.id, 1) === steps}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                >
                  Down
                </button>
                <MoveSelect
                  label={`Move step ${index + 1} to another phase`}
                  onValue={(value) => {
                    if (isPhaseKey(value)) onMoveToPhase(step.id, value);
                  }}
                >
                  {menu
                    .filter((item) => item.phase !== phase)
                    .map((item) => (
                      <option key={item.phase} value={item.phase}>
                        {item.label}
                      </option>
                    ))}
                </MoveSelect>
                <button
                  type="button"
                  onClick={() => onRemove(step.id)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                >
                  Remove step
                </button>
              </div>
            </div>
            {blocks.map((block) => (
              <div
                key={block.id}
                className="flex flex-col gap-2 rounded-lg border border-border p-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs tracking-wide text-muted">
                    {block.kind === "text"
                      ? "TEXT"
                      : block.kind === "code"
                        ? "CODE"
                        : block.kind === "shot"
                          ? "SCREENSHOT"
                          : "REFERENCE"}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => commit(moveBlock(blocks, block.id, -1))}
                      disabled={moveBlock(blocks, block.id, -1) === blocks}
                      className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      onClick={() => commit(moveBlock(blocks, block.id, 1))}
                      disabled={moveBlock(blocks, block.id, 1) === blocks}
                      className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                    >
                      Down
                    </button>
                    <MoveSelect
                      label={`Move ${
                        block.kind === "text"
                          ? "text"
                          : block.kind === "code"
                            ? "code"
                            : block.kind === "shot"
                              ? "screenshot"
                              : "reference"
                      } in step ${index + 1} to another step`}
                      onValue={(value) => {
                        const dest = decodeDest(value);
                        if (dest) onMoveBlockTo(step.id, block.id, dest);
                      }}
                    >
                      {menu.map((item) => (
                        <optgroup key={item.phase} label={item.label}>
                          {item.steps.map((target, targetIndex) =>
                            item.phase === phase && target.id === step.id ? null : (
                              <option key={target.id} value={encodeDest(item.phase, target.id)}>
                                {`Step ${targetIndex + 1}`}
                              </option>
                            ),
                          )}
                          <option value={encodeDest(item.phase, "")}>New step</option>
                        </optgroup>
                      ))}
                    </MoveSelect>
                    <button
                      type="button"
                      onClick={() => {
                        if (block.kind === "shot") onRemoveShot(block.shotId);
                        else commit(blocks.filter((item) => item.id !== block.id));
                      }}
                      className="inline-flex min-h-11 items-center text-sm text-muted"
                    >
                      {block.kind === "shot" ? "Remove screenshot" : "Remove"}
                    </button>
                  </div>
                </div>
                {block.kind === "text" ? (
                  <TextTermField
                    value={block.text}
                    onChange={(text) =>
                      commit(
                        blocks.map((item) =>
                          item.id === block.id && item.kind === "text" ? { ...item, text } : item,
                        ),
                      )
                    }
                  />
                ) : null}
                {block.kind === "code" ? (
                  <>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        className={input}
                        value={block.label}
                        placeholder="exploit.py"
                        onChange={(event) =>
                          commit(
                            blocks.map((item) =>
                              item.id === block.id && item.kind === "code"
                                ? { ...item, label: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                      <input
                        className={input}
                        value={block.language}
                        placeholder="bash"
                        onChange={(event) =>
                          commit(
                            blocks.map((item) =>
                              item.id === block.id && item.kind === "code"
                                ? { ...item, language: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <textarea
                      className={stepArea}
                      value={block.code}
                      placeholder="The command or the code you ran."
                      onChange={(event) =>
                        commit(
                          blocks.map((item) =>
                            item.id === block.id && item.kind === "code"
                              ? { ...item, code: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </>
                ) : null}
                {block.kind === "shot" ? (
                  <ShotCards
                    bare
                    list={[{ id: block.shotId, caption: block.caption }]}
                    files={files}
                    shotsReady={shotsReady}
                    figures={figures}
                    onCaption={onCaption}
                    onRemove={onRemoveShot}
                    onMove={(_shotId, dir) => commit(moveBlock(blocks, block.id, dir))}
                    canMove={(_shotId, dir) => moveBlock(blocks, block.id, dir) !== blocks}
                  />
                ) : null}
                {block.kind === "link" ? (
                  <>
                    <input
                      className={input}
                      value={block.title}
                      placeholder="GTFOBins, sudo"
                      onChange={(event) =>
                        commit(
                          blocks.map((item) =>
                            item.id === block.id && item.kind === "link"
                              ? { ...item, title: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <input
                      className={input}
                      value={block.url}
                      placeholder="https://"
                      onChange={(event) =>
                        commit(
                          blocks.map((item) =>
                            item.id === block.id && item.kind === "link"
                              ? { ...item, url: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    {block.url.trim() && !httpUrl(block.url) ? (
                      <span className="text-xs text-muted">Use an http or https link.</span>
                    ) : null}
                  </>
                ) : null}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  commit([...blocks, { id: crypto.randomUUID(), kind: "text", text: "" }])
                }
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
              >
                Add text
              </button>
              <button
                type="button"
                onClick={() =>
                  commit([
                    ...blocks,
                    { id: crypto.randomUUID(), kind: "code", label: "", language: "", code: "" },
                  ])
                }
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
              >
                Add code block
              </button>
              <button
                type="button"
                onClick={() =>
                  commit([...blocks, { id: crypto.randomUUID(), kind: "link", title: "", url: "" }])
                }
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
              >
                Add reference
              </button>
            </div>
            <EvidenceActions
              capturing={capturing}
              onFile={(file) => onFile(step.id, file)}
              onCapture={() => onCapture(step.id, false)}
              onCaptureSave={() => onCapture(step.id, true)}
            />
          </div>
        );
      })}
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex min-h-11 w-fit items-center rounded-lg border border-border px-3 text-sm text-fg"
      >
        Add step
      </button>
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
  const [busy, setBusy] = useState<"html" | "pdf" | "md" | "zip" | null>(null);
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
    const ids = assetIds(loaded);
    void loadShots(ids)
      .then(setShots)
      .catch(() => setError("Screenshots saved in this browser could not be opened."))
      .finally(() => setShotsReady(true));
  }, []);

  // The report can be open in the desk and in its own tab. Pick up edits made in the other one,
  // so a stale copy here never writes over them. Send to report writes from this same tab.
  useEffect(() => {
    function apply(next: ExamReport) {
      setReport(next);
      const ids = assetIds(next);
      void loadShots(ids)
        .then((loaded) => setShots((current) => new Map([...current, ...loaded])))
        .catch(() => undefined);
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== REPORT_STORE_KEY || event.newValue === null) return;
      const next = loadReport();
      if (next) apply(next);
    }
    function onExternal() {
      const next = loadReport();
      if (next) apply(next);
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(REPORT_EXTERNAL_EVENT, onExternal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(REPORT_EXTERNAL_EVENT, onExternal);
    };
  }, []);

  useEffect(() => {
    if (!report) return;
    try {
      saveReport(report);
    } catch {
      setError(
        "This browser could not save the report text. The last edit may be lost on refresh.",
      );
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
  const figures = useMemo(() => (report ? figureMap(report) : new Map<string, number>()), [report]);
  const gaps = report ? reportGaps(report, shotsReady ? new Set(shots.keys()) : undefined) : [];

  function patch(partial: Partial<ExamReport>) {
    setReport((current) => (current ? { ...current, ...partial } : current));
  }

  function patchHost(id: string, partial: Partial<HostReport>) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((host) => (host.id === id ? { ...host, ...partial } : host)),
          }
        : current,
    );
  }

  function move(id: string, dir: -1 | 1) {
    setReport((current) =>
      current ? { ...current, hosts: moveHost(current.hosts, id, dir) } : current,
    );
  }

  function editSteps(hostId: string, phase: PhaseKey, next: (steps: WalkStep[]) => WalkStep[]) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((item) =>
              item.id === hostId
                ? withPhaseSteps(item, phase, next(phaseSteps(item, phase)))
                : item,
            ),
          }
        : current,
    );
  }

  function relocateStep(hostId: string, fromPhase: PhaseKey, stepId: string, toPhase: PhaseKey) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((item) =>
              item.id === hostId ? moveStepToPhase(item, fromPhase, stepId, toPhase) : item,
            ),
          }
        : current,
    );
  }

  function relocateBlock(
    hostId: string,
    fromPhase: PhaseKey,
    stepId: string,
    blockId: string,
    to: { phase: PhaseKey; stepId: string },
  ) {
    const create = to.stepId.length === 0;
    const destId = create ? crypto.randomUUID() : to.stepId;
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((item) =>
              item.id === hostId
                ? moveBlockToStep(item, { phase: fromPhase, stepId }, blockId, {
                    phase: to.phase,
                    stepId: destId,
                    create,
                  })
                : item,
            ),
          }
        : current,
    );
  }

  function dropStep(host: HostReport, phase: PhaseKey, stepId: string) {
    const step = phaseSteps(host, phase).find((item) => item.id === stepId);
    editSteps(host.id, phase, (steps) => removeStep(steps, stepId));
    if (!step) return;
    for (const shot of stepShotMetas(step)) {
      setShots((current) => {
        const next = new Map(current);
        next.delete(shot.id);
        return next;
      });
      void deleteShot(shot.id).catch(() => undefined);
    }
  }

  function captionShot(hostId: string, shotId: string, caption: string) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((item) =>
              item.id === hostId ? updateShotCaption(item, shotId, caption) : item,
            ),
          }
        : current,
    );
  }

  async function filesFor(current: ExamReport) {
    const ids = assetIds(current);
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

  async function addShot(hostId: string, target: ShotTarget, file: File): Promise<boolean> {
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
              hosts: current.hosts.map((item) =>
                item.id === hostId ? addShotMeta(item, target, { id, caption: "" }) : item,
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

  function shoot(host: HostReport, index: number, save: boolean, target: ShotTarget) {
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
        const added = await addShot(host.id, target, file);
        if (!added || !save) return;
        const name = shotJpegName(
          reportFileBase(current),
          hostLabel(host, index),
          shotTimestamp(new Date()),
        );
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
            hosts: current.hosts.map((item) =>
              item.id === hostId ? removeShotMeta(item, shotId) : item,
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

  function moveProof(hostId: string, shotId: string, dir: -1 | 1) {
    setReport((current) =>
      current
        ? {
            ...current,
            hosts: current.hosts.map((item) =>
              item.id === hostId ? { ...item, shots: moveShots(item.shots, shotId, dir) } : item,
            ),
          }
        : current,
    );
  }

  async function setLogo(file: File) {
    setError("");
    setNotice("");
    try {
      const shot = await fileToShot(file);
      const id = crypto.randomUUID();
      const previous = report?.logoId ?? "";
      await putShot(id, shot);
      setShots((current) => {
        const next = new Map(current);
        next.set(id, shot);
        if (previous) next.delete(previous);
        return next;
      });
      setReport((current) => (current ? { ...current, logoId: id } : current));
      if (previous) await deleteShot(previous).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that logo.");
    }
  }

  async function clearLogo() {
    const previous = report?.logoId ?? "";
    setReport((current) => (current ? { ...current, logoId: "" } : current));
    if (!previous) return;
    setShots((current) => {
      const next = new Map(current);
      next.delete(previous);
      return next;
    });
    await deleteShot(previous).catch(() => undefined);
  }

  async function dropHost(id: string) {
    const host = report?.hosts.find((item) => item.id === id);
    setReport((current) =>
      current ? { ...current, hosts: withoutHost(current.hosts, id) } : current,
    );
    setConfirmId(null);
    if (!host) return;
    for (const shot of hostShotList(host)) {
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
      download(
        `${reportFileBase(report)}.html`,
        new Blob([reportHtml(report, files)], { type: "text/html" }),
      );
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
      download(
        `${reportFileBase(report)}.md`,
        new Blob([reportMarkdown(report)], { type: "text/markdown" }),
      );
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
        [...files.entries()].map(
          ([id, shot]) => [id, { jpeg: shotBytes(shot), w: shot.w, h: shot.h }] as const,
        ),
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

  async function exportSubmissionZip() {
    if (!report) return;
    setBusy("zip");
    setError("");
    try {
      const files = await filesFor(report);
      const loaded = new Set(
        [...files.entries()].filter(([, shot]) => shotBytes(shot).length > 0).map(([id]) => id),
      );
      const manifest = submissionManifest(report, reportFileBase(report), loaded);
      const encoder = new TextEncoder();
      const images = new Map(
        [...files.entries()].map(
          ([id, shot]) => [id, { jpeg: shotBytes(shot), w: shot.w, h: shot.h }] as const,
        ),
      );
      const entries: ZipEntry[] = [
        { path: manifest.reportFiles[0], data: new Uint8Array(buildReportPdf(report, images)) },
        { path: manifest.reportFiles[1], data: encoder.encode(reportHtml(report, files)) },
        { path: manifest.reportFiles[2], data: encoder.encode(reportMarkdown(report)) },
      ];
      for (const shot of manifest.shots) {
        const stored = files.get(shot.id);
        if (!shot.present || !stored) continue;
        entries.push({ path: shot.path, data: shotBytes(stored) });
      }
      entries.push({ path: "README.txt", data: encoder.encode(submissionReadme(manifest)) });
      const zip = buildZip(entries);
      download(manifest.zipName, new Blob([new Uint8Array(zip)], { type: "application/zip" }));
      setNotice(
        manifest.empty
          ? `Saved ${manifest.zipName} with the PDF, HTML and Markdown report. No screenshots yet.`
          : `Saved ${manifest.zipName} with the PDF, HTML and Markdown report and ${manifest.includedShots} screenshot${manifest.includedShots === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "The submission ZIP could not be built.");
    } finally {
      setBusy(null);
    }
  }

  if (!report) return null;

  const loadedIds = shotsReady ? new Set(shots.keys()) : undefined;
  const counts = reportCounts(report, loadedIds);
  const zipManifest = shotsReady
    ? submissionManifest(
        report,
        reportFileBase(report),
        new Set(
          [...shots.entries()].filter(([, shot]) => shotBytes(shot).length > 0).map(([id]) => id),
        ),
      )
    : null;

  return (
    <article
      id="panel-report"
      className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Report</p>
        <h2 className="text-lg font-semibold">OSCP exam report</h2>
        <p className="mt-1 text-sm text-muted">
          Same shape OffSec grades: who you are, a short summary, then each host as enumeration,
          initial access, privilege escalation, and proof. Under each of those, add a step, write
          what you did, and put the screenshot under that description. The PDF is the file you
          submit. HTML is the same document. Saved in this browser. A flag still needs one
          screenshot with id or whoami, the IP, and the file. Reset desk does not clear this. Reset
          report, on this page, does.
        </p>
      </div>
      <div className="flex flex-col gap-4 px-4 py-4">
        {gaps.length ? (
          <ul className="flex flex-col gap-1">
            {gaps.map((gap) => (
              <li
                key={gap.text}
                className={"text-sm " + (gap.level === "miss" ? "text-dead" : "text-muted")}
              >
                {gap.level === "miss" ? "Missing. " : "Check. "}
                {gap.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-alive">
            The hosts you started have a write-up, the flags you claimed, and a screenshot.
          </p>
        )}
        <ReportFlagChecklist />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void exportPdf()}
            disabled={busy !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40"
          >
            <Download className="size-4" aria-hidden="true" />
            {busy === "pdf" ? "Building PDF" : "Download PDF"}
          </button>
          <button
            type="button"
            onClick={() => void exportHtml()}
            disabled={busy !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
          >
            <Download className="size-4" aria-hidden="true" />
            {busy === "html" ? "Building HTML" : "Download HTML"}
          </button>
          <button
            type="button"
            onClick={() => void exportMarkdown()}
            disabled={busy !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
          >
            <Download className="size-4" aria-hidden="true" />
            {busy === "md" ? "Building Markdown" : "Download Markdown"}
          </button>
          <button
            type="button"
            data-export-submission-zip
            onClick={() => void exportSubmissionZip()}
            disabled={busy !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40"
          >
            <Package className="size-4" aria-hidden="true" />
            {busy === "zip" ? "Building ZIP" : "Export submission ZIP"}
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
              const ids = assetIds(report);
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
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((value) => !value)}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
          >
            {preview ? "Hide preview" : "Preview"}
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <ReportCountsLine counts={counts} />
          <SubmissionZipNote manifest={zipManifest} />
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
        <ReportDiskAutosave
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
        <div className="rounded-lg border border-border bg-bg px-3 py-3">
          <p className="font-mono text-xs tracking-wide text-muted">REPORT STYLE</p>
          <p className="mt-1 text-xs text-muted">
            Kerberos Security on the preview and the exported report. Professional stays formal and
            is listed first. Each Terminal theme is its own cover personality. The editor stays as
            it is.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="THEME">
              <select
                className={input}
                value={resolveTheme(report.theme).id}
                onChange={(event) => patch({ theme: event.target.value })}
              >
                <optgroup label="Professional">
                  {REPORT_THEMES.filter((theme) => theme.kind === "pro").map((theme) => (
                    <option key={theme.id} value={theme.id}>
                      {theme.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Terminal">
                  {REPORT_THEMES.filter((theme) => theme.kind === "hacker").map((theme) => (
                    <option key={theme.id} value={theme.id}>
                      {theme.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </Field>
            <Field
              label="LOGO"
              hint="Optional image on the cover and the header. Clear it to use the Kerberos Security wordmark."
            >
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-11 w-fit items-center rounded-lg border border-border px-3 text-sm text-fg">
                  Upload logo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void setLogo(file);
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={!report.logoId}
                  onClick={() => void clearLogo()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                >
                  Clear logo
                </button>
              </div>
              {report.logoId &&
              shots.get(report.logoId)?.dataUrl.startsWith("data:image/jpeg;base64,") ? (
                <img
                  alt="Report logo"
                  src={shots.get(report.logoId)?.dataUrl}
                  className="mt-2 max-h-16 max-w-full rounded border border-border bg-white"
                />
              ) : null}
            </Field>
          </div>
        </div>
        {preview ? (
          <iframe
            title="Report preview"
            className="h-[70vh] w-full rounded-lg border border-border bg-white"
            srcDoc={html}
          />
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="STUDENT NAME">
            <input
              className={input}
              value={report.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
          </Field>
          <Field label="OSID" hint="OS-12345. The filename is built from this.">
            <input
              className={input}
              value={report.osid}
              onChange={(event) => patch({ osid: event.target.value })}
              placeholder="OS-12345"
            />
          </Field>
          <Field label="EMAIL">
            <input
              className={input}
              value={report.email}
              onChange={(event) => patch({ email: event.target.value })}
            />
          </Field>
          <Field label="EXAM DATE">
            <input
              className={input}
              type="date"
              value={report.examDate}
              onChange={(event) => patch({ examDate: event.target.value })}
            />
          </Field>
          <Field label="REPORT DATE">
            <input
              className={input}
              type="date"
              value={report.reportDate}
              onChange={(event) => patch({ reportDate: event.target.value })}
            />
          </Field>
        </div>

        <Field label="1. INTRODUCTION" hint="A few sentences. Do not explain what OSCP is.">
          <textarea
            className={area}
            value={report.intro}
            onChange={(event) => patch({ intro: event.target.value })}
          />
        </Field>
        <Field
          label="2. HIGH-LEVEL SUMMARY"
          hint="What fell, in plain language. The host table is added for you."
        >
          <textarea
            className={area}
            value={report.summary}
            onChange={(event) => patch({ summary: event.target.value })}
            placeholder="Three standalone hosts and one Active Directory set. The path that worked is in the sections below."
          />
        </Field>
        <Field
          label="3. RECOMMENDATIONS"
          hint="Optional overview. Each host can also carry its own fix."
        >
          <textarea
            className={area}
            value={report.recommendations}
            onChange={(event) => patch({ recommendations: event.target.value })}
          />
        </Field>
        <Field
          label="4. METHODOLOGIES"
          hint="How you looked, not a second copy of the exploit. Information gathering, the checks, and when you stopped."
        >
          <textarea
            className={area}
            value={report.methodologies}
            onChange={(event) => patch({ methodologies: event.target.value })}
          />
        </Field>
        <Field
          label="RAW POINTS"
          hint="Your tally only. OffSec scales it. The export says the number is not the published score."
        >
          <textarea
            className={area}
            value={report.rawPoints}
            onChange={(event) => patch({ rawPoints: event.target.value })}
            placeholder={"Standalone: 20\nActive Directory: 40\nRaw total: 60"}
          />
        </Field>
        <Field
          label="APPENDIX, OTHER CODE"
          hint="PoC that is not already pasted on a host. Each host's exploit code is copied into the appendix for you."
        >
          <textarea
            className={area}
            value={report.pocAppendix}
            onChange={(event) => patch({ pocAppendix: event.target.value })}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="DOMAIN" hint="AD set only. Leave blank on a single practice box.">
            <input
              className={input}
              value={report.domain}
              onChange={(event) => patch({ domain: event.target.value })}
              placeholder="exam.local"
            />
          </Field>
          <Field
            label="STARTING CREDENTIAL"
            hint="The user the exam panel gave you. Not a password list."
          >
            <input
              className={input}
              value={report.adUser}
              onChange={(event) => patch({ adUser: event.target.value })}
              placeholder="exam.local\examuser"
            />
          </Field>
        </div>
        <Field
          label="AD CHAIN"
          hint="How you moved, in order. The host sections below are the detail."
        >
          <textarea
            className={area}
            value={report.adNarrative}
            onChange={(event) => patch({ adNarrative: event.target.value })}
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const id = crypto.randomUUID();
              setReport((current) =>
                current
                  ? { ...current, hosts: [...current.hosts, hostTemplate("standalone", id)] }
                  : current,
              );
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
              setReport((current) =>
                current
                  ? { ...current, hosts: [...current.hosts, hostTemplate("ad", id)] }
                  : current,
              );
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
                const label = hostLabel(host, index);
                return (
                  <div
                    key={host.id}
                    className={
                      "rounded-lg border bg-bg " +
                      (host.complete ? "border-alive" : "border-border")
                    }
                  >
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setOpenId(open ? "" : host.id)}
                        className="flex min-h-11 min-w-0 flex-1 basis-40 items-center text-left"
                      >
                        <span className="min-w-0">
                          <span className="font-mono text-xs text-primary">
                            {host.kind === "ad" ? "AD" : "STANDALONE"}
                          </span>
                          <span className="mt-0.5 block truncate text-sm font-semibold">
                            {label}
                          </span>
                          <span className="text-xs text-muted">
                            {hostStarted(host) ? reachedLabel(host) : "empty"}
                            {host.complete ? " · Complete" : ""}
                          </span>
                        </span>
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Move ${label} up`}
                          onClick={() => move(host.id, -1)}
                          disabled={moveHost(report.hosts, host.id, -1) === report.hosts}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${label} down`}
                          onClick={() => move(host.id, 1)}
                          disabled={moveHost(report.hosts, host.id, 1) === report.hosts}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${label}`}
                          onClick={() => setConfirmId(confirmId === host.id ? null : host.id)}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                        >
                          {confirmId === host.id ? "Cancel" : "Remove"}
                        </button>
                        {confirmId === host.id ? (
                          <button
                            type="button"
                            onClick={() => void dropHost(host.id)}
                            className="inline-flex min-h-11 items-center rounded-lg border border-dead px-3 text-sm text-dead"
                          >
                            Confirm remove
                          </button>
                        ) : null}
                        <label
                          className={
                            "inline-flex min-h-11 items-center gap-2 text-sm " +
                            (host.complete ? "font-medium text-alive" : "text-muted")
                          }
                        >
                          <input
                            type="checkbox"
                            checked={host.complete}
                            aria-label={`Complete ${label}`}
                            onChange={(event) =>
                              patchHost(host.id, { complete: event.target.checked })
                            }
                          />
                          Complete
                        </label>
                      </div>
                    </div>
                    {open ? (
                      <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="HOSTNAME">
                            <input
                              className={input}
                              value={host.hostname}
                              onChange={(event) =>
                                patchHost(host.id, { hostname: event.target.value })
                              }
                            />
                          </Field>
                          <Field label="IP">
                            <input
                              className={input}
                              value={host.ip}
                              onChange={(event) => patchHost(host.id, { ip: event.target.value })}
                            />
                          </Field>
                          <Field label="OS">
                            <input
                              className={input}
                              value={host.os}
                              onChange={(event) => patchHost(host.id, { os: event.target.value })}
                              placeholder="Linux or Windows"
                            />
                          </Field>
                          <Field label="REACHED">
                            <select
                              className={input}
                              value={host.access}
                              onChange={(event) =>
                                patchHost(host.id, {
                                  access: event.target.value as Access,
                                  accessSet: true,
                                })
                              }
                            >
                              <option value="none">Not compromised</option>
                              <option value="local">local.txt only</option>
                              <option value="full">local.txt and proof.txt</option>
                            </select>
                            {reachedWarning(host) ? (
                              <span className="text-sm text-fg">{reachedWarning(host)}</span>
                            ) : null}
                          </Field>
                          <Field label="LOCAL.TXT">
                            <input
                              className={input}
                              value={host.localFlag}
                              onChange={(event) =>
                                patchHost(host.id, { localFlag: event.target.value })
                              }
                            />
                          </Field>
                          <Field label="PROOF.TXT">
                            <input
                              className={input}
                              value={host.proofFlag}
                              onChange={(event) =>
                                patchHost(host.id, { proofFlag: event.target.value })
                              }
                            />
                          </Field>
                        </div>
                        <div className="flex flex-col gap-2">
                          <p className="text-xs text-muted">
                            Add a step for each action, including privilege escalation. Inside a
                            step, put text, code, and screenshots in the order they should be read.
                            Up and Down reorder a block. Move to… sends that block to another step,
                            or sends the whole step to Enumeration, Initial Access, or Privilege
                            Escalation. Add a reference for a public note such as ExploitDB or
                            GTFOBins.
                          </p>
                          <p className="text-xs text-muted">
                            One frame per flag: the command, id or whoami, the IP, and the flag. Do
                            not crop the prompt. After you share a screen or window, drag a
                            rectangle to trim desktop chrome and other windows from that frame.
                            Screenshot + save also writes that JPEG into a folder you choose.
                          </p>
                          {!screenCaptureAvailable() ? (
                            <p className="text-xs text-muted">
                              Screen capture is not available in this browser. Use Add screenshot to
                              upload an image instead.
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={changeFolder}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted"
                            >
                              Change folder
                            </button>
                            {shotDirName ? (
                              <span className="text-xs text-muted">Folder: {shotDirName}</span>
                            ) : null}
                          </div>
                        </div>
                        <PhaseWalk
                          label="SERVICE ENUMERATION"
                          hint="Optional summary. The scan you ran and the ports that mattered, or leave this blank and put each command in a step."
                          phase="enumeration"
                          menu={phaseMenu(host)}
                          intro={host.enumeration}
                          steps={host.enumerationSteps}
                          capturing={capturing}
                          files={shots}
                          shotsReady={shotsReady}
                          figures={figures}
                          onIntro={(value) => patchHost(host.id, { enumeration: value })}
                          onAdd={() =>
                            editSteps(host.id, "enumeration", (steps) =>
                              addStep(steps, crypto.randomUUID()),
                            )
                          }
                          onCommit={(stepId, blocks) =>
                            editSteps(host.id, "enumeration", (steps) =>
                              steps.map((step) =>
                                step.id === stepId ? withStepBlocks(step, blocks) : step,
                              ),
                            )
                          }
                          onMove={(stepId, dir) =>
                            editSteps(host.id, "enumeration", (steps) =>
                              moveStep(steps, stepId, dir),
                            )
                          }
                          onMoveToPhase={(stepId, toPhase) =>
                            relocateStep(host.id, "enumeration", stepId, toPhase)
                          }
                          onMoveBlockTo={(stepId, blockId, to) =>
                            relocateBlock(host.id, "enumeration", stepId, blockId, to)
                          }
                          onRemove={(stepId) => dropStep(host, "enumeration", stepId)}
                          onFile={(stepId, file) =>
                            void addShot(
                              host.id,
                              { where: "step", phase: "enumeration", stepId },
                              file,
                            )
                          }
                          onCapture={(stepId, save) =>
                            shoot(host, index, save, {
                              where: "step",
                              phase: "enumeration",
                              stepId,
                            })
                          }
                          onCaption={(shotId, caption) => captionShot(host.id, shotId, caption)}
                          onRemoveShot={(shotId) => void removeShot(host.id, shotId)}
                        />
                        <PhaseWalk
                          label="INITIAL ACCESS"
                          hint="Optional summary. What was vulnerable and the user you landed as. Put each command in a step with its screenshot."
                          phase="foothold"
                          menu={phaseMenu(host)}
                          intro={host.foothold}
                          steps={host.footholdSteps}
                          capturing={capturing}
                          files={shots}
                          shotsReady={shotsReady}
                          figures={figures}
                          onIntro={(value) => patchHost(host.id, { foothold: value })}
                          onAdd={() =>
                            editSteps(host.id, "foothold", (steps) =>
                              addStep(steps, crypto.randomUUID()),
                            )
                          }
                          onCommit={(stepId, blocks) =>
                            editSteps(host.id, "foothold", (steps) =>
                              steps.map((step) =>
                                step.id === stepId ? withStepBlocks(step, blocks) : step,
                              ),
                            )
                          }
                          onMove={(stepId, dir) =>
                            editSteps(host.id, "foothold", (steps) => moveStep(steps, stepId, dir))
                          }
                          onMoveToPhase={(stepId, toPhase) =>
                            relocateStep(host.id, "foothold", stepId, toPhase)
                          }
                          onMoveBlockTo={(stepId, blockId, to) =>
                            relocateBlock(host.id, "foothold", stepId, blockId, to)
                          }
                          onRemove={(stepId) => dropStep(host, "foothold", stepId)}
                          onFile={(stepId, file) =>
                            void addShot(
                              host.id,
                              { where: "step", phase: "foothold", stepId },
                              file,
                            )
                          }
                          onCapture={(stepId, save) =>
                            shoot(host, index, save, { where: "step", phase: "foothold", stepId })
                          }
                          onCaption={(shotId, caption) => captionShot(host.id, shotId, caption)}
                          onRemoveShot={(shotId) => void removeShot(host.id, shotId)}
                        />
                        <PhaseWalk
                          label="PRIVILEGE ESCALATION"
                          hint="Optional summary. Same steps as the phases above, whether or not proof.txt is filled. The check that was alive, the command, and the privileged user."
                          phase="privesc"
                          menu={phaseMenu(host)}
                          intro={host.privesc}
                          steps={host.privescSteps}
                          capturing={capturing}
                          files={shots}
                          shotsReady={shotsReady}
                          figures={figures}
                          onIntro={(value) => patchHost(host.id, { privesc: value })}
                          onAdd={() =>
                            editSteps(host.id, "privesc", (steps) =>
                              addStep(steps, crypto.randomUUID()),
                            )
                          }
                          onCommit={(stepId, blocks) =>
                            editSteps(host.id, "privesc", (steps) =>
                              steps.map((step) =>
                                step.id === stepId ? withStepBlocks(step, blocks) : step,
                              ),
                            )
                          }
                          onMove={(stepId, dir) =>
                            editSteps(host.id, "privesc", (steps) => moveStep(steps, stepId, dir))
                          }
                          onMoveToPhase={(stepId, toPhase) =>
                            relocateStep(host.id, "privesc", stepId, toPhase)
                          }
                          onMoveBlockTo={(stepId, blockId, to) =>
                            relocateBlock(host.id, "privesc", stepId, blockId, to)
                          }
                          onRemove={(stepId) => dropStep(host, "privesc", stepId)}
                          onFile={(stepId, file) =>
                            void addShot(host.id, { where: "step", phase: "privesc", stepId }, file)
                          }
                          onCapture={(stepId, save) =>
                            shoot(host, index, save, { where: "step", phase: "privesc", stepId })
                          }
                          onCaption={(shotId, caption) => captionShot(host.id, shotId, caption)}
                          onRemoveShot={(shotId) => void removeShot(host.id, shotId)}
                        />
                        <Field label="FIX" hint="The one change that would have stopped this step.">
                          <textarea
                            className={area}
                            value={host.fix}
                            onChange={(event) => patchHost(host.id, { fix: event.target.value })}
                          />
                        </Field>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="VULNERABILITY NAME">
                            <input
                              className={input}
                              value={host.vulnName}
                              onChange={(event) =>
                                patchHost(host.id, { vulnName: event.target.value })
                              }
                            />
                          </Field>
                          <Field
                            label="SEVERITY"
                            hint="A word is enough. Critical, high, medium, low."
                          >
                            <input
                              className={input}
                              value={host.severity}
                              onChange={(event) =>
                                patchHost(host.id, { severity: event.target.value })
                              }
                            />
                          </Field>
                        </div>
                        <Field
                          label="VULNERABILITY EXPLANATION"
                          hint="What was wrong, in one short paragraph. The command stays in initial access."
                        >
                          <textarea
                            className={area}
                            value={host.vulnExplanation}
                            onChange={(event) =>
                              patchHost(host.id, { vulnExplanation: event.target.value })
                            }
                          />
                        </Field>
                        <Field
                          label="ORIGINAL EXPLOIT URL"
                          hint="Where the public code came from. Leave blank if you wrote it."
                        >
                          <input
                            className={input}
                            value={host.exploitUrl}
                            onChange={(event) =>
                              patchHost(host.id, { exploitUrl: event.target.value })
                            }
                          />
                        </Field>
                        <Field label="MODIFIED EXPLOIT" hint="The code you actually ran.">
                          <textarea
                            className={area}
                            value={host.exploitCode}
                            onChange={(event) =>
                              patchHost(host.id, { exploitCode: event.target.value })
                            }
                          />
                        </Field>
                        <Field label="WHAT CHANGED, AND WHY">
                          <textarea
                            className={area}
                            value={host.exploitChanges}
                            onChange={(event) =>
                              patchHost(host.id, { exploitChanges: event.target.value })
                            }
                          />
                        </Field>
                        <div className="flex flex-col gap-2">
                          <span className="font-mono text-xs tracking-wide text-muted">
                            PROOF AND OTHER EVIDENCE
                          </span>
                          <p className="text-xs text-muted">
                            Screenshots that are not under a step. A flag frame still needs the
                            command, id or whoami, the IP, and the flag. Figure numbers follow this
                            order and update when a shot, step, or host moves.
                          </p>
                          <ShotCards
                            list={host.shots}
                            files={shots}
                            shotsReady={shotsReady}
                            figures={figures}
                            onCaption={(shotId, caption) => captionShot(host.id, shotId, caption)}
                            onRemove={(shotId) => void removeShot(host.id, shotId)}
                            onMove={(shotId, dir) => moveProof(host.id, shotId, dir)}
                            canMove={(shotId, dir) =>
                              moveShots(host.shots, shotId, dir) !== host.shots
                            }
                          />
                          <EvidenceActions
                            capturing={capturing}
                            onFile={(file) => void addShot(host.id, { where: "host" }, file)}
                            onCapture={() => shoot(host, index, false, { where: "host" })}
                            onCaptureSave={() => shoot(host, index, true, { where: "host" })}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => move(host.id, -1)}
                            disabled={moveHost(report.hosts, host.id, -1) === report.hosts}
                            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            onClick={() => move(host.id, 1)}
                            disabled={moveHost(report.hosts, host.id, 1) === report.hosts}
                            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                          >
                            Down
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(confirmId === host.id ? null : host.id)}
                            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                          >
                            {confirmId === host.id ? "Cancel" : "Remove host"}
                          </button>
                          <label
                            className={
                              "inline-flex min-h-11 items-center gap-2 text-sm " +
                              (host.complete ? "font-medium text-alive" : "text-muted")
                            }
                          >
                            <input
                              type="checkbox"
                              checked={host.complete}
                              onChange={(event) =>
                                patchHost(host.id, { complete: event.target.checked })
                              }
                            />
                            Complete
                          </label>
                          {confirmId === host.id ? (
                            <button
                              type="button"
                              onClick={() => void dropHost(host.id)}
                              className="inline-flex min-h-11 items-center rounded-lg border border-dead px-3 text-sm text-dead"
                            >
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
