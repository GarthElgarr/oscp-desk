import { useEffect, useState, useSyncExternalStore } from "react";
import { JobList } from "@/components/job-list";
import {
  BLOODHOUND_INSTALL_NOTE,
  BLOODHOUND_UI_URL,
  bloodhoundPlan,
  bloodhoundStatusShape,
  type BloodhoundStatus,
} from "@/lib/bloodhound";
import { deskFetch } from "@/lib/desk-fetch";
import { getJobs, getJobsServer, launchJob, subscribeJobs } from "@/lib/live-jobs";

const START = bloodhoundPlan("start");
const STOP = bloodhoundPlan("stop");

export function BloodhoundCard() {
  const jobs = useSyncExternalStore(subscribeJobs, getJobs, getJobsServer);
  const running = jobs.some((job) => job.tool === "bloodhound" && job.running);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<BloodhoundStatus | null>(null);
  const [statusNote, setStatusNote] = useState("");

  async function checkStatus() {
    setChecking(true);
    setStatusNote("");
    try {
      const response = await deskFetch("/api/bloodhound");
      if (!response.ok) {
        setStatus(null);
        setStatusNote("BloodHound status did not load. Try Check status again.");
        return;
      }
      const body: unknown = await response.json();
      if (!bloodhoundStatusShape(body)) {
        setStatus(null);
        setStatusNote("BloodHound status did not load. Try Check status again.");
        return;
      }
      setStatus(body);
    } catch {
      setStatus(null);
      setStatusNote("BloodHound status did not load. Try Check status again.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void checkStatus();
  }, []);

  async function run(action: "start" | "stop") {
    const plan = action === "stop" ? STOP : START;
    await launchJob("/api/bloodhound", { action }, { tool: "bloodhound", title: plan.title, command: plan.command });
    window.setTimeout(() => void checkStatus(), 1200);
  }

  const live = status?.running === true;
  const label = status == null ? "Checking 127.0.0.1:8080" : live ? "Running on 127.0.0.1:8080" : "Not running yet";

  return (
    <article id="panel-bloodhound" className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Active Directory</p>
        <h2 className="text-lg font-semibold">BloodHound</h2>
        <p className="mt-1 text-sm text-muted">
          Start BloodHound Community Edition on this Kali machine, then open the login page. Collect with bloodhound-python
          in the builder below, and drop the zip into BloodHound.
        </p>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={"inline-flex min-h-8 items-center rounded-full border px-3 font-mono text-xs " + (live ? "border-alive bg-alive-bg text-alive" : "border-border text-muted")}
            data-bloodhound-status
          >
            {label}
          </span>
          <button
            type="button"
            onClick={() => void checkStatus()}
            disabled={checking}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
          >
            {checking ? "Checking…" : "Check status"}
          </button>
        </div>
        {statusNote ? <p className="text-sm text-muted">{statusNote}</p> : null}
        {status && !status.cliAvailable ? (
          <p className="text-sm text-muted">bloodhound-cli is not on PATH. {BLOODHOUND_INSTALL_NOTE}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void run("start")}
            disabled={running}
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40"
          >
            {running ? "BloodHound is running" : "Start BloodHound"}
          </button>
          <button
            type="button"
            onClick={() => void run("stop")}
            className="inline-flex min-h-11 items-center rounded-lg border border-dead px-3 text-sm text-dead"
          >
            Stop BloodHound
          </button>
          <a
            href={BLOODHOUND_UI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
          >
            Open BloodHound
          </a>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(START.command).then(
                () => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1200);
                },
                () => setCopied(false),
              );
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
          >
            {copied ? "Copied" : "Copy command"}
          </button>
        </div>
        <p className="font-mono text-xs text-muted">{START.command}</p>
        <p className="text-sm text-muted">
          On Kali, Start runs bloodhound-cli containers up and Stop runs bloodhound-cli containers down. This preview is not
          Kali, so the same click only prints that command. {BLOODHOUND_INSTALL_NOTE} Leaving this page does not stop the
          containers. Kill and Remove are on the run, and every run is also under Runs.
        </p>
        <JobList tool="bloodhound" />
      </div>
    </article>
  );
}
