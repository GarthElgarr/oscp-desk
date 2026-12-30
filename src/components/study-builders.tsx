import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { LootPick } from "@/components/loot-card";
import { AD_HOUR_STEPS } from "@/lib/ad-hour";
import { AdHourSteps } from "@/lib/ad-hour-view";
import { Shell } from "@/lib/builder-shell";
import { bofSteps } from "@/lib/bof-plan";
import { CLIENT_NOTES, clientCommand } from "@/lib/client-side";
import { dirsearchPlan, type DirMode, type DirTool } from "@/lib/dirsearch-plan";
import { getExam, getExamServer, subscribeExam } from "@/lib/exam-lock";
import { bannedCommand } from "@/lib/exam-rules";
import { FFUF_LISTS, ffufPlan, type FfufMode } from "@/lib/ffuf-plan";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { DESK_BACKUP_EVENT } from "@/lib/desk-backup";
import { AD_HOUR_KEY } from "@/lib/desk-ticks";
import { NEW_BOX_EVENT } from "@/lib/new-box";
import { lootPull } from "@/lib/loot";
import { SMBCLIENT_PRESETS, smbEnumPlan, type SmbAuth, type SmbClientAction, type SmbMapAction, type SmbTool } from "@/lib/smb-enum-plan";
import { sqliPlan, type SqliStep } from "@/lib/sqli-plan";
import { useGlobalField } from "@/lib/use-global-field";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

export function FfufBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [target, setTarget] = useGlobalField(globals.target);
  const [mode, setMode] = useState<FfufMode>("dir");
  const [port, setPort] = useState("80");
  const [list, setList] = useState<string>(FFUF_LISTS.dirs);
  const [ext, setExt] = useState("php,html,txt");
  const [vhost, setVhost] = useState("exam.local");
  const [fc, setFc] = useState("404");
  const [fs, setFs] = useState("");
  const [fw, setFw] = useState("");
  const [threads, setThreads] = useState("40");
  const [rate, setRate] = useState("80");
  const [https, setHttps] = useState(false);
  const plan = ffufPlan({ mode, target, port, https, wordlist: list, extensions: ext, vhost, filters: { fc, fs, fw }, threads, rate, examOn: exam.on });
  return (
    <div id="builder-ffuf" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="MODE"><select className={control} value={mode} onChange={(e) => setMode(e.target.value as FfufMode)}><option value="dir">directory</option><option value="ext">extensions</option><option value="vhost">vhost</option><option value="param">parameter</option></select></Field>
        <Field label="TARGET"><input className={control} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} /></Field>
        <Field label="PORT"><input className={control} value={port} onChange={(e) => setPort(e.target.value)} spellCheck={false} /></Field>
        <Field label="HTTPS"><input className="mt-3 size-4" type="checkbox" checked={https} onChange={(e) => setHttps(e.target.checked)} /></Field>
        <Field label="WORDLIST"><select className={control} value={list} onChange={(e) => setList(e.target.value)}>{Object.entries(FFUF_LISTS).map(([id, path]) => <option key={id} value={path}>{id}</option>)}</select></Field>
        <Field label="THREADS, MAX 40"><input className={control} value={threads} onChange={(e) => setThreads(e.target.value)} /></Field>
        <Field label="RATE, MAX 150"><input className={control} value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
        <Field label="-fc"><input className={control} value={fc} onChange={(e) => setFc(e.target.value)} placeholder="404" /></Field>
        <Field label="-fs"><input className={control} value={fs} onChange={(e) => setFs(e.target.value)} placeholder="size to hide" /></Field>
        <Field label="-fw"><input className={control} value={fw} onChange={(e) => setFw(e.target.value)} /></Field>
        {mode === "ext" ? <Field label="EXTENSIONS"><input className={control} value={ext} onChange={(e) => setExt(e.target.value)} /></Field> : null}
        {mode === "vhost" ? <Field label="DOMAIN"><input className={control} value={vhost} onChange={(e) => setVhost(e.target.value)} /></Field> : null}
      </div>
      <Shell title="ffuf" blurb="One fuzz position. Directory, extension, vhost, or a parameter name. Threads and rate are capped." command={"command" in plan ? plan.command : ""} why={"command" in plan ? plan.why : ""} error={"error" in plan ? plan.error : ""} />
    </div>
  );
}

export function DirBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [tool, setTool] = useState<DirTool>("feroxbuster");
  const [mode, setMode] = useState<DirMode>("dir");
  const [target, setTarget] = useGlobalField(globals.target);
  const [port, setPort] = useState("80");
  const [list, setList] = useState<string>(FFUF_LISTS.dirs);
  const [ext, setExt] = useState("php,html,txt,bak,old");
  const [status, setStatus] = useState("200,204,301,302,307,401");
  const [threads, setThreads] = useState("40");
  const [outfile, setOutfile] = useState("");
  const [https, setHttps] = useState(false);
  const plan = dirsearchPlan({ tool, mode, target, port, https, wordlist: list, extensions: ext, status, threads, outfile, examOn: exam.on });
  return (
    <div id="builder-dirs" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="TOOL"><select className={control} value={tool} onChange={(e) => setTool(e.target.value as DirTool)}><option value="feroxbuster">feroxbuster</option><option value="gobuster">gobuster</option></select></Field>
        <Field label="MODE"><select className={control} value={mode} onChange={(e) => setMode(e.target.value as DirMode)}><option value="dir">dir</option><option value="vhost">vhost</option></select></Field>
        <Field label="TARGET"><input className={control} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} /></Field>
        <Field label="PORT"><input className={control} value={port} onChange={(e) => setPort(e.target.value)} /></Field>
        <Field label="HTTPS"><input className="mt-3 size-4" type="checkbox" checked={https} onChange={(e) => setHttps(e.target.checked)} /></Field>
        <Field label="WORDLIST"><select className={control} value={list} onChange={(e) => setList(e.target.value)}>{Object.entries(FFUF_LISTS).map(([id, path]) => <option key={id} value={path}>{id}</option>)}</select></Field>
        <Field label="THREADS"><input className={control} value={threads} onChange={(e) => setThreads(e.target.value)} /></Field>
        <Field label="STATUS CODES"><input className={control} value={status} onChange={(e) => setStatus(e.target.value)} /></Field>
        <Field label="EXTENSIONS"><input className={control} value={ext} onChange={(e) => setExt(e.target.value)} /></Field>
        <Field label="OUTPUT NAME"><input className={control} value={outfile} onChange={(e) => setOutfile(e.target.value)} placeholder="ferox.txt" /></Field>
      </div>
      <Shell title="gobuster / feroxbuster" blurb="Directory or vhost. The ferox default is the medium directory list, extensions, and status filters. Output stays under scans/." command={"command" in plan ? plan.command : ""} why={"command" in plan ? plan.why : ""} error={"error" in plan ? plan.error : ""} />
    </div>
  );
}

const SMB_TOOLS: { id: SmbTool; label: string }[] = [
  { id: "enum4linux-ng", label: "enum4linux-ng" },
  { id: "smbclient", label: "smbclient" },
  { id: "smbmap", label: "smbmap" },
  { id: "rpcclient", label: "rpcclient" },
];

const SMBCLIENT_ACTIONS: { id: SmbClientAction; label: string }[] = [
  { id: "list", label: "List shares" },
  { id: "connect", label: "Connect to share" },
];

const SMBMAP_ACTIONS: { id: SmbMapAction; label: string }[] = [
  { id: "shares", label: "List shares" },
  { id: "list", label: "List directory" },
  { id: "recurse", label: "Recursive list" },
  { id: "find", label: "Filename pattern" },
  { id: "download", label: "Download" },
  { id: "upload", label: "Upload" },
];

function ChoiceRow<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      <div className="flex gap-2 overflow-x-auto">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={
              "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 text-sm " +
              (value === option.id ? "border-primary bg-raised text-fg" : "border-border bg-bg text-muted")
            }
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SmbBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [tool, setTool] = useState<SmbTool>("enum4linux-ng");
  const [auth, setAuth] = useState<SmbAuth>("null");
  const [target, setTarget] = useGlobalField(globals.target);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [share, setShare] = useState("");
  const [clientAction, setClientAction] = useState<SmbClientAction>("list");
  const [mapAction, setMapAction] = useState<SmbMapAction>("shares");
  const [command, setCommand] = useState("");
  const [workgroup, setWorkgroup] = useState("");
  const [port, setPort] = useState("");
  const [path, setPath] = useState("");
  const [pattern, setPattern] = useState("*.txt");
  const [depth, setDepth] = useState("");
  const [download, setDownload] = useState("");
  const [upload, setUpload] = useState("");
  const [uploadDest, setUploadDest] = useState("");
  const plan = smbEnumPlan({
    tool,
    auth,
    target,
    user,
    password,
    share,
    examOn: exam.on,
    action: tool === "smbclient" ? clientAction : tool === "smbmap" ? mapAction : undefined,
    command: tool === "smbclient" && clientAction === "connect" ? command : undefined,
    workgroup: tool === "smbclient" ? workgroup : undefined,
    domain: tool === "smbmap" ? workgroup : undefined,
    port: tool === "smbclient" || tool === "smbmap" ? port : undefined,
    path: tool === "smbmap" ? path : undefined,
    pattern: tool === "smbmap" ? pattern : undefined,
    depth: tool === "smbmap" ? depth : undefined,
    download: tool === "smbmap" ? download : undefined,
    upload: tool === "smbmap" ? upload : undefined,
    uploadDest: tool === "smbmap" ? uploadDest : undefined,
  });
  const showShare =
    tool === "enum4linux-ng" ||
    tool === "rpcclient" ||
    (tool === "smbclient" && clientAction === "connect") ||
    (tool === "smbmap" && mapAction !== "shares");
  return (
    <div id="builder-smb" className="scroll-mt-4 flex flex-col gap-3">
      <ChoiceRow label="TOOL" value={tool} options={SMB_TOOLS} onChange={setTool} />
      {tool === "smbclient" ? <ChoiceRow label="SMBCLIENT" value={clientAction} options={SMBCLIENT_ACTIONS} onChange={setClientAction} /> : null}
      {tool === "smbmap" ? <ChoiceRow label="SMBMAP" value={mapAction} options={SMBMAP_ACTIONS} onChange={setMapAction} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="AUTH"><select className={control} value={auth} onChange={(e) => setAuth(e.target.value as SmbAuth)}><option value="null">null</option><option value="guest">guest</option><option value="creds">credentials</option><option value="hash">NT hash</option></select></Field>
        <Field label="TARGET"><input className={control} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} /></Field>
        {showShare ? <Field label="SHARE"><input className={control} value={share} onChange={(e) => setShare(e.target.value)} placeholder={tool === "smbclient" || tool === "smbmap" ? "Users" : "optional"} /></Field> : null}
        {tool === "smbclient" && clientAction === "connect" ? (
          <Field label="-c COMMAND">
            <input className={control} value={command} onChange={(e) => setCommand(e.target.value)} placeholder="optional, such as ls" spellCheck={false} />
          </Field>
        ) : null}
        {tool === "smbclient" ? <Field label="WORKGROUP -W"><input className={control} value={workgroup} onChange={(e) => setWorkgroup(e.target.value)} placeholder="optional" spellCheck={false} /></Field> : null}
        {tool === "smbmap" ? <Field label="DOMAIN -d"><input className={control} value={workgroup} onChange={(e) => setWorkgroup(e.target.value)} placeholder="optional" spellCheck={false} /></Field> : null}
        {tool === "smbclient" ? <Field label="PORT -p"><input className={control} value={port} onChange={(e) => setPort(e.target.value)} placeholder="445" spellCheck={false} /></Field> : null}
        {tool === "smbmap" ? <Field label="PORT -P"><input className={control} value={port} onChange={(e) => setPort(e.target.value)} placeholder="445" spellCheck={false} /></Field> : null}
        {tool === "smbmap" && (mapAction === "list" || mapAction === "recurse" || mapAction === "find" || mapAction === "download" || mapAction === "upload") ? (
          <Field label="PATH"><input className={control} value={path} onChange={(e) => setPath(e.target.value)} placeholder="optional folder or file" spellCheck={false} /></Field>
        ) : null}
        {tool === "smbmap" && mapAction === "recurse" ? <Field label="DEPTH"><input className={control} value={depth} onChange={(e) => setDepth(e.target.value)} placeholder="optional, 1 to 10" /></Field> : null}
        {tool === "smbmap" && mapAction === "find" ? <Field label="PATTERN -A"><input className={control} value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="*.txt" spellCheck={false} /></Field> : null}
        {tool === "smbmap" && mapAction === "download" ? <Field label="DOWNLOAD"><input className={control} value={download} onChange={(e) => setDownload(e.target.value)} placeholder="optional share/file" spellCheck={false} /></Field> : null}
        {tool === "smbmap" && mapAction === "upload" ? <Field label="LOCAL FILE"><input className={control} value={upload} onChange={(e) => setUpload(e.target.value)} placeholder="notes.txt" spellCheck={false} /></Field> : null}
        {tool === "smbmap" && mapAction === "upload" ? <Field label="UPLOAD DEST"><input className={control} value={uploadDest} onChange={(e) => setUploadDest(e.target.value)} placeholder="optional share/file" spellCheck={false} /></Field> : null}
        {auth === "creds" || auth === "hash" ? <Field label="USER"><input className={control} value={user} onChange={(e) => setUser(e.target.value)} /></Field> : null}
        {auth === "creds" || auth === "hash" ? <Field label={auth === "hash" ? "NT HASH" : "PASSWORD"}><input className={control} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={auth === "hash" ? "32 hex" : ""} spellCheck={false} /></Field> : null}
        <LootPick
          kinds={["user", "pass", "nt"]}
          onPick={(item) => {
            const pull = lootPull(item, "smb");
            if (pull.user) setUser(pull.user);
            if (pull.auth === "hash") {
              setAuth("hash");
              setPassword(pull.hash);
              if (tool === "enum4linux-ng" || tool === "smbmap") setTool("smbclient");
            } else if (pull.auth === "pass") {
              setAuth("creds");
              setPassword(pull.password);
            }
          }}
        />
      </div>
      {tool === "smbclient" && clientAction === "connect" ? (
        <div className="flex flex-wrap gap-2">
          {SMBCLIENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setCommand(preset.command)}
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
            >
              {preset.label}
            </button>
          ))}
        </div>
      ) : null}
      <Shell title="SMB enumeration" blurb="Null, guest, a password, or an NT hash. smbclient and rpcclient take the hash. enum4linux-ng and smbmap take a password. smbclient lists or opens a share. smbmap lists, walks, finds, downloads, or uploads." command={"command" in plan ? plan.command : ""} why={"command" in plan ? plan.why : ""} error={"error" in plan ? plan.error : ""} />
    </div>
  );
}

const BOF_STEP_TITLES = [
  "Spike the input",
  "Find the offset",
  "Bad characters",
  "Find JMP ESP",
  "Shellcode",
  "Python template",
] as const;

export function BofBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const [lhost, setLhost] = useGlobalField(globals.localIp);
  const [lport, setLport] = useState("443");
  const [offset, setOffset] = useState("0");
  const plan = bofSteps(lhost, lport, offset);
  return (
    <div id="builder-bof" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="LHOST"><input className={control} value={lhost} onChange={(e) => setLhost(e.target.value)} spellCheck={false} /></Field>
        <Field label="LPORT"><input className={control} value={lport} onChange={(e) => setLport(e.target.value)} /></Field>
        <Field label="OFFSET"><input className={control} value={offset} onChange={(e) => setOffset(e.target.value)} placeholder="from pattern_offset" /></Field>
      </div>
      {"error" in plan ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-3">
          <p className="font-mono text-xs tracking-wide text-primary">Buffer overflow checklist</p>
          <p className="mt-1 text-sm text-dead">{plan.error}</p>
          <p className="mt-2 text-sm text-muted">
            Fill in LHOST (and check LPORT and OFFSET) to show the six copy-only steps, in order:
          </p>
          <ol className="mt-2 grid list-decimal gap-1 pl-5 text-sm text-fg sm:grid-cols-2">
            {BOF_STEP_TITLES.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ol>
        </div>
      ) : plan.steps.map((step) => (
        <Shell key={step.id} title={step.title} blurb={`${step.look} Alive: ${step.alive} Dead: ${step.dead}`} command={step.command} why="Immunity Debugger with mona. !mona modules, then !mona jmp -r esp. The desk does not send this." error="" />
      ))}
    </div>
  );
}

export function SqliBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [step, setStep] = useState<SqliStep>("columns");
  const [target, setTarget] = useGlobalField(globals.target);
  const [port, setPort] = useState("80");
  const [path, setPath] = useState("/page.php");
  const [param, setParam] = useState("id");
  const [columns, setColumns] = useState("2");
  const [injectable, setInjectable] = useState("1");
  const [table, setTable] = useState("users");
  const plan = sqliPlan({ step, target, port, path, param, columns, injectable, table, examOn: exam.on });
  return (
    <div id="builder-sqli" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="STEP"><select className={control} value={step} onChange={(e) => setStep(e.target.value as SqliStep)}><option value="error">error</option><option value="columns">column count</option><option value="union">union</option><option value="schema">schema</option><option value="tables">tables</option><option value="names">column names</option><option value="dump">dump</option><option value="xp">xp_cmdshell</option><option value="sqlmap">sqlmap, lab only</option></select></Field>
        <Field label="COLUMNS"><input className={control} value={columns} onChange={(e) => setColumns(e.target.value)} /></Field>
        <Field label="INJECTABLE COLUMN"><input className={control} value={injectable} onChange={(e) => setInjectable(e.target.value)} /></Field>
        <Field label="TABLE"><input className={control} value={table} onChange={(e) => setTable(e.target.value)} /></Field>
        <Field label="TARGET"><input className={control} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} /></Field>
        <Field label="PORT"><input className={control} value={port} onChange={(e) => setPort(e.target.value)} /></Field>
        <Field label="PATH"><input className={control} value={path} onChange={(e) => setPath(e.target.value)} /></Field>
        <Field label="PARAMETER"><input className={control} value={param} onChange={(e) => setParam(e.target.value)} /></Field>
      </div>
      <Shell title="Manual SQL injection" blurb="One step at a time. sqlmap is lab only and stays blocked while exam lock is on. xp_cmdshell is the MSSQL enable sequence, typed, not fired from here." command={"command" in plan ? plan.command : ""} why={"command" in plan ? plan.why : ""} error={"error" in plan ? plan.error : ""} />
    </div>
  );
}

export function AdHourBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [subnet, setSubnet] = useGlobalField(globals.target);
  const [dc, setDc] = useState("");
  const [user, setUser] = useState("");
  const [domain, setDomain] = useState("");
  const [password, setPassword] = useState("");
  const [hash, setHash] = useState("");
  const [share, setShare] = useState("");
  const [hosts, setHosts] = useState("");
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    function loadHour() {
      try {
        const raw = localStorage.getItem(AD_HOUR_KEY);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        if (Array.isArray(parsed)) setDone(parsed.filter((item) => typeof item === "string"));
        else setDone([]);
      } catch {
        setDone([]);
      }
    }
    loadHour();
    window.addEventListener(DESK_BACKUP_EVENT, loadHour);
    window.addEventListener(NEW_BOX_EVENT, loadHour);
    return () => {
      window.removeEventListener(DESK_BACKUP_EVENT, loadHour);
      window.removeEventListener(NEW_BOX_EVENT, loadHour);
    };
  }, []);
  function toggle(key: string) {
    setDone((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      localStorage.setItem(AD_HOUR_KEY, JSON.stringify(next));
      return next;
    });
  }
  const rows = hosts.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean).slice(0, 16);
  const buckets = rows.length > 0 ? rows : [subnet.trim() || "set"];
  return (
    <div id="builder-adhour" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="SUBNET OR HOST"><input className={control} value={subnet} onChange={(e) => setSubnet(e.target.value)} placeholder="10.10.10.0/24" spellCheck={false} /></Field>
        <Field label="DC"><input className={control} value={dc} onChange={(e) => setDc(e.target.value)} spellCheck={false} /></Field>
        <Field label="USER"><input className={control} value={user} onChange={(e) => setUser(e.target.value)} /></Field>
        <Field label="DOMAIN"><input className={control} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="exam.local" /></Field>
        <Field label="PASSWORD"><input className={control} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Field label="NT HASH, OPTIONAL"><input className={control} value={hash} onChange={(e) => setHash(e.target.value)} spellCheck={false} /></Field>
        <LootPick
          kinds={["user", "pass", "nt"]}
          onPick={(item) => {
            const pull = lootPull(item, "adhour");
            if (pull.user) setUser(pull.user);
            if (pull.auth === "hash") setHash(pull.hash);
            if (pull.auth === "pass") {
              setPassword(pull.password);
              setHash("");
            }
          }}
        />
        <Field label="SHARE TO SPIDER"><input className={control} value={share} onChange={(e) => setShare(e.target.value)} placeholder="Scripts" /></Field>
        <Field label="HOSTS TO TICK"><input className={control} value={hosts} onChange={(e) => setHosts(e.target.value)} placeholder="10.10.10.10 10.10.10.11" spellCheck={false} /></Field>
      </div>
      <AdHourSteps subnet={subnet} dc={dc} user={user} domain={domain} password={password} hash={hash} share={share} examOn={exam.on} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[40rem] text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted">
              <th className="px-2 py-2 font-mono">HOST</th>
              {AD_HOUR_STEPS.map((step) => (
                <th key={step.id} className="px-2 py-2 font-mono">{step.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buckets.map((host) => (
              <tr key={host} className="border-b border-border">
                <td className="px-2 py-2 font-mono">{host}</td>
                {AD_HOUR_STEPS.map((step) => {
                  const key = `${host}:${step.id}`;
                  return (
                    <td key={key} className="px-2 py-2">
                      <input type="checkbox" checked={done.includes(key)} onChange={() => toggle(key)} aria-label={`${host} ${step.title}`} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ClientSideBuilder() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [target, setTarget] = useGlobalField(globals.target);
  const [localIp, setLocalIp] = useGlobalField(globals.localIp);
  return (
    <div id="builder-client" className="scroll-mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="TARGET"><input className={control} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} /></Field>
        <Field label="TUN0"><input className={control} value={localIp} onChange={(e) => setLocalIp(e.target.value)} spellCheck={false} /></Field>
      </div>
      {CLIENT_NOTES.map((note) => {
        const built = clientCommand(note, target, localIp);
        const command = "command" in built ? built.command : "";
        const banned = command ? bannedCommand(command, exam.on) : null;
        return (
          <Shell
            key={note.id}
            title={`${note.title}${note.labOnly ? " — lab only" : " — exam ok"}`}
            blurb={`${note.look} Alive: ${note.alive} Dead: ${note.dead}`}
            command={banned ? "" : command}
            why={note.labOnly ? "Lab only. Phishing a person is not an exam step." : "This is a bug in the target application. You are not sending it to a person."}
            error={banned ?? ("error" in built ? built.error : "")}
          />
        );
      })}
    </div>
  );
}
