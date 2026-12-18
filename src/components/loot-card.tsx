import { useEffect, useState, useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import { JobList } from "@/components/job-list";
import { addLoot, BULK_LOOT_MAX_CHARS, clearLoot, getLoot, getLootServer, HASH_KINDS, importBulkLoot, isHashKind, lootHashLines, lootLabel, lootLines, lootOptionText, LOOT_KINDS, removeLoot, setLootLocked, setLootPass, sshCrackSteps, sshKeyScript, subscribeLoot, unlinkLoot, type BulkLootMode, type LootItem, type LootKind } from "@/lib/loot";
import { launchJob } from "@/lib/live-jobs";
import { getNotes, getNotesServer, subscribeNotes } from "@/lib/notes";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const area = "min-h-28 w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none";

function choiceClass(active: boolean): string {
  return "inline-flex min-h-11 items-center rounded-lg border px-3 text-sm " + (active ? "border-primary bg-raised text-fg" : "border-border bg-bg text-muted");
}

const BULK_MODES: { id: BulkLootMode; label: string }[] = [
  { id: "user", label: "Users" },
  { id: "pass", label: "Passwords" },
  { id: "pair", label: "User:Password" },
];

function bulkHint(mode: BulkLootMode): string {
  if (mode === "user") return "One username per line. Blank lines are dropped. A line that starts with # is a comment. A name already in the Users list is skipped.";
  if (mode === "pass") return "One password per line. Blank lines are dropped. The line is stored as written, including one that starts with #. A password already saved is skipped.";
  return "One user:password per line. The split is the first colon, so a colon in the password stays. Blank lines and lines that start with # are dropped. A pair already saved is skipped.";
}

function bulkPlaceholder(mode: BulkLootMode): string {
  if (mode === "user") return "alice\nbob";
  if (mode === "pass") return "ExamplePass123!\nExamplePass456!";
  return "alice:ExamplePass123!\nbob:pass:with:colon";
}

function BulkLootImport() {
  const [mode, setMode] = useState<BulkLootMode>("user");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState("");

  function readFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setError("Load a .txt file.");
      setStatus("");
      setLoaded("");
      return;
    }
    if (file.size > BULK_LOOT_MAX_CHARS) {
      setError("That file is too big. Use a short .txt list. Rockyou belongs in Hydra.");
      setStatus("");
      setLoaded("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      if (value.length > BULK_LOOT_MAX_CHARS) {
        setError("That file is too big. Use a short .txt list. Rockyou belongs in Hydra.");
        setStatus("");
        setLoaded("");
        return;
      }
      setText(value);
      setError("");
      setStatus("");
      setLoaded(file.name ? `Loaded ${file.name}` : "Loaded.");
    };
    reader.onerror = () => {
      setError("That file could not be read.");
      setStatus("");
      setLoaded("");
    };
    reader.readAsText(file);
  }

  function add() {
    const result = importBulkLoot(text, mode);
    if ("error" in result) {
      setError(result.error);
      setStatus("");
      return;
    }
    setError("");
    setLoaded("");
    setStatus(result.status);
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <p className="font-mono text-xs tracking-wide text-muted">BULK IMPORT</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="What to import">
        {BULK_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            onClick={() => {
              setMode(item.id);
              setStatus("");
              setError("");
            }}
            className={choiceClass(mode === item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{bulkHint(mode)}</p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">PASTE</span>
        <textarea className={area} value={text} onChange={(event) => { setText(event.target.value); setLoaded(""); }} placeholder={bulkPlaceholder(mode)} spellCheck={false} />
      </label>
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border px-3 text-sm text-muted">
          Load .txt
          <input
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              readFile(file);
            }}
          />
        </label>
        <button type="button" onClick={add} className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg">
          Add to loot
        </button>
      </div>
      {loaded ? <p className="text-sm text-muted">{loaded}</p> : null}
      {error ? <p className="text-sm text-dead">{error}</p> : null}
      {status ? <p className="text-sm text-primary">{status}</p> : null}
    </div>
  );
}

function boxName(id: string, notes: { id: string; title: string; boxIp?: string }[]): string {
  const note = notes.find((item) => item.id === id);
  const title = note?.title.trim() || "Untitled box";
  const ip = note?.boxIp?.trim();
  return ip ? `${title} · ${ip}` : title;
}

export function LootPick({
  kinds,
  onPick,
}: {
  kinds?: LootKind[];
  onPick: (item: LootItem) => void;
}) {
  const items = useSyncExternalStore(subscribeLoot, getLoot, getLootServer).filter((item) => !kinds || kinds.includes(item.kind));
  const notes = useSyncExternalStore(subscribeNotes, getNotes, getNotesServer);
  if (items.length === 0) return null;
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">
      <span className="font-mono text-xs tracking-wide text-muted">FROM LOOT</span>
      <select
        className={control}
        value=""
        onChange={(event) => {
          const item = items.find((row) => row.id === event.target.value);
          if (item) onPick(item);
        }}
      >
        <option value="">Use a saved user, password, or hash</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {lootOptionText(item)}
            {item.boxes[0] ? ` · ${boxName(item.boxes[0], notes)}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function SshCrack({ item }: { item: LootItem }) {
  const [list, setList] = useState("/usr/share/wordlists/rockyou.txt");
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [found, setFound] = useState("");
  const wordlist = list === "custom" ? custom.trim() : list;
  const tool = item.secret.startsWith("PuTTY-User-Key-File-") ? "putty2john" : "ssh2john";

  async function crack() {
    const plan = sshCrackSteps(item, wordlist);
    if ("error" in plan) {
      setError(plan.error);
      return;
    }
    setError("");
    await launchJob("/api/run", { steps: plan.steps }, { tool: "john", title: plan.command.split("\n")[0] ?? tool, command: plan.command });
  }

  function saveFound() {
    const result = setLootPass(item.id, found);
    setError(result ? result.error : "");
    if (!result) setFound("");
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-sm text-muted">The key asks for a password you do not have. This writes the key, runs {tool}, then john, then john --show. A second click uses a new file, so it does not interrupt the first run.</p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">WORDLIST</span>
        <select className={control} value={list} onChange={(event) => setList(event.target.value)}>
          <option value="/usr/share/wordlists/rockyou.txt">rockyou</option>
          <option value="found.txt">found.txt (passwords you already have)</option>
          <option value="custom">Other path</option>
        </select>
      </label>
      {list === "custom" ? (
        <input className={control} value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="/usr/share/wordlists/fasttrack.txt" spellCheck={false} />
      ) : null}
      {error ? <p className="text-sm text-dead">{error}</p> : null}
      <button type="button" onClick={() => void crack()} disabled={!wordlist} className="inline-flex min-h-11 w-fit items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40">
        Crack with John
      </button>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">PASSWORD JOHN PRINTED</span>
        <input className={control} value={found} onChange={(event) => setFound(event.target.value)} placeholder="Paste it here" spellCheck={false} />
      </label>
      <button type="button" onClick={saveFound} disabled={!found.trim()} className="inline-flex min-h-11 w-fit items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40">
        Save it on this key
      </button>
    </div>
  );
}

function ListRow({ label, lines, copyId, copied, onCopy, onJump }: { label: string; lines: string[]; copyId: string; copied: string; onCopy: (id: string, text: string) => void; onJump?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-fg">
        {onJump ? (
          <button type="button" onClick={onJump} disabled={lines.length === 0} className="underline decoration-border underline-offset-2 disabled:no-underline disabled:opacity-40">
            {label}
          </button>
        ) : (
          label
        )}{" "}
        <span className="text-muted">({lines.length})</span>
      </p>
      <button type="button" disabled={lines.length === 0} onClick={() => onCopy(copyId, lines.join("\n"))} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40">
        <Copy className="size-3.5" aria-hidden="true" />
        {copied === copyId ? "Copied" : "Copy list"}
      </button>
    </div>
  );
}

function secretPlaceholder(kind: LootKind): string {
  if (kind === "nt") return "32 hex, HOST\\user aabbccdd..., or LM:NT";
  if (kind === "lm") return "32 hex, or user:rid:LM:NT";
  if (kind === "dcc2") return "DOMAIN/user:$DCC2$10240#user#aabbccdd...";
  if (kind === "sha512crypt") return "$6$... or user:$6$...";
  if (kind === "md5crypt") return "$1$... or user:$1$...";
  return "";
}

export function LootCard({ focusId = "" }: { focusId?: string }) {
  const items = useSyncExternalStore(subscribeLoot, getLoot, getLootServer);
  const notes = useSyncExternalStore(subscribeNotes, getNotes, getNotesServer);
  const users = lootLines("user");
  const passwords = lootLines("pass");
  const hashes = lootHashLines();
  const [highlight, setHighlight] = useState("");
  const [user, setUser] = useState("");
  const [secret, setSecret] = useState("");
  const [kind, setKind] = useState<LootKind>("pass");
  const [where, setWhere] = useState("");
  const [pass, setPass] = useState("");
  const [locked, setLocked] = useState(false);
  const [boxId, setBoxId] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [entryMode, setEntryMode] = useState<"one" | "bulk">("one");

  function add() {
    const result = addLoot({ user, secret, kind, note: where, boxes: boxId ? [boxId] : [], pass, locked });
    if (result) {
      setError(result.error);
      return;
    }
    setError("");
    setSecret("");
    setPass("");
    setLocked(false);
    setWhere("");
  }

  useEffect(() => {
    if (items.length === 0) setConfirmClear(false);
  }, [items.length]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(`loot-item-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusId]);

  function jumpTo(kind: LootKind | "hash") {
    const item = items.find((row) => (kind === "hash" ? isHashKind(row.kind) : row.kind === kind));
    if (!item) return;
    setHighlight(item.id);
    document.getElementById(`loot-item-${item.id}`)?.scrollIntoView({ block: "center" });
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied(""), 1200);
    } catch {
      setCopied("");
    }
  }

  return (
    <article id="panel-loot" className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Loot</p>
        <h2 className="text-lg font-semibold">Users, passwords, hashes</h2>
        <p className="mt-1 text-sm text-muted">
          Write it down once. A box in Notes can be where you found it, or a host it might still work on. Open on a note jumps to that item, including a private key. Hydra can try every saved user and every saved password. Hashcat, John, nxc, evil-winrm, impacket, SMB, RDP, and the AD hour can pull a saved hash from FROM LOOT. Reset desk does not delete this list. Clear run log does not either. Remove all loot does.
        </p>
        {items.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  return;
                }
                clearLoot();
                setConfirmClear(false);
              }}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
            >
              {confirmClear ? "Confirm remove all loot" : "Remove all loot"}
            </button>
            {confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
              >
                Cancel
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3">
        <p className="font-mono text-xs tracking-wide text-muted">SAVED LISTS</p>
        <ListRow label="Users" lines={users} copyId="list-users" copied={copied} onCopy={copy} />
        <ListRow label="Passwords" lines={passwords} copyId="list-passes" copied={copied} onCopy={copy} />
        <ListRow label="Hashes" lines={hashes} copyId="list-hashes" copied={copied} onCopy={copy} onJump={() => jumpTo("hash")} />
        <p className="text-sm text-muted">Hashes stay on this list even when none are saved yet. Jump opens the first saved hash. Each one can be pulled from FROM LOOT. The menu shows the user, the kind, and the first eight characters.</p>
        {HASH_KINDS.map((id) => {
          const lines = lootLines(id);
          if (lines.length === 0) return null;
          return <ListRow key={id} label={lootLabel(id)} lines={lines} copyId={`list-${id}`} copied={copied} onCopy={copy} onJump={() => jumpTo(id)} />;
        })}
        {items.some((item) => item.kind === "sshkey") ? (
          <p className="text-sm text-muted">{items.filter((item) => item.kind === "sshkey").length} private keys. Open the entry below to see the key. A key password is in the password list. The key itself is not.</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
        <span className="font-mono text-xs tracking-wide text-muted">ADD</span>
        <button type="button" aria-pressed={entryMode === "one"} onClick={() => setEntryMode("one")} className={choiceClass(entryMode === "one")}>
          One entry
        </button>
        <button type="button" aria-pressed={entryMode === "bulk"} onClick={() => setEntryMode("bulk")} className={choiceClass(entryMode === "bulk")}>
          Bulk import
        </button>
      </div>
      {entryMode === "bulk" ? <BulkLootImport /> : (
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">KIND</span>
          <select className={control} value={kind} onChange={(event) => setKind(event.target.value as LootKind)}>
            {LOOT_KINDS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">USER</span>
          <input className={control} value={user} onChange={(event) => setUser(event.target.value)} placeholder={kind === "user" ? "administrator" : "optional"} spellCheck={false} />
        </label>
        {kind === "user" ? null : kind === "sshkey" ? (
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-mono text-xs tracking-wide text-muted">PRIVATE KEY</span>
            <textarea className={control + " min-h-36 font-mono text-xs"} value={secret} onChange={(event) => setSecret(event.target.value)} placeholder={"-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----"} spellCheck={false} />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-mono text-xs tracking-wide text-muted">{lootLabel(kind).toUpperCase()}</span>
            <input className={control} value={secret} onChange={(event) => setSecret(event.target.value)} placeholder={secretPlaceholder(kind)} spellCheck={false} />
          </label>
        )}
        {kind === "sshkey" ? (
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-mono text-xs tracking-wide text-muted">KEY PASSWORD</span>
            <input className={control} value={pass} onChange={(event) => setPass(event.target.value)} placeholder={locked ? "Leave empty to crack it" : "Empty if ssh does not ask"} spellCheck={false} />
          </label>
        ) : null}
        {kind === "sshkey" ? (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={locked} onChange={(event) => setLocked(event.target.checked)} className="size-4" />
            <span>This key asks for a password</span>
          </label>
        ) : null}
        {kind === "sshkey" && locked ? (
          <p className="text-sm text-muted sm:col-span-2">If you know the password, type it above. If you do not, leave it empty. After you save, pick a wordlist and John will run ssh2john, then the list, then --show.</p>
        ) : null}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">WHERE</span>
          <input className={control} value={where} onChange={(event) => setWhere(event.target.value)} placeholder="web.config" spellCheck={false} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">BOX</span>
          <select className={control} value={boxId} onChange={(event) => setBoxId(event.target.value)}>
            <option value="">Not linked yet</option>
            {notes.map((note) => (
              <option key={note.id} value={note.id}>
                {note.title.trim() || "Untitled box"}
              </option>
            ))}
          </select>
        </label>
      </div>
      )}
      <div className="flex flex-col gap-3 px-4 pb-4">
        {entryMode === "one" && notes.length === 0 ? <p className="text-sm text-muted">No boxes yet. A note on the Notes page is a box you can link.</p> : null}
        {entryMode === "one" && error ? <p className="text-sm text-dead">{error}</p> : null}
        {entryMode === "one" ? (
          <button type="button" onClick={add} className="inline-flex min-h-11 w-fit items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg">
            Save
          </button>
        ) : null}
        {items.length === 0 ? <p className="text-sm text-muted">Nothing saved yet.</p> : null}
        {items.map((item) => (
          <div key={item.id} id={`loot-item-${item.id}`} className={"rounded-lg bg-bg px-3 py-3" + (focusId === item.id || highlight === item.id ? " ring-2 ring-primary" : "")}>
            <p className="text-sm font-semibold">{isHashKind(item.kind) ? lootOptionText(item) : `${item.user || "No user"} · ${lootLabel(item.kind)}`}</p>
            {isHashKind(item.kind) ? <p className="mt-1 text-xs text-primary">Pull this from FROM LOOT in a hash builder. The menu uses this same user, kind, and preview.</p> : null}
            {item.kind === "sshkey" ? (
              <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-muted">{item.secret}</pre>
            ) : item.secret ? (
              <p className="mt-1 break-all font-mono text-xs text-muted">{item.secret}</p>
            ) : null}
            {item.kind === "sshkey" ? (
              <p className="mt-1 text-xs text-muted">
                {item.pass ? `Key password: ${item.pass}` : item.locked ? "Key asks for a password. It is not saved yet." : "No key password. ssh should not ask."}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-muted">
              {item.note ? item.note : "No place written down"}
              {item.boxes.length ? ` · ${item.boxes.map((id) => boxName(id, notes)).join(", ")}` : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {item.secret ? (
                <button type="button" onClick={() => void copy(item.id, item.kind === "sshkey" ? sshKeyScript(item) : item.secret)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm text-muted">
                  <Copy className="size-3.5" aria-hidden="true" />
                  {copied === item.id ? "Copied" : item.kind === "sshkey" ? "Copy ssh lines" : "Copy"}
                </button>
              ) : null}
              {item.kind === "sshkey" ? (
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-muted">
                  <input type="checkbox" checked={item.locked} onChange={(event) => setLootLocked(item.id, event.target.checked)} className="size-4" />
                  Asks for a password
                </label>
              ) : null}
              {item.kind === "sshkey" && item.pass ? (
                <button type="button" onClick={() => void copy(`${item.id}-pass`, item.pass)} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
                  {copied === `${item.id}-pass` ? "Copied" : "Copy key password"}
                </button>
              ) : null}
              {item.boxes.map((id) => (
                <button key={id} type="button" onClick={() => unlinkLoot(item.id, id)} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
                  Unlink {boxName(id, notes)}
                </button>
              ))}
              <button type="button" onClick={() => removeLoot(item.id)} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
                Delete
              </button>
            </div>
            {item.kind === "sshkey" && item.locked && !item.pass ? <SshCrack item={item} /> : null}
          </div>
        ))}
        {items.some((item) => item.kind === "sshkey" && item.locked) ? <JobList tool="john" empty="John has not been started from here." /> : null}
      </div>
    </article>
  );
}
