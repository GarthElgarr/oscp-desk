import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import {
  LIGOLO_SANITY_KEY,
  emptyLigoloChecks,
  ligoloCheckedCount,
  ligoloSanityPlan,
  parseLigoloChecks,
  resetLigoloChecks,
  toggleLigoloCheck,
  type LigoloSanityChecks,
  type LigoloSanityId,
  type LigoloSanityOs,
} from "@/lib/ligolo-sanity";
import { useGlobalField } from "@/lib/use-global-field";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          },
          () => setCopied(false),
        );
      }}
      className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg"
    >
      <Copy className="size-3.5" aria-hidden="true" />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function readStoredChecks(): LigoloSanityChecks {
  if (typeof window === "undefined") return emptyLigoloChecks();
  try {
    return parseLigoloChecks(window.localStorage.getItem(LIGOLO_SANITY_KEY));
  } catch {
    return emptyLigoloChecks();
  }
}

function writeStoredChecks(state: LigoloSanityChecks) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIGOLO_SANITY_KEY, JSON.stringify(state));
  } catch {
    /* private mode can refuse storage */
  }
}

export function LigoloSanityCard() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const [kali, setKali] = useGlobalField(globals.localIp);
  const [subnet, setSubnet] = useState("172.16.0.0/24");
  const [proxyPort, setProxyPort] = useState("11601");
  const [callbackPort, setCallbackPort] = useState("443");
  const [penelopePort, setPenelopePort] = useState("443");
  const [os, setOs] = useState<LigoloSanityOs>("linux");
  const [checks, setChecks] = useState<LigoloSanityChecks>(emptyLigoloChecks);

  useEffect(() => {
    setChecks(readStoredChecks());
  }, []);

  const plan = useMemo(
    () => ligoloSanityPlan({ kali, subnet, proxyPort, callbackPort, penelopePort, os }),
    [kali, subnet, proxyPort, callbackPort, penelopePort, os],
  );

  function persist(next: LigoloSanityChecks) {
    setChecks(next);
    writeStoredChecks(next);
  }

  return (
    <article id="ligolo-sanity" className="min-w-0 overflow-visible rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Checklist</p>
        <h2 className="text-lg font-semibold">Ligolo-ng sanity check</h2>
        <p className="mt-1 text-sm text-muted">
          Five checks after the tunnel builder. Tick each one when the command matches. This does not start Ligolo. You
          run the commands.
        </p>
      </div>

      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">KALI IP</span>
          <input
            className={control}
            value={kali}
            onChange={(event) => setKali(event.target.value)}
            placeholder="10.10.10.10"
            inputMode="decimal"
            spellCheck={false}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">SUBNET</span>
          <input
            className={control}
            value={subnet}
            onChange={(event) => setSubnet(event.target.value)}
            placeholder="172.16.0.0/24"
            spellCheck={false}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PROXY PORT</span>
          <input
            className={control}
            value={proxyPort}
            onChange={(event) => setProxyPort(event.target.value)}
            inputMode="numeric"
            spellCheck={false}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PIVOT OS</span>
          <select className={control} value={os} onChange={(event) => setOs(event.target.value as LigoloSanityOs)}>
            <option value="linux">Linux · ligolo_agent</option>
            <option value="windows">Windows · ligolo_agent.exe</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">CALLBACK PORT ON THE PIVOT</span>
          <input
            className={control}
            value={callbackPort}
            onChange={(event) => setCallbackPort(event.target.value)}
            inputMode="numeric"
            spellCheck={false}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PENELOPE PORT ON KALI</span>
          <input
            className={control}
            value={penelopePort}
            onChange={(event) => setPenelopePort(event.target.value)}
            inputMode="numeric"
            spellCheck={false}
          />
        </label>
      </div>

      {plan.notes.length > 0 ? (
        <ul className="flex flex-col gap-1 px-4 pb-3 text-sm text-primary">
          {plan.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 px-4">
        <p className="font-mono text-xs tracking-wide text-muted">
          {ligoloCheckedCount(checks)} / {plan.steps.length} checked
        </p>
        <button
          type="button"
          onClick={() => persist(resetLigoloChecks())}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted hover:text-fg"
        >
          Reset checks
        </button>
      </div>

      <ol className="flex flex-col gap-3 px-4 py-4">
        {plan.steps.map((step, index) => {
          const id = step.id as LigoloSanityId;
          const checked = checks[id] === true;
          return (
            <li key={step.id} className="rounded-lg border border-border bg-bg p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <label className="flex min-w-0 flex-1 items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => persist(toggleLigoloCheck(checks, id))}
                    className="mt-1 size-4 shrink-0"
                  />
                  <span>
                    <span className="font-mono text-xs text-primary">
                      {index + 1}. {step.where}
                    </span>
                    <span className={"mt-0.5 block font-semibold " + (checked ? "text-muted" : "text-fg")}>{step.title}</span>
                  </span>
                </label>
                <CopyButton text={step.cmd} />
              </div>
              <p className="mt-2 text-sm text-muted">{step.why}</p>
              <pre className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 font-mono text-xs leading-relaxed text-fg">
                {step.cmd}
              </pre>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
