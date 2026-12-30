import { useState, useSyncExternalStore } from "react";
import {
  createWorkspaceLive,
  deleteWorkspaceLive,
  getWorkspaceList,
  getWorkspaceListServer,
  renameWorkspaceLive,
  subscribeWorkspaces,
  switchWorkspaceLive,
} from "@/lib/workspaces-client";

const btn =
  "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40";
const field = "min-h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

/** Quick switch between per-target workspaces, with New, Rename, and Delete. */
export function WorkspaceSwitcher() {
  const list = useSyncExternalStore(subscribeWorkspaces, getWorkspaceList, getWorkspaceListServer);
  const active = list.find((item) => item.active) ?? list[0]!;
  const [mode, setMode] = useState<"idle" | "new" | "rename" | "delete">("idle");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  function open(next: "new" | "rename") {
    setMode(next);
    setDraft(next === "rename" ? active.name : "");
    setNote("");
    setBad(false);
  }

  function close() {
    setMode("idle");
    setDraft("");
  }

  function report(result: { ok: true } | { ok: false; error: string }, done: string) {
    if (!result.ok) {
      setBad(true);
      setNote(result.error);
      return;
    }
    setBad(false);
    setNote(done);
    close();
  }

  function submitName() {
    if (mode === "new") report(createWorkspaceLive(draft), "New workspace is open. It starts empty.");
    else if (mode === "rename") report(renameWorkspaceLive(active.id, draft), "Workspace renamed.");
  }

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    try {
      const name = active.name;
      const result = await deleteWorkspaceLive(active.id);
      report(result, `Deleted ${name} and its saved runs.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-3 rounded-lg border border-border bg-bg px-3 py-3" data-workspace-switcher>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-primary">WORKSPACE</span>
          <select
            className={field + " min-w-40"}
            value={active.id}
            aria-label="Workspace"
            data-workspace-select
            onChange={(event) => {
              const result = switchWorkspaceLive(event.target.value);
              setMode("idle");
              setBad(!result.ok);
              setNote(result.ok ? "" : result.error);
            }}
          >
            {list.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => open("new")} data-workspace-new>
          New
        </button>
        <button type="button" className={btn} onClick={() => open("rename")} data-workspace-rename>
          Rename
        </button>
        <button
          type="button"
          className={btn}
          disabled={list.length <= 1}
          title={list.length <= 1 ? "The last workspace cannot be deleted." : undefined}
          onClick={() => {
            setMode("delete");
            setNote("");
            setBad(false);
          }}
          data-workspace-delete
        >
          Delete
        </button>
      </div>
      {mode === "new" || mode === "rename" ? (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitName();
          }}
        >
          <input
            className={field}
            value={draft}
            maxLength={40}
            autoFocus
            placeholder={mode === "new" ? "Box 2, AD set" : "Workspace name"}
            aria-label={mode === "new" ? "New workspace name" : "Rename workspace"}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" className={btn}>
            {mode === "new" ? "Create" : "Save name"}
          </button>
          <button type="button" className={btn} onClick={close}>
            Cancel
          </button>
        </form>
      ) : null}
      {mode === "delete" ? (
        <div className="mt-3 rounded-lg border border-border bg-raised px-3 py-2" data-workspace-delete-confirm>
          <p className="text-sm text-fg">
            Delete workspace {active.name}? Its Target IP, notes, loot, flags, ticks, coverage dismissals, time tracker, and saved runs go with it. Other workspaces stay.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy} onClick={() => void confirmDelete()}>
              {busy ? "Deleting" : "Confirm delete"}
            </button>
            <button type="button" className={btn} disabled={busy} onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      <p className="mt-2 text-sm text-muted">
        Each workspace keeps its own Target IP, notes, loot, exam flags, ticks, coverage dismissals, time tracker, and saved runs. Custom cards, layout, colors, Kali IP, exam lock, and the report are shared.
      </p>
      {note ? (
        <p className={"mt-1 text-sm " + (bad ? "text-dead" : "text-muted")} role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}
