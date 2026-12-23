import { useState } from "react";
import { Copy } from "lucide-react";
import {
  deleteInCardCheck,
  saveInCardCheck,
  saveNewInCardCheck,
  type InCardCheck,
  type InCardCheckInput,
} from "@/lib/custom-cards";

const EMPTY: InCardCheckInput = { title: "", cmd: "", notes: "" };

function CheckForm({
  initial,
  saveLabel,
  onSave,
  onCancel,
}: {
  initial: InCardCheckInput;
  saveLabel: string;
  onSave: (input: InCardCheckInput) => string | null;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-border bg-bg p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const message = onSave(draft);
        if (message) setError(message);
        else setError("");
      }}
    >
      <label className="block">
        <span className="font-mono text-xs tracking-wide text-muted">TITLE</span>
        <input
          value={draft.title}
          maxLength={300}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
          placeholder="Check writable service binary"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
        />
      </label>
      <label className="block">
        <span className="font-mono text-xs tracking-wide text-muted">COMMAND</span>
        <textarea
          value={draft.cmd}
          maxLength={20000}
          rows={3}
          spellCheck={false}
          onChange={(event) => setDraft((current) => ({ ...current, cmd: event.target.value }))}
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none"
        />
      </label>
      <label className="block">
        <span className="font-mono text-xs tracking-wide text-muted">NOTES / WHAT TO LOOK FOR</span>
        <textarea
          value={draft.notes}
          maxLength={20000}
          rows={3}
          onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
        />
      </label>
      {error ? <p className="text-sm text-dead">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
        >
          {saveLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function InCardChecks({
  parentId,
  checks,
  copied,
  onCopy,
}: {
  parentId: string;
  checks: InCardCheck[];
  copied: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <p className="font-mono text-xs tracking-wide text-muted">CHECKS AND TECHNIQUES</p>
      {checks.map((check) => (
        <div key={check.id} className="rounded-lg border border-border bg-bg p-3">
          {editing === check.id ? (
            <CheckForm
              initial={{ title: check.title, cmd: check.cmd, notes: check.notes }}
              saveLabel="Save check"
              onCancel={() => setEditing(null)}
              onSave={(input) => {
                const error = saveInCardCheck(parentId, check.id, input);
                if (error) return error;
                setEditing(null);
                return null;
              }}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold text-fg">{check.title}</p>
                <div className="flex flex-wrap gap-1">
                  {check.cmd.trim() ? (
                    <button
                      type="button"
                      onClick={() => onCopy(check.id, check.cmd)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg"
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                      {copied === check.id ? "Copied" : "Copy"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRemove(null);
                      setEditing(check.id);
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmRemove !== check.id) {
                        setConfirmRemove(check.id);
                        return;
                      }
                      deleteInCardCheck(parentId, check.id);
                      setConfirmRemove(null);
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                  >
                    {confirmRemove === check.id ? "Confirm remove" : "Remove"}
                  </button>
                  {confirmRemove === check.id ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(null)}
                      className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </div>
              {check.cmd.trim() ? (
                <pre className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 font-mono text-xs leading-relaxed text-fg">
                  {check.cmd}
                </pre>
              ) : null}
              {check.notes.trim() ? (
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{check.notes}</p>
              ) : null}
            </>
          )}
        </div>
      ))}
      {adding ? (
        <CheckForm
          initial={EMPTY}
          saveLabel="Save check"
          onCancel={() => setAdding(false)}
          onSave={(input) => {
            const result = saveNewInCardCheck(parentId, input);
            if (result.error) return result.error;
            setAdding(false);
            return null;
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setAdding(true);
          }}
          className="inline-flex min-h-11 items-center self-start rounded-lg border border-border bg-bg px-3 text-sm text-muted"
        >
          + Add check / technique
        </button>
      )}
    </div>
  );
}
