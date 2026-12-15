import { useEffect, useState, useSyncExternalStore } from "react";
import { KeyRound } from "lucide-react";
import { deskFetch } from "@/lib/desk-fetch";
import { hostTrackerLabel } from "@/lib/exam-ledger";
import {
  linkLoot,
  lootLabel,
  getLoot,
  getLootServer,
  subscribeLoot,
  unlinkBox,
  unlinkLoot,
} from "@/lib/loot";
import {
  addNote,
  clearNotes,
  getNotes,
  getNotesServer,
  removeNote,
  subscribeNotes,
  updateNote,
} from "@/lib/notes";

const control =
  "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

type TrackerHost = { ip: string; hostname: string };

function trackerHosts(value: unknown): TrackerHost[] {
  if (!value || typeof value !== "object") return [];
  const hosts = (value as { hosts?: unknown }).hosts;
  if (!Array.isArray(hosts)) return [];
  const found: TrackerHost[] = [];
  for (const item of hosts) {
    if (!item || typeof item !== "object") continue;
    const row = item as { ip?: unknown; hostname?: unknown };
    if (typeof row.ip !== "string" || !row.ip) continue;
    found.push({ ip: row.ip, hostname: typeof row.hostname === "string" ? row.hostname : "" });
  }
  return found;
}

function targetLabel(ip: string, hosts: TrackerHost[]): string {
  const host = hosts.find((item) => item.ip === ip);
  if (!host) return `${ip} (not on the tracker)`;
  return hostTrackerLabel(host);
}

export function NotesPanel({ onOpenLoot }: { onOpenLoot?: (id: string) => void }) {
  const notes = useSyncExternalStore(subscribeNotes, getNotes, getNotesServer);
  const loot = useSyncExternalStore(subscribeLoot, getLoot, getLootServer);
  const [confirmClear, setConfirmClear] = useState(false);
  const [hosts, setHosts] = useState<TrackerHost[]>([]);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("oscp-box-notes-v1") === null && getNotes().length === 0) addNote();
  }, []);

  useEffect(() => {
    let cancel = false;
    void deskFetch("/api/exam")
      .then(async (res) => {
        if (!res.ok || cancel) return;
        const data = (await res.json()) as unknown;
        if (!cancel) setHosts(trackerHosts(data));
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  const orphans = [
    ...new Set(
      notes.map((note) => note.boxIp).filter((ip) => ip && !hosts.some((host) => host.ip === ip)),
    ),
  ];
  const visible = notes.filter((note) => {
    if (!filter) return true;
    if (filter === "unassigned") return !note.boxIp;
    return note.boxIp === filter;
  });

  return (
    <article
      id="panel-notes"
      className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <p className="font-mono text-xs text-primary">Notes</p>
          <h2 className="text-lg font-semibold">This box</h2>
          <p className="mt-1 text-sm text-muted">
            One note is one box. The box can be one of the tracked targets, or stay unassigned. Link
            loot that came from it, or loot that might work on it. The secret itself stays on the
            Loot page. Reset desk does not delete these.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => addNote()}
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
          >
            New note
          </button>
          <button
            type="button"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              for (const note of getNotes()) unlinkBox(note.id);
              clearNotes();
              setConfirmClear(false);
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
          >
            {confirmClear ? "Confirm clear" : "Clear notes"}
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-4 px-4 py-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">SHOW</span>
          <select
            className={control}
            value={filter}
            aria-label="Show notes for"
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All notes</option>
            <option value="unassigned">Unassigned</option>
            {hosts.map((host) => (
              <option key={host.ip} value={host.ip}>
                {hostTrackerLabel(host)}
              </option>
            ))}
            {orphans.map((ip) => (
              <option key={ip} value={ip}>
                {targetLabel(ip, hosts)}
              </option>
            ))}
          </select>
        </label>
        {visible.map((note) => {
          const linked = loot.filter((item) => item.boxes.includes(note.id));
          const rest = loot.filter((item) => !item.boxes.includes(note.id));
          const known = hosts.some((host) => host.ip === note.boxIp);
          return (
            <div key={note.id} className="rounded-lg border border-border bg-bg p-3">
              <div className="flex items-center gap-2">
                <input
                  value={note.title}
                  onChange={(event) => updateNote(note.id, { title: event.target.value })}
                  aria-label="Note title"
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-fg outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    unlinkBox(note.id);
                    removeNote(note.id);
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted"
                >
                  Delete
                </button>
              </div>
              <label className="mt-2 flex flex-col gap-1 text-sm">
                <span className="font-mono text-xs tracking-wide text-muted">TARGET BOX</span>
                <select
                  className={control}
                  value={note.boxIp}
                  aria-label={`Target box for ${note.title.trim() || "this note"}`}
                  onChange={(event) => updateNote(note.id, { boxIp: event.target.value })}
                >
                  <option value="">Unassigned</option>
                  {hosts.map((host) => (
                    <option key={host.ip} value={host.ip}>
                      {hostTrackerLabel(host)}
                    </option>
                  ))}
                  {note.boxIp && !known ? (
                    <option value={note.boxIp}>{targetLabel(note.boxIp, hosts)}</option>
                  ) : null}
                </select>
              </label>
              {note.boxIp ? (
                <p className="mt-1 text-sm text-fg">Target: {targetLabel(note.boxIp, hosts)}</p>
              ) : (
                <p className="mt-1 text-sm text-muted">No target box yet.</p>
              )}
              <textarea
                value={note.body}
                onChange={(event) => updateNote(note.id, { body: event.target.value })}
                rows={8}
                placeholder={"10.10.10.10\nfoothold: unquoted service"}
                className="mt-2 w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm leading-relaxed text-fg outline-none placeholder:text-muted"
              />
              <div className="mt-3 flex flex-col gap-2">
                <p className="font-mono text-xs tracking-wide text-muted">LOOT FOR THIS BOX</p>
                {linked.length === 0 ? (
                  <p className="text-sm text-muted">
                    Nothing linked. A password found here, or one you want to try here, both belong
                    in this list.
                  </p>
                ) : null}
                {linked.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-all text-sm text-fg">
                      {(item.user || "no user") + " · " + lootLabel(item.kind)}
                      {item.note ? ` · ${item.note}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLoot?.(item.id)}
                        className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm text-fg"
                      >
                        <KeyRound className="size-3.5" aria-hidden="true" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => unlinkLoot(item.id, note.id)}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted"
                      >
                        Unlink
                      </button>
                    </div>
                  </div>
                ))}
                {rest.length > 0 ? (
                  <select
                    className={control}
                    value=""
                    onChange={(event) => {
                      if (event.target.value) linkLoot(event.target.value, note.id);
                    }}
                  >
                    <option value="">Link loot</option>
                    {rest.map((item) => (
                      <option key={item.id} value={item.id}>
                        {(item.user || "no user") + " · " + lootLabel(item.kind)}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
            </div>
          );
        })}
        {notes.length === 0 ? (
          <p className="text-sm text-muted">No notes. New note starts a fresh box.</p>
        ) : null}
        {notes.length > 0 && visible.length === 0 ? (
          <p className="text-sm text-muted">No notes for this target.</p>
        ) : null}
      </div>
    </article>
  );
}
