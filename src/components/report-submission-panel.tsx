import { useEffect, useSyncExternalStore } from "react";
import {
  EXAM_FLAGS_KEY,
  getExamFlags,
  getExamFlagsServer,
  reloadExamFlags,
  subscribeExamFlags,
} from "@/lib/exam-flags";
import { flagChecklist, type ReportCounts, type SubmissionManifest } from "@/lib/report-submission";

/** Live view of the Exam Flag Tracker: each of the nine required flags and the running total. */
export function ReportFlagChecklist() {
  const tracker = useSyncExternalStore(subscribeExamFlags, getExamFlags, getExamFlagsServer);

  // The tracker may be ticked in another tab (the desk, or the report on its own).
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === EXAM_FLAGS_KEY) reloadExamFlags();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const list = flagChecklist(tracker);
  const groups: { key: "standalone" | "ad"; title: string; count: string }[] = [
    {
      key: "standalone",
      title: "STANDALONE",
      count: `${list.standaloneCaptured} / ${list.standaloneRequired}`,
    },
    { key: "ad", title: "AD SET", count: `${list.adCaptured} / ${list.adRequired}` },
  ];

  return (
    <section
      data-report-flag-checklist
      aria-label="Flags captured versus required"
      className="rounded-lg border border-border bg-bg px-3 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-muted">FLAGS CAPTURED VS REQUIRED</p>
        <p
          data-report-flag-total
          className={
            "rounded-lg border px-2 py-1 font-mono text-xs tracking-wide " +
            (list.complete ? "border-alive text-alive" : "border-primary text-fg")
          }
        >
          {list.badge}
        </p>
      </div>
      <p className="mt-1 text-xs text-muted">
        Follows the Exam Flag Tracker and updates as you tick flags there. {list.captured} of{" "}
        {list.required} required flags captured.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {groups.map((group) => (
          <div key={group.key}>
            <p className="whitespace-nowrap font-mono text-xs tracking-wide text-muted">
              {group.title} · {group.count}
            </p>
            <ul className="mt-1 flex flex-col gap-1">
              {list.items
                .filter((item) => item.group === group.key)
                .map((item) => (
                  <li
                    key={item.id}
                    data-flag-captured={item.captured ? "yes" : "no"}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className={
                        "inline-block w-4 text-center font-mono " +
                        (item.captured ? "text-alive" : "text-muted")
                      }
                    >
                      {item.captured ? "✓" : "○"}
                    </span>
                    <span className="text-fg">
                      {item.host} · {item.flag}
                    </span>
                    {item.note ? (
                      <span className="font-mono text-xs text-muted">{item.note}</span>
                    ) : null}
                    <span
                      className={"ml-auto text-xs " + (item.captured ? "text-alive" : "text-muted")}
                    >
                      {item.captured ? "Captured" : "Not yet"}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Word and screenshot counts for the current report. */
export function ReportCountsLine({ counts }: { counts: ReportCounts }) {
  const words = `${counts.words.toLocaleString("en-GB")} word${counts.words === 1 ? "" : "s"}`;
  const shots = `${counts.screenshots} screenshot${counts.screenshots === 1 ? "" : "s"}`;
  const missing =
    counts.screenshotsLoaded !== null && counts.screenshotsLoaded < counts.screenshots
      ? ` (${counts.screenshots - counts.screenshotsLoaded} without a saved image)`
      : "";
  return (
    <p data-report-counts className="font-mono text-xs tracking-wide text-muted">
      REPORT SIZE · {words} · {shots}
      {counts.screenshots === 0 ? " (none yet)" : missing}
    </p>
  );
}

/** Note under the export buttons describing what the submission ZIP will contain. */
export function SubmissionZipNote({ manifest }: { manifest: SubmissionManifest | null }) {
  if (!manifest) return null;
  return (
    <p data-submission-zip-note className="text-xs text-muted">
      Submission ZIP ({manifest.zipName}): {manifest.reportFiles.join(", ")}
      {manifest.includedShots > 0
        ? `, plus ${manifest.includedShots} screenshot${manifest.includedShots === 1 ? "" : "s"} in screenshots/`
        : ""}
      . {manifest.note}
    </p>
  );
}
