import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { JobList } from "@/components/job-list";
import { deskFetch } from "@/lib/desk-fetch";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { getJobs, getJobsServer, launchJob, subscribeJobs } from "@/lib/live-jobs";
import { NMAP_OUTPUT_EVENT, nmapOutputStatusText, type NmapOutputState } from "@/lib/nmap-output";
import { nmapEditedCommand, nmapExtra, nmapName, nmapPlan, nmapPorts, nmapTarget, type NmapProfile } from "@/lib/nmap-scan";
import type { PortJump } from "@/lib/nmap-ports";
import { useGlobalField } from "@/lib/use-global-field";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

const PROFILES: { id: NmapProfile; label: string }[] = [
  { id: "quick", label: "1. Quick TCP — common ports, scripts, versions" },
  { id: "alltcp", label: "2. All TCP — every port" },
  { id: "udp", label: "3. UDP top 20 — required on every host" },
  { id: "deep", label: "4. Deep — scripts and versions on ports you name" },
  { id: "custom", label: "Custom flags" },
];

export function NmapScan({ onJump }: { onJump?: (jump: PortJump) => void }) {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const [target, setTarget] = useGlobalField(globals.target);
  const [profile, setProfile] = useState<NmapProfile>("quick");
  const [name, setName] = useState("quick");
  const [nameTouched, setNameTouched] = useState(false);
  const [ports, setPorts] = useState("");
  const [extra, setExtra] = useState("");
  const [command, setCommand] = useState("");
  const commandEdited = useRef(false);
  const jobs = useSyncExternalStore(subscribeJobs, getJobs, getJobsServer);
  const starting = useRef(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [outputState, setOutputState] = useState<NmapOutputState | null>(null);
  const [folderError, setFolderError] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void deskFetch("/api/nmap?output=1", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: NmapOutputState | null) => {
        if (gone || !body || typeof body.folder !== "string") return;
        setOutputState(body);
        setFolderDraft(body.isCustom ? body.folder : "");
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  async function saveFolder(reset: boolean) {
    if (folderBusy) return;
    setFolderBusy(true);
    setFolderError("");
    try {
      const response = await deskFetch("/api/nmap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reset ? { action: "reset-folder" } : { action: "set-folder", folder: folderDraft }),
      });
      if (!response.ok) {
        const text = (await response.text()).trim();
        try {
          const parsed = JSON.parse(text) as { error?: unknown };
          setFolderError(typeof parsed.error === "string" && parsed.error ? parsed.error : text || "The save folder could not be set.");
        } catch {
          setFolderError(text || "The save folder could not be set.");
        }
        return;
      }
      const next = (await response.json()) as NmapOutputState;
      setOutputState(next);
      setFolderDraft(next.isCustom ? next.folder : "");
      window.dispatchEvent(new Event(NMAP_OUTPUT_EVENT));
    } catch {
      setFolderError("The desk did not answer. Try again.");
    } finally {
      setFolderBusy(false);
    }
  }

  const host = nmapTarget(target);
  const parsedExtra = nmapExtra(extra);
  const safeName = nmapName(name);
  const plan = useMemo(() => {
    if (!host || !safeName || !parsedExtra.ok) return null;
    const next = nmapPlan({ profile, target: host, name: safeName, ports, extra: parsedExtra.args });
    return "error" in next ? null : next;
  }, [host, safeName, parsedExtra, profile, ports]);

  if (!commandEdited.current && plan && command !== plan.command) setCommand(plan.command);

  const edited = safeName && command.trim() ? nmapEditedCommand(command, safeName) : null;
  const commandError = plan && !command.trim() ? "The command is empty." : edited && "error" in edited ? edited.error : "";
  const runTarget = edited && !("error" in edited) ? edited.target : host;

  const runningCount = jobs.filter((job) => job.running && job.tool === "nmap").length;
  const nameBusy = Boolean(safeName && jobs.some((job) => job.running && job.tool === "nmap" && job.name === safeName));
  const problem = !target.trim()
    ? ""
    : !host
      ? "The target is one IPv4 address."
      : !safeName
        ? "The output name is letters, numbers, hyphens, and underscores."
        : !parsedExtra.ok
          ? parsedExtra.error
          : profile === "deep" && !nmapPorts(ports)
            ? "Deep needs the ports, such as 8080,8443."
            : profile === "custom" && parsedExtra.args.length === 0
              ? "Custom needs at least one flag, such as -F or -p 80,443."
              : nameBusy
                ? "That output name is already running. Pick another name, or wait until it finishes."
                : commandError;

  async function run() {
    if (starting.current || !plan || !edited || "error" in edited || !runTarget || !safeName || runningCount >= 4 || nameBusy) return;
    starting.current = true;
    const title = `${PROFILES.find((item) => item.id === profile)?.label.split("—")[0]?.trim() ?? profile} ${runTarget}`;
    try {
      await launchJob(
        "/api/nmap",
        { profile, target: runTarget, name: safeName, ports, extra, command },
        { tool: "nmap", title, command: edited.command, name: safeName },
      );
    } finally {
      starting.current = false;
    }
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Scanner</p>
        <h2 className="text-lg font-semibold">nmap</h2>
        <p className="mt-1 text-sm text-muted">
          The four passes from the order of work. Quick and all-TCP can run together. Each scan keeps its own terminal.
          The output name is the file: name.nmap, .xml, and .gnmap. The saved XML is listed under this scanner.
        </p>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">IP</span>
          <input className={control} value={target} onChange={(event) => setTarget(event.target.value)} placeholder="10.10.10.10" inputMode="decimal" spellCheck={false} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PROFILE</span>
          <select
            className={control}
            value={profile}
            onChange={(event) => {
              const next = event.target.value as NmapProfile;
              setProfile(next);
              if (!nameTouched) setName(next === "custom" ? "custom" : next);
            }}
          >
            {PROFILES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">OUTPUT NAME</span>
          <input
            className={control}
            value={name}
            onChange={(event) => {
              setNameTouched(true);
              setName(event.target.value);
            }}
            placeholder="quick"
            spellCheck={false}
          />
        </label>
        {profile === "deep" ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">PORTS</span>
            <input className={control} value={ports} onChange={(event) => setPorts(event.target.value)} placeholder="8080,8443" spellCheck={false} />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="font-mono text-xs tracking-wide text-muted">CUSTOM FLAGS</span>
          <input className={control} value={extra} onChange={(event) => setExtra(event.target.value)} placeholder="-T4 --reason" spellCheck={false} />
        </label>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">SAVE FOLDER</span>
            <input
              className={`${control} font-mono text-xs`}
              value={folderDraft}
              onChange={(event) => setFolderDraft(event.target.value)}
              placeholder="~/exam/box1/scans"
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveFolder(false)}
              disabled={folderBusy}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
            >
              Save folder
            </button>
            <button
              type="button"
              onClick={() => void saveFolder(true)}
              disabled={folderBusy}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
            >
              Reset to scans/
            </button>
          </div>
          <p className="break-all font-mono text-xs text-muted">
            {outputState ? nmapOutputStatusText(outputState) : "Default: scans/"}
          </p>
          {folderError ? <p className="text-sm text-dead">{folderError}</p> : null}
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">COMMAND</span>
          <textarea
            className={`${control} min-h-20 py-2 font-mono text-xs leading-relaxed`}
            value={plan ? command : ""}
            onChange={(event) => {
              commandEdited.current = true;
              setCommand(event.target.value);
            }}
            readOnly={!plan}
            placeholder="Type the IP. The command appears here."
            spellCheck={false}
            rows={3}
          />
        </label>
        {plan && command.trim() !== plan.command ? (
          <button
            type="button"
            onClick={() => {
              commandEdited.current = false;
              setCommand(plan.command);
            }}
            className="self-start text-sm text-muted underline"
          >
            Use the generated command
          </button>
        ) : null}
        {problem ? <p className="text-sm text-dead">{problem}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void run()}
            disabled={!plan || !edited || "error" in edited || runningCount >= 4 || nameBusy}
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40"
          >
            {runningCount >= 4 ? "Four scans running" : "Run scan"}
          </button>
        </div>
        <p className="text-sm text-muted">
          Up to four scans run at once. Leaving this page does not stop them. Come back here, or open the Nmap tab, and the same terminal is still there. The command box is what runs. Leave it, or change it first. The output name still saves the files. Start the desk as root and a UDP or SYN scan runs nmap directly. The same output name replaces the previous files.
        </p>
        {profile === "quick" ? <p className="text-sm text-fg">-sC is the default scripts. -sV asks the service for its version. Read this while the all-TCP scan is still going.</p> : null}
        {profile === "alltcp" ? <p className="text-sm text-fg">-p- is every TCP port. --min-rate 2000 keeps it moving. Ports that were not in the quick scan are the ones the deep pass is for.</p> : null}
        {profile === "udp" ? <p className="text-sm text-fg">Top 20 is the required UDP pass. It is not a full UDP sweep, and it will not show SNMP or TFTP the way the protocol scanner does. Run both.</p> : null}
        {profile === "deep" ? <p className="text-sm text-fg">-p is only the new ports. Sending every open port through the scripts again repeats the quick scan.</p> : null}
        {profile === "custom" ? <p className="text-sm text-fg">Your flags are added to -Pn, then the output name and the IP. -oA and -iL stay out. Those are the name box and a file this page will not open.</p> : null}
        <JobList tool="nmap" onJump={onJump} />
      </div>
    </article>
  );
}
