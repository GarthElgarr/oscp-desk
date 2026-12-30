import { useEffect, useState, useSyncExternalStore } from "react";
import {
  AD_MACHINES,
  examFlagBadge,
  examFlagDetail,
  getExamFlags,
  getExamFlagsServer,
  publishExamFlagsToReport,
  pullExamFlagsNote,
  resetExamFlags,
  setAdNote,
  setAdProof,
  setAdProofValue,
  setStandaloneFlag,
  setStandaloneLocalValue,
  setStandaloneNote,
  setStandaloneProofValue,
  subscribeExamFlags,
  updateExamFlags,
  type AdMachineId,
} from "@/lib/exam-flags";
import { logCapturedFlags } from "@/lib/exam-timeline";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const flagControl = control + " font-mono text-xs";
const btn = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg";

/** Home panel for ticking captured exam flags. No timer and no point bar. */
export function ExamFlagTracker() {
  const tracker = useSyncExternalStore(subscribeExamFlags, getExamFlags, getExamFlagsServer);

  /** Save a tracker change, then log any flag that just went from open to captured. */
  function saveTracker(next: typeof tracker) {
    const before = tracker;
    const after = updateExamFlags(next);
    logCapturedFlags(before, after);
  }
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  function sendRow(index?: 0 | 1 | 2, adId?: AdMachineId) {
    try {
      const result = publishExamFlagsToReport(tracker, index, adId);
      if (result.pulled === 0) {
        setStatus("Add a hostname or IP first");
        return;
      }
      setStatus(index !== undefined || adId ? "Sent to Report" : pullExamFlagsNote(result.pulled));
    } catch {
      setStatus("The report could not be saved in this browser.");
    }
  }

  return (
    <div data-exam-flag-tracker className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-primary">EXAM FLAG TRACKER</p>
        <div className="flex flex-wrap items-center gap-2">
          <p className="rounded-lg border border-primary bg-raised px-2 py-1 font-mono text-xs tracking-wide text-fg">
            {examFlagBadge(tracker)}
          </p>
          <button type="button" className={btn} onClick={() => sendRow()}>
            Pull all into report
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm text-muted">
        Tick local.txt and proof.txt as you capture them, or paste the flag strings. {examFlagDetail(tracker)}. This is
        flag progress for the sitting, not a score.
      </p>
      {status ? (
        <p className="mt-2 text-sm text-fg" role="status">
          {status}
        </p>
      ) : null}
      <ul className="mt-3 flex flex-col gap-2">
        {tracker.standalones.map((row, index) => {
          const n = (index + 1) as 1 | 2 | 3;
          const slot = index as 0 | 1 | 2;
          return (
            <li key={`standalone-${n}`} className="rounded-lg border border-border px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-28 font-mono text-xs tracking-wide text-muted">STANDALONE {n}</p>
                <input
                  className={control + " max-w-xs flex-1"}
                  value={row.note}
                  placeholder="hostname or IP"
                  spellCheck={false}
                  aria-label={`Standalone ${n} hostname or IP`}
                  onChange={(event) => saveTracker(setStandaloneNote(tracker, slot, event.target.value))}
                />
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={row.local}
                    onChange={(event) => saveTracker(setStandaloneFlag(tracker, slot, "local", event.target.checked))}
                  />
                  local.txt
                </label>
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={row.proof}
                    onChange={(event) => saveTracker(setStandaloneFlag(tracker, slot, "proof", event.target.checked))}
                  />
                  proof.txt
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  className={flagControl + " max-w-xs flex-1"}
                  value={row.localValue}
                  placeholder="paste local.txt"
                  spellCheck={false}
                  aria-label={`Standalone ${n} local.txt`}
                  onChange={(event) => saveTracker(setStandaloneLocalValue(tracker, slot, event.target.value))}
                />
                <input
                  className={flagControl + " max-w-xs flex-1"}
                  value={row.proofValue}
                  placeholder="paste proof.txt"
                  spellCheck={false}
                  aria-label={`Standalone ${n} proof.txt`}
                  onChange={(event) => saveTracker(setStandaloneProofValue(tracker, slot, event.target.value))}
                />
                <button type="button" className={btn} onClick={() => sendRow(slot)}>
                  Send to report
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 rounded-lg border border-border px-3 py-2">
        <p className="font-mono text-xs tracking-wide text-muted">AD SET</p>
        <ul className="mt-2 flex flex-col gap-2">
          {AD_MACHINES.map((machine) => {
            const row = tracker.ad.find((item) => item.id === machine.id) ?? {
              id: machine.id,
              note: "",
              proof: false,
              proofValue: "",
            };
            return (
              <li key={machine.id} className="rounded-lg border border-border px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-28 font-mono text-xs tracking-wide text-muted">{machine.label.toUpperCase()}</p>
                  <input
                    className={control + " max-w-xs flex-1"}
                    value={row.note}
                    placeholder="hostname or IP"
                    spellCheck={false}
                    aria-label={`${machine.label} hostname or IP`}
                    onChange={(event) => saveTracker(setAdNote(tracker, machine.id, event.target.value))}
                  />
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                    <input
                      type="checkbox"
                      checked={row.proof}
                      onChange={(event) => saveTracker(setAdProof(tracker, machine.id, event.target.checked))}
                    />
                    proof.txt
                  </label>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    className={flagControl + " max-w-xs flex-1"}
                    value={row.proofValue}
                    placeholder="paste proof.txt"
                    spellCheck={false}
                    aria-label={`${machine.label} proof.txt`}
                    onChange={(event) => saveTracker(setAdProofValue(tracker, machine.id, event.target.value))}
                  />
                  <button type="button" className={btn} onClick={() => sendRow(undefined, machine.id)}>
                    Send to report
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => sendRow()}>
          Pull all into report
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (!confirmReset) {
              setConfirmReset(true);
              return;
            }
            resetExamFlags();
            setConfirmReset(false);
          }}
        >
          {confirmReset ? "Confirm reset" : "Reset tracker"}
        </button>
        {confirmReset ? (
          <button type="button" className={btn + " text-muted"} onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
        ) : null}
      </div>
    </div>
  );
}
