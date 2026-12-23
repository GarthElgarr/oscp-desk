import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { CommandBlock } from "@/components/command-block";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { penelopePlan } from "@/lib/penelope-plan";
import { useGlobalField } from "@/lib/use-global-field";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

type SheetRow = {
  id: string;
  command: string;
  note: string;
};

const HELP_GROUPS: { heading: string; rows: SheetRow[] }[] = [
  {
    heading: "START ON KALI",
    rows: [
      {
        id: "listen",
        command: "penelope -O -p 443",
        note: "Listen on every interface, port 443. -O is OSCP-safe mode: no Meterpreter module and no automatic privilege-escalation module. The command box above builds this line from the port and interface.",
      },
      {
        id: "python",
        command: "python3 ~/tools/penelope/penelope.py -O -p 443",
        note: "Same listener when the penelope command is not on PATH.",
      },
      {
        id: "two-ports",
        command: "penelope -O -p 443,80",
        note: "Two listeners in one process. The payload LPORT has to be one of these ports.",
      },
      {
        id: "tun0",
        command: "penelope -O -i tun0 -p 443",
        note: "Listen only on the VPN interface. The payload LHOST is still the tun0 address.",
      },
      {
        id: "bind",
        command: "penelope -O -c 10.10.10.10 -p 4444",
        note: "Connect out to a bind shell that is already listening on the target. This is the opposite direction from a reverse shell.",
      },
      {
        id: "payloads-flag",
        command: "penelope -O -a -p 443",
        note: "-a prints sample reverse-shell payloads as the listener starts. payloads in the menu does the same later.",
      },
    ],
  },
  {
    heading: "KEYS",
    rows: [
      {
        id: "f12",
        command: "F12",
        note: "Leave a PTY shell and open the Main Menu. The session banner prints the key this shell uses.",
      },
      {
        id: "ctrl-c",
        command: "Ctrl+C",
        note: "Leave a raw shell and open the menu. In the menu this does not kill Penelope.",
      },
      {
        id: "ctrl-d",
        command: "Ctrl+D",
        note: "Leave a readline shell, or exit the menu.",
      },
    ],
  },
  {
    heading: "INSIDE THE MENU",
    rows: [
      {
        id: "sessions",
        command: "sessions",
        note: "Each caught host and its session number. i 1 is the short form of interact 1.",
      },
      {
        id: "interact",
        command: "interact 1",
        note: "Go back into session 1. use 1 selects it without attaching.",
      },
      {
        id: "upgrade",
        command: "upgrade",
        note: "Retry the PTY upgrade if the automatic one failed. Linux target.",
      },
      {
        id: "spawn",
        command: "spawn",
        note: "Open another shell from the selected host. Linux target.",
      },
      {
        id: "payloads",
        command: "payloads",
        note: "Print a callback aimed at a listener that is already open. It asks which listener, then Linux or Windows.",
      },
      {
        id: "listeners",
        command: "listeners",
        note: "Add, stop, or list listeners without quitting Penelope.",
      },
      {
        id: "portfwd",
        command: "portfwd",
        note: "Forward one local port through this session. A whole subnet still belongs on the Tunneling tab.",
      },
      {
        id: "kill",
        command: "kill 1",
        note: "Drop session 1. The listener stays up.",
      },
      {
        id: "help",
        command: "help upload",
        note: "Full usage for one menu command. help alone lists the menu.",
      },
    ],
  },
  {
    heading: "UPLOAD AND DOWNLOAD",
    rows: [
      {
        id: "upload",
        command: "upload /home/kali/linpeas.sh",
        note: "Copy a Kali file onto the target, into the directory Penelope last saw. F12 first. Typed in the target shell, bash says upload: command not found.",
      },
      {
        id: "upload-url",
        command: "upload https://example.com/tool.sh",
        note: "Penelope fetches the URL on Kali, then pushes the file. Use this when the target has no internet.",
      },
      {
        id: "download",
        command: "download /root/proof.txt",
        note: "Copy a target file back to Kali, into this session's folder. Folders and globs work: download /etc/cron*",
      },
      {
        id: "lcd",
        command: "lcd /home/kali/exam/loot",
        note: "Change where downloads land on Kali.",
      },
      {
        id: "cd",
        command: "cd /tmp",
        note: "Change the target directory used for the next upload.",
      },
    ],
  },
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? `Copied ${label}` : `Copy ${label}`}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          },
          () => setCopied(false),
        );
      }}
      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg"
    >
      <Copy className="size-3.5" aria-hidden="true" />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function PenelopeHelp() {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="penelope-help"
        className="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        <ChevronDown className={"mt-0.5 size-4 shrink-0 text-muted " + (open ? "rotate-180" : "")} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block font-mono text-xs text-primary">Penelope cheat sheet</span>
          <span className="mt-1 block text-sm text-muted">
            Start lines are typed on Kali. Menu lines are typed after F12, Ctrl+C, or Ctrl+D, depending on the shell.
          </span>
        </span>
      </button>
      {open ? (
        <div id="penelope-help" className="flex flex-col gap-4 px-4 pb-4">
          <p className="rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs leading-relaxed text-fg">
            Run Penelope in your own terminal. F12 leaves a PTY shell. upload and download are menu commands, not programs on the target.
          </p>
          {HELP_GROUPS.map((group) => (
            <div key={group.heading} className="flex flex-col gap-2">
              <p className="font-mono text-xs tracking-wide text-muted">{group.heading}</p>
              {group.rows.map((row) => (
                <div key={row.id} className="rounded-lg border border-border bg-bg px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <pre className="min-w-0 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-primary">{row.command}</pre>
                    <CopyButton text={row.command} label={row.command} />
                  </div>
                  <p className="mt-1 text-sm text-muted">{row.note}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PenelopeCard() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const [mode, setMode] = useState<"listen" | "connect">("listen");
  const [port, setPort] = useState("443");
  const [iface, setIface] = useGlobalField(globals.iface, "0.0.0.0");
  const [host, setHost] = useGlobalField(globals.target);
  const plan = useMemo(() => penelopePlan({ mode, port, iface, host }), [mode, port, iface, host]);
  const ready = !("error" in plan);

  return (
    <article id="panel-penelope" className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Listener</p>
        <h2 className="text-lg font-semibold">Penelope</h2>
        <p className="mt-1 text-sm text-muted">
          This card builds the listener command and lists the menu. Paste the line into your own Kali terminal. The desk does not open a Penelope shell.
        </p>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">MODE</span>
          <select className={control} value={mode} onChange={(event) => setMode(event.target.value === "connect" ? "connect" : "listen")}>
            <option value="listen">Listen for a reverse shell</option>
            <option value="connect">Connect to a bind shell</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PORT</span>
          <input className={control} value={port} onChange={(event) => setPort(event.target.value.trim())} spellCheck={false} />
        </label>
        {mode === "listen" ? (
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-mono text-xs tracking-wide text-muted">LISTEN ON</span>
            <input className={control} value={iface} onChange={(event) => setIface(event.target.value.trim())} placeholder="0.0.0.0" spellCheck={false} />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-mono text-xs tracking-wide text-muted">BIND SHELL HOST</span>
            <input className={control} value={host} onChange={(event) => setHost(event.target.value.trim())} placeholder="10.10.10.10" spellCheck={false} />
          </label>
        )}
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <CommandBlock storageKey={`penelope:${mode}`} factory={ready ? plan.command : ""} empty={ready ? "" : plan.error} />
        {ready ? <p className="font-mono text-xs text-muted">{plan.nc}</p> : null}
        {ready ? <p className="text-sm text-fg">{plan.why}</p> : null}
      </div>
      <PenelopeHelp />
    </article>
  );
}
