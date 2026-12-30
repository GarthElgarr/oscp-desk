import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { deskFetch } from "@/lib/desk-fetch";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { subscribeJobs, getJobs, getJobsServer } from "@/lib/live-jobs";
import { parseOpenPorts, type OpenPort } from "@/lib/nmap-ports";
import { coverageWorkspaceKey, evaluateCoverage, type CoveragePort } from "@/lib/coverage";
import {
  dismissCoverageNudge,
  dismissedFor,
  getCoverageDismissals,
  getCoverageDismissalsServer,
  reloadCoverageDismissals,
  restoreCoverageWorkspace,
  subscribeCoverageDismissals,
} from "@/lib/coverage-dismiss";
import { DESK_BACKUP_EVENT } from "@/lib/desk-backup";
import { NEW_BOX_EVENT } from "@/lib/new-box";

const MAX_SAVED_SCANS = 12;

/**
 * Methodology coverage: a quiet list of "in play, but not marked yet" nudges
 * for the current target. Each nudge opens its card or can be dismissed.
 */
export function CoverageTracker({
  done,
  unsure,
  hidden,
  onOpenCard,
}: {
  done: ReadonlySet<string>;
  unsure: ReadonlySet<string>;
  hidden: ReadonlySet<string>;
  onOpenCard: (cardId: string, section: string) => void;
}) {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const jobs = useSyncExternalStore(subscribeJobs, getJobs, getJobsServer);
  const dismissals = useSyncExternalStore(
    subscribeCoverageDismissals,
    getCoverageDismissals,
    getCoverageDismissalsServer,
  );
  const [savedPorts, setSavedPorts] = useState<OpenPort[]>([]);

  const scanStamp = jobs
    .filter((job) => job.tool === "nmap" || job.tool === "udp")
    .map((job) => `${job.id}:${job.running ? "1" : "0"}`)
    .join("|");

  useEffect(() => {
    let cancelled = false;
    async function loadSaved() {
      try {
        const listResponse = await deskFetch("/api/nmap");
        if (!listResponse.ok) return;
        const body = (await listResponse.json()) as { names?: unknown };
        const names = Array.isArray(body.names)
          ? body.names
              .filter((name): name is string => typeof name === "string")
              .slice(0, MAX_SAVED_SCANS)
          : [];
        const texts = await Promise.all(
          names.map(async (name) => {
            try {
              const response = await deskFetch(`/api/nmap?name=${encodeURIComponent(name)}&raw=1`);
              return response.ok ? await response.text() : "";
            } catch {
              return "";
            }
          }),
        );
        if (!cancelled) setSavedPorts(texts.flatMap((text) => parseOpenPorts(text)));
      } catch {
        // Saved scans are optional. Ticks and live runs still drive the list.
      }
    }
    void loadSaved();
    return () => {
      cancelled = true;
    };
  }, [scanStamp]);

  useEffect(() => {
    function refresh() {
      reloadCoverageDismissals();
    }
    window.addEventListener(DESK_BACKUP_EVENT, refresh);
    window.addEventListener(NEW_BOX_EVENT, refresh);
    return () => {
      window.removeEventListener(DESK_BACKUP_EVENT, refresh);
      window.removeEventListener(NEW_BOX_EVENT, refresh);
    };
  }, []);

  const ports = useMemo<CoveragePort[]>(() => {
    const fromJobs = jobs
      .filter((job) => job.tool === "nmap" || job.tool === "udp")
      .flatMap((job) => parseOpenPorts(job.output));
    return [...fromJobs, ...savedPorts];
  }, [jobs, savedPorts]);

  const workspace = coverageWorkspaceKey(globals.target);
  const dismissed = dismissedFor(dismissals, workspace);

  const all = useMemo(
    () => evaluateCoverage({ done, unsure, ports, hidden }),
    [done, unsure, ports, hidden],
  );
  const visible = all.filter((nudge) => !dismissed.includes(nudge.id));
  const hiddenCount = all.length - visible.length;

  if (all.length === 0) return null;

  const targetLabel = globals.target.trim();

  return (
    <section
      data-coverage-tracker
      aria-label="Methodology coverage"
      className="rounded-lg border border-border bg-surface px-3 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-widest text-primary">
          COVERAGE{visible.length ? ` · ${visible.length} to look at` : ""}
        </p>
        <p className="font-mono text-xs text-muted">
          {targetLabel ? `Target ${targetLabel}` : "Current box"}
        </p>
      </div>
      {visible.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {visible.map((nudge) => (
            <li
              key={nudge.id}
              data-coverage-nudge={nudge.id}
              className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-bg px-2.5 py-1.5"
            >
              <span className="shrink-0 rounded border border-border px-1.5 py-0.5 font-mono text-xs text-muted">
                {nudge.service}
              </span>
              <button
                type="button"
                onClick={() => onOpenCard(nudge.openCard, nudge.section)}
                className="min-w-0 flex-1 text-left text-sm text-fg hover:underline"
                title={`Open ${nudge.section}`}
              >
                {nudge.text} <span className="font-mono text-xs text-muted">({nudge.because})</span>
              </button>
              <button
                type="button"
                onClick={() => dismissCoverageNudge(workspace, nudge.id)}
                className="inline-flex min-h-8 shrink-0 items-center rounded-md border border-border px-2 text-xs text-muted"
                aria-label={`Dismiss: ${nudge.text}`}
              >
                Dismiss
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">
          Every coverage nudge for this target is dismissed.
        </p>
      )}
      {hiddenCount > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted">
            {hiddenCount} dismissed for {targetLabel ? `target ${targetLabel}` : "this box"}.
          </p>
          <button
            type="button"
            onClick={() => {
              restoreCoverageWorkspace(workspace);
            }}
            className="inline-flex min-h-8 items-center rounded-md border border-border px-2 text-xs text-muted"
          >
            Restore dismissed
          </button>
        </div>
      ) : null}
    </section>
  );
}
