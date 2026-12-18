import { useState, useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import {
  activeCommand,
  activeStep,
  clearCommandOverride,
  getCommandEdits,
  getCommandEditsServer,
  isCommandSaved,
  saveCommandOverride,
  subscribeCommandEdits,
  type CommandFields,
} from "@/lib/command-edits";

const quiet =
  "inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg disabled:opacity-40";
const saveBtn =
  "inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-xs text-fg disabled:opacity-40";
const resetBtn =
  "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs text-muted hover:text-fg";
const field = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const deskPre =
  "max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg";
const termPre =
  "mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-black p-3 font-mono text-xs leading-relaxed text-[#d6f5d6]";
const deskArea =
  "min-h-28 w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none";
const termArea =
  "min-h-28 w-full rounded-lg border border-border bg-black px-3 py-2 font-mono text-xs leading-relaxed text-[#d6f5d6] outline-none";

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function useEditorKey(storageKey: string | undefined, setOpen: (open: boolean) => void) {
  const [seen, setSeen] = useState(storageKey);
  if (seen !== storageKey) {
    setSeen(storageKey);
    setOpen(false);
  }
}

export function CommandBlock({
  storageKey,
  factory,
  empty = "",
  label = "COMMAND",
  copyLabel = "Copy",
  blocked = "",
  beforeCopy,
}: {
  storageKey: string;
  factory: string;
  empty?: string;
  label?: string;
  copyLabel?: string;
  /** Replaces the command and turns editing off. */
  blocked?: string;
  /** Return false to cancel the copy. The text is the saved command. */
  beforeCopy?: (text: string) => boolean | Promise<boolean>;
}) {
  const doc = useSyncExternalStore(subscribeCommandEdits, getCommandEdits, getCommandEditsServer);
  const command = activeCommand(doc, storageKey, factory);
  const saved = isCommandSaved(doc, storageKey);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(command);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEditorKey(storageKey, setOpen);

  function toggle() {
    if (blocked) return;
    if (open) {
      setOpen(false);
      setError("");
      return;
    }
    setDraft(activeCommand(getCommandEdits(), storageKey, factory));
    setError("");
    setOpen(true);
  }

  function save() {
    const message = saveCommandOverride(storageKey, { command: draft }, { command: factory });
    if (message) {
      setError(message);
      return;
    }
    setError("");
    setOpen(false);
  }

  function reset() {
    clearCommandOverride(storageKey);
    setDraft(factory);
    setError("");
  }

  async function copy() {
    if (blocked || !command) return;
    try {
      if (beforeCopy && !(await beforeCopy(command))) return;
    } catch {
      return;
    }
    const ok = await writeClipboard(command);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-muted">
          {label}
          {saved && !blocked ? <span className="ml-2 text-primary">Saved</span> : null}
        </p>
        <div className="flex items-center">
          <button
            type="button"
            onClick={toggle}
            disabled={Boolean(blocked)}
            aria-expanded={open}
            className={quiet}
          >
            {open ? "Close" : "Modify"}
          </button>
          <button type="button" onClick={() => void copy()} disabled={Boolean(blocked) || !command} className={quiet}>
            <Copy className="size-3.5" aria-hidden="true" />
            {copied ? "Copied" : copyLabel}
          </button>
        </div>
      </div>
      {open && !blocked ? (
        <div className="flex flex-col gap-2">
          <textarea
            className={deskArea}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            aria-label={`${label} editor`}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} className={saveBtn}>
              Save
            </button>
            <button type="button" onClick={reset} className={resetBtn}>
              Reset to generated
            </button>
          </div>
          {error ? <p className="text-sm text-dead">{error}</p> : null}
        </div>
      ) : (
        <pre className={deskPre}>{blocked || command || empty}</pre>
      )}
    </div>
  );
}

export function TunnelStepBlock({
  index,
  factory,
  storageKey,
  onSave,
  onRemove,
}: {
  index: number;
  factory: CommandFields & { side: string; title: string; notes: string };
  storageKey?: string;
  onSave?: (next: CommandFields & { side: string; title: string; notes: string }) => string | null;
  onRemove?: () => void;
}) {
  const doc = useSyncExternalStore(subscribeCommandEdits, getCommandEdits, getCommandEditsServer);
  const active = storageKey
    ? activeStep(doc, storageKey, factory)
    : { side: factory.side, title: factory.title, notes: factory.notes, command: factory.command, saved: false };
  const [open, setOpen] = useState(false);
  const [draftSide, setDraftSide] = useState(active.side);
  const [draftTitle, setDraftTitle] = useState(active.title);
  const [draftNotes, setDraftNotes] = useState(active.notes);
  const [draftCommand, setDraftCommand] = useState(active.command);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEditorKey(storageKey ?? `custom-${index}`, setOpen);

  function toggle() {
    if (open) {
      setOpen(false);
      setError("");
      return;
    }
    const live = storageKey ? activeStep(getCommandEdits(), storageKey, factory) : active;
    setDraftSide(live.side);
    setDraftTitle(live.title);
    setDraftNotes(live.notes);
    setDraftCommand(live.command);
    setError("");
    setOpen(true);
  }

  function save() {
    const next = { side: draftSide, title: draftTitle, notes: draftNotes, command: draftCommand };
    if (onSave) {
      const message = onSave(next);
      if (message) {
        setError(message);
        return;
      }
      setError("");
      setOpen(false);
      return;
    }
    if (!storageKey) return;
    const message = saveCommandOverride(storageKey, next, factory);
    if (message) {
      setError(message);
      return;
    }
    setError("");
    setOpen(false);
  }

  function reset() {
    if (storageKey) clearCommandOverride(storageKey);
    setDraftSide(factory.side);
    setDraftTitle(factory.title);
    setDraftNotes(factory.notes);
    setDraftCommand(factory.command);
    setError("");
  }

  async function copy() {
    if (!active.command) return;
    const ok = await writeClipboard(active.command);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <li className="rounded-lg border border-border bg-bg p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-semibold text-fg">
          <span className="font-mono text-xs text-primary">
            {index} {active.side || "Step"}
            {active.saved ? " · saved" : ""}
          </span>
          <span className="mt-1 block">{active.title}</span>
        </p>
        <div className="flex items-center">
          {onRemove ? (
            <button type="button" onClick={onRemove} className={quiet + " text-dead"}>
              Remove
            </button>
          ) : null}
          <button type="button" onClick={toggle} aria-expanded={open} className={quiet}>
            {open ? "Close" : "Modify"}
          </button>
          <button type="button" onClick={() => void copy()} disabled={!active.command} className={quiet}>
            <Copy className="size-3.5" aria-hidden="true" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">SIDE</span>
            <input className={field} value={draftSide} onChange={(event) => setDraftSide(event.target.value)} spellCheck={false} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">TITLE</span>
            <input className={field} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} spellCheck={false} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">NOTES</span>
            <textarea
              className={termArea + " min-h-20"}
              value={draftNotes}
              onChange={(event) => setDraftNotes(event.target.value)}
              spellCheck={false}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">COMMAND</span>
            <textarea
              className={termArea}
              value={draftCommand}
              onChange={(event) => setDraftCommand(event.target.value)}
              spellCheck={false}
              aria-label={`Step ${index} command`}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} className={saveBtn}>
              Save
            </button>
            <button type="button" onClick={reset} className={resetBtn} aria-label="Reset this step to factory">
              Reset
            </button>
          </div>
          {error ? <p className="text-sm text-dead">{error}</p> : null}
        </div>
      ) : (
        <>
          {active.notes ? <p className="mt-2 text-sm text-muted">{active.notes}</p> : null}
          <pre className={termPre}>{active.command}</pre>
        </>
      )}
    </li>
  );
}
