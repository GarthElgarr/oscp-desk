import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getGlobals, getGlobalsServer, setGlobals, subscribeGlobals } from "@/lib/desk-globals";
import { noteManualLocalIp, refreshTunnelAddress, useTunnelWatch } from "@/lib/tun0-sync";
import { fetchExam, postExam, type ExamPost } from "@/lib/exam-client";
import { getExam, getExamServer, setExam, subscribeExam } from "@/lib/exam-lock";
import { examAttemptLocked, ipInScope, LEDGER_RESET_SHELL, ledgerPristine, type ExamHost, type ExamLedger } from "@/lib/exam-ledger";
import { blankReport, loadReport, publishReport, sendHostToReport } from "@/lib/report-model";
import { ExamFlagTracker } from "@/components/exam-flag-tracker";
import { ExamTimeTracker } from "@/components/exam-time-tracker";
import { examClock, formatLeft, passRule } from "@/lib/exam-rules";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { hostOrIp } from "@/lib/scope-target";
import { backupSavedNote, exportDeskBackup } from "@/lib/desk-backup";
import { newBoxConfirmNote, newBoxDoneNote, resetNewBox } from "@/lib/new-box";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const btn = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40";

function revshellHref(ip: string): string {
  const prefix = typeof window === "undefined" ? "" : (previewPathPrefix(window.location.hostname, window.location.pathname) ?? "");
  const query = ip ? `?ip=${encodeURIComponent(ip)}` : "";
  return `${prefix}/revshells/index.html${query}`;
}

function when(at: number): string {
  return new Date(at).toISOString().slice(0, 19).replace("T", " ");
}

function HostRow({
  host,
  now,
  onPush,
}: {
  host: ExamHost;
  now: number;
  onPush: (body: unknown) => Promise<ExamPost>;
}) {
  const [hostname, setHostname] = useState(host.hostname);
  const [note, setNote] = useState(host.note);
  const [localFlagText, setLocalFlagText] = useState(host.localFlagText);
  const [proofFlagText, setProofFlagText] = useState(host.proofFlagText);
  const [status, setStatus] = useState("");
  const sending = useRef(false);
  const editing = useRef<null | "hostname" | "note" | "local" | "proof">(null);

  useEffect(() => {
    if (editing.current !== "hostname") setHostname(host.hostname);
    if (editing.current !== "note") setNote(host.note);
    if (editing.current !== "local") setLocalFlagText(host.localFlagText);
    if (editing.current !== "proof") setProofFlagText(host.proofFlagText);
  }, [host.hostname, host.note, host.localFlagText, host.proofFlagText]);

  function saveText(patch: {
    hostname?: string;
    note?: string;
    localFlagText?: string;
    proofFlagText?: string;
  }) {
    void onPush({ action: "host", ip: host.ip, ...patch });
  }

  async function sendToReport() {
    if (sending.current) return;
    sending.current = true;
    setStatus("");
    try {
      const result = await onPush({
        action: "host",
        ip: host.ip,
        hostname,
        note,
        localFlagText,
        proofFlagText,
      });
      if (result.error || !result.ledger) return;
      const saved = result.ledger.hosts.find((item) => item.ip === host.ip);
      if (!saved) return;
      const current = loadReport() ?? blankReport();
      const sent = sendHostToReport(
        current,
        {
          ip: saved.ip,
          hostname: saved.hostname,
          localFlagText: saved.localFlagText,
          proofFlagText: saved.proofFlagText,
        },
        crypto.randomUUID(),
      );
      if (sent.outcome === "skipped") return;
      publishReport(sent.report);
      const name = saved.hostname.trim() || saved.ip;
      setStatus(
        sent.outcome === "added"
          ? `Added ${name} to the report.`
          : `Updated ${name} in the report. Existing write-up kept.`,
      );
    } catch {
      setStatus("The report could not be saved in this browser.");
    } finally {
      sending.current = false;
    }
  }

  return (
    <li className="rounded-lg border border-border px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-sm text-fg">{host.ip}</p>
        <button
          type="button"
          className="text-sm text-muted underline"
          onClick={() => void onPush({ action: "host", ip: host.ip, remove: true })}
        >
          Remove
        </button>
      </div>
      <p className="mt-1 text-sm text-fg">
        {host.startedAt
          ? `On this box: ${formatLeft(now - host.startedAt)}.`
          : "Box timer not started."}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={() =>
            void onPush({ action: "host", ip: host.ip, startedAt: host.startedAt ? 0 : Date.now() })
          }
        >
          {host.startedAt ? "Stop box timer" : "Start box timer"}
        </button>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={host.flagLocal}
            onChange={(event) =>
              void onPush({ action: "host", ip: host.ip, flagLocal: event.target.checked })
            }
          />
          local.txt
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={host.flagProof}
            onChange={(event) =>
              void onPush({ action: "host", ip: host.ip, flagProof: event.target.checked })
            }
          />
          proof.txt
        </label>
      </div>
      <label className="mt-2 flex flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">HOSTNAME</span>
        <input
          className={control}
          value={hostname}
          placeholder="MS01"
          spellCheck={false}
          aria-label={`Hostname for ${host.ip}`}
          onFocus={() => {
            editing.current = "hostname";
          }}
          onChange={(event) => setHostname(event.target.value)}
          onBlur={() => {
            editing.current = null;
            if (hostname !== host.hostname) saveText({ hostname });
          }}
        />
      </label>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">FLAG</span>
          <input
            className={control}
            value={localFlagText}
            placeholder="local.txt value"
            spellCheck={false}
            aria-label={`Flag for ${host.ip}`}
            onFocus={() => {
              editing.current = "local";
            }}
            onChange={(event) => setLocalFlagText(event.target.value)}
            onBlur={() => {
              editing.current = null;
              if (localFlagText !== host.localFlagText) saveText({ localFlagText });
            }}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PROOF.TXT</span>
          <input
            className={control}
            value={proofFlagText}
            placeholder="proof.txt value"
            spellCheck={false}
            aria-label={`proof.txt for ${host.ip}`}
            onFocus={() => {
              editing.current = "proof";
            }}
            onChange={(event) => setProofFlagText(event.target.value)}
            onBlur={() => {
              editing.current = null;
              if (proofFlagText !== host.proofFlagText) saveText({ proofFlagText });
            }}
          />
        </label>
      </div>
      <label className="mt-2 flex flex-col gap-1 text-sm">
        <span className="font-mono text-xs tracking-wide text-muted">NOTE</span>
        <input
          className={control}
          value={note}
          placeholder="What you have, what is left."
          spellCheck={false}
          aria-label={`Note for ${host.ip}`}
          onFocus={() => {
            editing.current = "note";
          }}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => {
            editing.current = null;
            if (note !== host.note) saveText({ note });
          }}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => void sendToReport()}>
          Send to report
        </button>
        {status ? (
          <p className="text-sm text-fg" role="status">
            {status}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function downloadLedger(ledger: ExamLedger) {
  const blob = new Blob([JSON.stringify(ledger, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "exam-ledger.json";
  link.click();
  URL.revokeObjectURL(url);
}

function downloadDeskBackup() {
  const file = exportDeskBackup(new Date());
  const blob = new Blob([file.json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return file;
}

function NewBoxControls() {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);

  function backupFirst() {
    const file = downloadDeskBackup();
    setBad(false);
    setNote(backupSavedNote(file.included));
  }

  async function confirmReset() {
    if (busy) return;
    setBusy(true);
    setBad(false);
    try {
      const result = await resetNewBox();
      if (!result.ok) {
        setBad(true);
        setNote(result.error);
        return;
      }
      setConfirm(false);
      setNote(newBoxDoneNote());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3" data-new-box>
      {!confirm ? (
        <button
          type="button"
          onClick={() => {
            setConfirm(true);
            setNote("");
            setBad(false);
          }}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg"
        >
          New box
        </button>
      ) : (
        <div className="rounded-lg border border-border bg-bg px-3 py-3" data-new-box-confirm>
          <p className="font-mono text-xs tracking-wide text-primary">NEW BOX</p>
          <p className="mt-2 text-sm text-fg">{newBoxConfirmNote()}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={backupFirst} className={btn} disabled={busy}>
              Download backup first
            </button>
            <button type="button" onClick={() => void confirmReset()} className={btn} disabled={busy}>
              {busy ? "Clearing" : "Confirm reset"}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirm(false);
                setNote("");
                setBad(false);
              }}
              className={btn}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {note ? (
        <p className={"mt-2 text-sm " + (bad ? "text-dead" : "text-muted")} role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}

const LEDGER_CORRUPT = "The exam ledger file on disk is not valid. Restore a backup.";

function ledgerNeedsReset(problem: string, ledger: ExamLedger | null, ready: boolean): boolean {
  if (!ready) return false;
  if (!ledger) return true;
  if (problem === LEDGER_CORRUPT) return true;
  return problem.includes("did not load") || problem.includes("did not answer");
}

function CopyShell({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <code className="rounded border border-border bg-raised px-2 py-1 font-mono text-xs text-fg">{command}</code>
      <button
        type="button"
        className={btn}
        onClick={() => {
          void navigator.clipboard.writeText(command).then(
            () => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            },
            () => setCopied(false),
          );
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function ResetLedgerControls({
  ready,
  confirmReset,
  onAsk,
  onConfirm,
  onCancel,
}: {
  ready: boolean;
  confirmReset: boolean;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-exam-reset>
      {confirmReset ? (
        <>
          <button type="button" disabled={!ready} onClick={onConfirm} className={btn}>
            Confirm reset
          </button>
          <button type="button" onClick={onCancel} className={btn}>
            Cancel
          </button>
        </>
      ) : (
        <button type="button" disabled={!ready} onClick={onAsk} className={btn}>
          Reset ledger
        </button>
      )}
    </div>
  );
}

export function GlobalConfig({ onBloodHound }: { onBloodHound?: () => void }) {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  useTunnelWatch();
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const [ledger, setLedger] = useState<ExamLedger | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState("");
  const [scopeText, setScopeText] = useState("");
  const [hostText, setHostText] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNote, setResetNote] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const tracking = Boolean(exam.startedAt) || Boolean(ledger?.hosts.some((host) => host.startedAt));
  useEffect(() => {
    if (!tracking) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tracking]);
  useEffect(() => {
    let cancel = false;
    (async () => {
      const local = getExam();
      try {
        const loaded = await fetchExam();
        if (cancel) return;
        if (!loaded.ledger) {
          setProblem(loaded.error || "The exam ledger did not load. Retry from a button once the desk answers.");
          return;
        }
        let next = loaded.ledger;
        if (loaded.error) {
          setProblem(loaded.error);
          setLedger(next);
          return;
        }
        if (ledgerPristine(next) && (local.startedAt > 0 || local.host || local.on !== next.on)) {
          const migrated = await postExam({ action: "patch", on: local.on, startedAt: local.startedAt });
          if (migrated.ledger) next = migrated.ledger;
          if (local.host) {
            const claimed = await postExam({ action: "patch", meterpreterHost: local.host });
            if (claimed.ledger) next = claimed.ledger;
            if (!cancel) setProblem(claimed.error || migrated.error);
          } else if (!cancel && migrated.error) setProblem(migrated.error);
        } else {
          setExam({ on: next.on, host: next.meterpreterHost, startedAt: next.startedAt });
        }
        if (!cancel) setLedger(next);
      } catch {
        if (!cancel) setProblem("The exam ledger did not answer. Retry from a button once the desk answers.");
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  async function push(body: unknown) {
    setProblem("");
    const result = await postExam(body);
    if (result.ledger) setLedger(result.ledger);
    setProblem(result.error ? result.error : "");
    return result;
  }

  async function resetLedger() {
    setResetNote("");
    const result = await push({ action: "reset" });
    setConfirmReset(false);
    if (result.error || !result.ledger) return;
    setResetNote(
      result.backup
        ? `Fresh exam ledger created. The previous file is data/${result.backup}.`
        : "Fresh exam ledger created.",
    );
  }

  const recoverLedger = ledgerNeedsReset(problem, ledger, ready);

  const clock = examClock(exam.startedAt, now);
  const rule = passRule(exam.startedAt || now);
  const target = hostOrIp(globals.target);
  const outside = Boolean(ledger && ledger.scope.length > 0 && target && !ipInScope(target, ledger.scope));
  return (
    <div className="mt-3">
      <WorkspaceSwitcher />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1 text-sm">
          <span className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs tracking-wide text-muted">LOCAL IP</span>
            <button type="button" onClick={() => void refreshTunnelAddress({ force: true })} className="inline-flex min-h-8 items-center rounded border border-border px-2 font-mono text-[11px] tracking-wide text-primary">
              Detect tun0
            </button>
          </span>
          <input
            className={control}
            value={globals.localIp}
            onChange={(event) => {
              noteManualLocalIp();
              setGlobals({ localIp: event.target.value });
            }}
            placeholder="10.10.14.5"
            inputMode="decimal"
            spellCheck={false}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">INTERFACE</span>
          <input className={control} value={globals.iface} onChange={(event) => setGlobals({ iface: event.target.value })} placeholder="tun0" spellCheck={false} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">TARGET IP</span>
          <input className={control} value={globals.target} onChange={(event) => setGlobals({ target: event.target.value })} placeholder="10.10.10.10" inputMode="decimal" spellCheck={false} />
        </label>
        <div className="flex items-end gap-2">
          <a href={revshellHref(globals.localIp)} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg">
            Reverse shells
          </a>
          <button
            type="button"
            onClick={() => onBloodHound?.()}
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
          >
            BloodHound
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">
        These fill nmap, UDP, hydra, nxc, impacket, wfuzz, SNMP, WinRM, msfvenom, the tunnel, uploads, and Penelope until you edit that box. Editing a box does not change these. Detect tun0 reads the live tunnel address. A value typed here stays until that address changes. Reverse shells opens the local copy of revshells, with your local IP filled in. BloodHound opens the launcher on Active Directory.
      </p>
      <NewBoxControls />
      <div className="mt-3 rounded-lg border border-border bg-bg px-3 py-3">
        {problem ? (
          <p data-exam-problem className="mb-2 text-sm text-fg" role="alert">
            {problem}
          </p>
        ) : null}
        {recoverLedger ? (
          <div className="mb-3 rounded-lg border border-border bg-raised px-3 py-2" data-exam-recover>
            <p className="text-sm text-fg">
              Reset ledger moves the current file aside as a .bad backup and writes a fresh empty ledger. If the button cannot reach the desk, run this in the desk folder:
            </p>
            <div className="mt-2">
              <ResetLedgerControls
                ready={ready}
                confirmReset={confirmReset}
                onAsk={() => {
                  setResetNote("");
                  setConfirmReset(true);
                }}
                onConfirm={() => void resetLedger()}
                onCancel={() => setConfirmReset(false)}
              />
            </div>
            {confirmReset ? (
              <p className="mt-2 text-sm text-muted">
                Confirm reset moves data/exam-ledger.json aside as a .bad backup and creates a fresh ledger. Exam lock, scope, hosts, and Meterpreter history on this desk start over.
              </p>
            ) : null}
            <CopyShell command={LEDGER_RESET_SHELL} />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-primary">EXAM LOCK</p>
          <div className="flex flex-wrap items-center gap-2">
            {recoverLedger ? null : (
              <ResetLedgerControls
                ready={ready}
                confirmReset={confirmReset}
                onAsk={() => {
                  setResetNote("");
                  setConfirmReset(true);
                }}
                onConfirm={() => void resetLedger()}
                onCancel={() => setConfirmReset(false)}
              />
            )}
            <button
              type="button"
              disabled={!ready || Boolean(ledger && exam.on && examAttemptLocked(ledger))}
              onClick={() => void push({ action: "patch", on: !(ledger?.on ?? exam.on) })}
              className={"inline-flex min-h-11 items-center rounded-lg border px-3 text-sm disabled:opacity-40 " + (exam.on ? "border-primary bg-raised text-fg" : "border-border text-muted")}
            >
              {!ready ? "Loading" : exam.on ? "Turn off" : "Turn on"}
            </button>
          </div>
        </div>
        {confirmReset && !recoverLedger ? (
          <p className="mt-2 text-sm text-muted">
            Confirm reset moves the existing file aside as a .bad backup and creates a fresh ledger. Exam lock, scope, hosts, and Meterpreter history on this desk start over.
          </p>
        ) : null}
        {resetNote ? (
          <p className="mt-2 text-sm text-fg" role="status">
            {resetNote}
          </p>
        ) : null}
        <p className="mt-2 text-sm text-muted">
          {exam.on
            ? "On for the OSCP exam. No spoofing, no sqlmap, no mass scanner, no Burp Pro, and no chatbot. The AI desk is hidden. Meterpreter and Metasploit modules are one machine, and not for pivoting. A failed attempt still locks. A normal msfvenom shell and multi/handler are allowed on every machine. This desk does not call a model."
            : "Off, lab only. The desk will build lab commands the exam does not allow, including a relay, Meterpreter on more than one machine, and the AI desk. Turn it back on before the exam."}
        </p>
        {ledger && exam.on && examAttemptLocked(ledger) ? (
          <p className="mt-2 text-sm text-fg">Exam lock stays on after a Meterpreter attempt. A failed attempt still counts.</p>
        ) : null}
        {exam.on ? <p className="mt-2 text-sm text-muted">{rule.text}</p> : null}
        {exam.on ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-sm text-fg">{clock.text}</p>
            <button type="button" disabled={!ready} onClick={() => void push({ action: "patch", startedAt: Date.now() })} className={btn}>
              {exam.startedAt ? "Restart timer" : "Start timer"}
            </button>
            {exam.startedAt ? (
              <button type="button" disabled={!ready} onClick={() => void push({ action: "patch", startedAt: 0 })} className="inline-flex min-h-11 items-center text-sm text-muted underline disabled:opacity-40">
                Stop timer
              </button>
            ) : null}
          </div>
        ) : null}
        {exam.on ? (
          <p className="mt-2 text-sm text-fg">
            {exam.host ? `Meterpreter is locked to ${exam.host}.` : "Meterpreter is not locked yet. The first one you copy claims Target IP."}
            {exam.host && ledger && ledger.msf.length === 0 ? (
              <button type="button" disabled={!ready} onClick={() => void push({ action: "patch", meterpreterHost: "" })} className="ml-2 underline disabled:opacity-40">
                Clear, only if you have not used it
              </button>
            ) : null}
          </p>
        ) : null}
        {ledger && exam.on ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!ready || !target || Boolean(exam.host && target !== exam.host)}
              onClick={() => void push({ action: "msf", host: globals.target, payload: "meterpreter", ok: false })}
              className={btn}
            >
              Record a failed Meterpreter run
            </button>
            <p className="text-sm text-muted">Uses Target IP. A failed run still locks that one machine.</p>
          </div>
        ) : null}
        {ledger && !exam.on && ledger.msf.length > 0 ? (
          <button type="button" disabled={!ready} onClick={() => void push({ action: "patch", clearMsf: true })} className={"mt-2 " + btn}>
            Clear the lab Metasploit ledger
          </button>
        ) : null}
        <ExamFlagTracker />
        <ExamTimeTracker />
        <div className="mt-4 border-t border-border pt-3">
          <p className="font-mono text-xs tracking-wide text-primary">SCOPE</p>
          <p className="mt-1 text-sm text-muted">The machines for this sitting. A list of hosts, or one subnet no wider than /24. The ledger is stored on this desk, not only in the browser.</p>
          {outside ? <p className="mt-2 text-sm text-fg">Target IP is outside the declared scope.</p> : null}
          {ledger ? (
            <ul className="mt-2 flex flex-col gap-1">
              {ledger.scope.map((entry) => (
                <li key={entry} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-mono text-fg">{entry}</span>
                  {examAttemptLocked(ledger) ? null : (
                    <button type="button" className="text-sm text-muted underline" onClick={() => void push({ action: "patch", scope: ledger.scope.filter((item) => item !== entry) })}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {ledger && examAttemptLocked(ledger) && ledger.scope.length > 0 ? (
            <p className="mt-1 text-sm text-muted">
              {ledger.scope.some((entry) => entry.includes("/"))
                ? "Scope is one subnet and cannot be narrowed after a Meterpreter attempt."
                : "Scope cannot be narrowed after a Meterpreter attempt. You can still add a machine."}
            </p>
          ) : null}
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!ledger || !scopeText.trim()) return;
              void push({ action: "patch", scope: [...ledger.scope, scopeText.trim()] }).then((result) => {
                if (!result.error) setScopeText("");
              });
            }}
          >
            <input className={control + " max-w-xs"} value={scopeText} onChange={(event) => setScopeText(event.target.value)} placeholder="10.10.10.0/24" spellCheck={false} disabled={!ready || !ledger} />
            <button type="submit" className={btn} disabled={!ready || !ledger}>
              Add to scope
            </button>
          </form>
        </div>
        <div className="mt-4 border-t border-border pt-3">
          <p className="font-mono text-xs tracking-wide text-primary">HOSTS</p>
          <p className="mt-1 text-sm text-muted">
            One row per machine. The box timer is time on that host. The exam timer above is the proctor clock. Ticks mark local.txt and proof.txt as captured. The flag boxes are the strings. Send to report copies the IP, hostname, and those strings onto the matching report host, or adds one. An empty string does not clear a value already in the report, and a write-up already there is kept.
            {ledger ? ` Ticked: ${ledger.hosts.filter((host) => host.flagLocal).length} local, ${ledger.hosts.filter((host) => host.flagProof).length} proof.` : ""}
          </p>
          {ledger ? (
            <ul className="mt-2 flex flex-col gap-3">
              {ledger.hosts.map((host) => (
                <HostRow key={host.ip} host={host} now={now} onPush={push} />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{ready ? "The ledger is not loaded." : "Loading the exam ledger from this desk."}</p>
          )}
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!hostText.trim()) return;
              void push({ action: "host", ip: hostText.trim() }).then((result) => {
                if (!result.error) setHostText("");
              });
            }}
          >
            <input className={control + " max-w-xs"} value={hostText} onChange={(event) => setHostText(event.target.value)} placeholder="10.10.10.10" spellCheck={false} disabled={!ready || !ledger} />
            <button type="submit" className={btn} disabled={!ready || !ledger}>
              Add host
            </button>
          </form>
        </div>
        {ledger && ledger.msf.length > 0 ? (
          <div className="mt-4 border-t border-border pt-3">
            <p className="font-mono text-xs tracking-wide text-primary">METASPLOIT LEDGER</p>
            <ul className="mt-2 flex flex-col gap-1">
              {ledger.msf.slice(-6).map((entry, index) => (
                <li key={`${entry.at}-${index}`} className="text-sm text-fg">
                  {when(entry.at)} {entry.ok ? "copied" : "failed"} {entry.payload} on {entry.host}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {ledger && ledger.audit.length > 0 ? (
          <div className="mt-4 border-t border-border pt-3">
            <p className="font-mono text-xs tracking-wide text-primary">AUDIT</p>
            <ul className="mt-2 flex flex-col gap-1">
              {ledger.audit.slice(-8).map((entry, index) => (
                <li key={`${entry.at}-${index}`} className="text-sm text-muted">
                  {when(entry.at)} {entry.kind}: {entry.detail}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <button type="button" className={btn} disabled={!ledger} onClick={() => ledger && downloadLedger(ledger)}>
            Download backup
          </button>
          <label className={btn + " cursor-pointer"}>
            Restore backup
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              disabled={!ready}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > 200_000) {
                  setProblem("That backup is too large.");
                  return;
                }
                void file.text().then((text) => {
                  try {
                    const parsed = JSON.parse(text) as unknown;
                    void push({ action: "replace", ledger: parsed });
                  } catch {
                    setProblem("That file is not JSON.");
                  }
                });
              }}
            />
          </label>
          <p className="text-sm text-muted">The backup is the ledger file. Restore checks it before it replaces this one.</p>
        </div>
      </div>
    </div>
  );
}
