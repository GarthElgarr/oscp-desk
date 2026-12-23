import { useState, useSyncExternalStore } from "react";
import {
  AD_MACHINES,
  examFlagBadge,
  examFlagDetail,
  getExamFlags,
  getExamFlagsServer,
  resetExamFlags,
  setAdNote,
  setAdProof,
  setStandaloneFlag,
  setStandaloneNote,
  subscribeExamFlags,
  updateExamFlags,
} from "@/lib/exam-flags";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const btn = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg";

/** Home panel for ticking captured exam flags. No timer and no point bar. */
export function ExamFlagTracker() {
  const tracker = useSyncExternalStore(subscribeExamFlags, getExamFlags, getExamFlagsServer);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div data-exam-flag-tracker className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-primary">EXAM FLAG TRACKER</p>
        <p className="rounded-lg border border-primary bg-raised px-2 py-1 font-mono text-xs tracking-wide text-fg">
          {examFlagBadge(tracker)}
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">
        Tick local.txt and proof.txt as you capture them. {examFlagDetail(tracker)}. This is flag progress for the sitting, not a score.
      </p>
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
                  onChange={(event) => updateExamFlags(setStandaloneNote(tracker, slot, event.target.value))}
                />
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={row.local}
                    onChange={(event) => updateExamFlags(setStandaloneFlag(tracker, slot, "local", event.target.checked))}
                  />
                  local.txt
                </label>
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={row.proof}
                    onChange={(event) => updateExamFlags(setStandaloneFlag(tracker, slot, "proof", event.target.checked))}
                  />
                  proof.txt
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 rounded-lg border border-border px-3 py-2">
        <p className="font-mono text-xs tracking-wide text-muted">AD SET</p>
        <ul className="mt-2 flex flex-col gap-2">
          {AD_MACHINES.map((machine) => {
            const row = tracker.ad.find((item) => item.id === machine.id) ?? { id: machine.id, note: "", proof: false };
            return (
              <li key={machine.id} className="flex flex-wrap items-center gap-2">
                <p className="min-w-28 font-mono text-xs tracking-wide text-muted">{machine.label.toUpperCase()}</p>
                <input
                  className={control + " max-w-xs flex-1"}
                  value={row.note}
                  placeholder="hostname or IP"
                  spellCheck={false}
                  aria-label={`${machine.label} hostname or IP`}
                  onChange={(event) => updateExamFlags(setAdNote(tracker, machine.id, event.target.value))}
                />
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={row.proof}
                    onChange={(event) => updateExamFlags(setAdProof(tracker, machine.id, event.target.checked))}
                  />
                  proof.txt
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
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
