import { useEffect, useState, useSyncExternalStore } from "react";
import { getExamFlags, getExamFlagsServer, subscribeExamFlags } from "@/lib/exam-flags";
import {
  TIMELINE_TARGETS,
  appendLogEntry,
  examElapsedMs,
  formatDuration,
  formatStamp,
  getExamTimeline,
  getExamTimelineServer,
  isExamRunning,
  pauseExamClock,
  publishTimelineToReport,
  removeLogEntry,
  resetExamTimeline,
  setActiveTarget,
  startExamClock,
  subscribeExamTimeline,
  targetBaseLabel,
  targetElapsedMs,
  timelineTargetLabel,
  updateExamTimeline,
  type TimelineTargetId,
} from "@/lib/exam-timeline";

const control = "min-h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const btn =
  "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg";
const btnOn =
  "inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg";

/** Home panel for the exam clock, per-target time, and the timestamped activity log. */
export function ExamTimeTracker() {
  const timeline = useSyncExternalStore(
    subscribeExamTimeline,
    getExamTimeline,
    getExamTimelineServer,
  );
  const flags = useSyncExternalStore(subscribeExamFlags, getExamFlags, getExamFlagsServer);
  const [now, setNow] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [tag, setTag] = useState<TimelineTargetId | "" | "active">("active");
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState("");
  const running = isExamRunning(timeline);

  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  // Before hydration the clock shows banked time only, so server and client markup match.
  const at = now ?? timeline.runningSince ?? 0;
  const started = timeline.startedAt !== null;

  function addEntry() {
    const value = text.trim();
    if (!value) {
      setStatus("Type a log entry first");
      return;
    }
    const target = tag === "active" ? timeline.activeTarget : tag === "" ? null : tag;
    updateExamTimeline((current) => appendLogEntry(current, value, target, Date.now(), "manual"));
    setText("");
    setNow(Date.now());
  }

  function feedReport() {
    if (!timelineHasContent()) {
      setStatus("Start the clock or add a log entry first");
      return;
    }
    try {
      publishTimelineToReport(timeline, Date.now(), flags);
      setStatus("Timeline added to Report, section 4 Methodologies");
    } catch {
      setStatus("The report could not be saved in this browser.");
    }
  }

  function timelineHasContent(): boolean {
    return started || timeline.log.length > 0;
  }

  return (
    <div data-exam-time-tracker className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs tracking-wide text-primary">EXAM TIME TRACKER</p>
        <p className="rounded-lg border border-primary bg-raised px-2 py-1 font-mono text-xs tracking-wide text-fg">
          {running ? "RUNNING" : started ? "PAUSED" : "NOT STARTED"}
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">
        A running exam clock, time spent on each target, and a timestamped activity log. Pick the
        active target so its time counts while the clock runs. Flags ticked in the Exam Flag Tracker
        are logged here automatically.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <p
          className="font-mono text-3xl tabular-nums text-fg"
          aria-label="Exam clock"
          data-exam-clock
        >
          {formatDuration(examElapsedMs(timeline, at))}
        </p>
        <button
          type="button"
          className={running ? btn : btnOn}
          onClick={() => {
            const t = Date.now();
            updateExamTimeline((current) =>
              isExamRunning(current) ? pauseExamClock(current, t) : startExamClock(current, t),
            );
            setNow(t);
          }}
        >
          {running ? "Pause" : started ? "Resume" : "Start"}
        </button>
        {timeline.startedAt !== null ? (
          <p className="text-sm text-muted">Started {formatStamp(timeline.startedAt)}</p>
        ) : null}
      </div>

      <div className="mt-3">
        <p className="font-mono text-xs tracking-wide text-muted">ACTIVE TARGET</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Active target">
          {TIMELINE_TARGETS.map((target) => {
            const active = timeline.activeTarget === target.id;
            return (
              <button
                key={target.id}
                type="button"
                aria-pressed={active}
                className={active ? btnOn : btn}
                onClick={() => {
                  const t = Date.now();
                  updateExamTimeline((current) =>
                    setActiveTarget(current, active ? null : target.id, t),
                  );
                  setNow(t);
                }}
              >
                {timelineTargetLabel(target.id, flags)}
              </button>
            );
          })}
        </div>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {TIMELINE_TARGETS.map((target) => (
            <li
              key={target.id}
              className={
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-1 text-sm " +
                (timeline.activeTarget === target.id ? "border-primary" : "border-border")
              }
            >
              <span className="text-fg">{targetBaseLabel(target.id)}</span>
              <span className="font-mono tabular-nums text-fg">
                {formatDuration(targetElapsedMs(timeline, target.id, at))}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3">
        <p className="font-mono text-xs tracking-wide text-muted">ACTIVITY LOG</p>
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addEntry();
          }}
        >
          <input
            className={control + " min-w-48 flex-1"}
            value={text}
            maxLength={200}
            placeholder="e.g. foothold on MS01"
            aria-label="Log entry"
            onChange={(event) => setText(event.target.value)}
          />
          <select
            className={control}
            value={tag}
            aria-label="Log entry target"
            onChange={(event) => setTag(event.target.value as TimelineTargetId | "" | "active")}
          >
            <option value="active">
              Active target
              {timeline.activeTarget ? ` (${targetBaseLabel(timeline.activeTarget)})` : " (none)"}
            </option>
            <option value="">No target</option>
            {TIMELINE_TARGETS.map((target) => (
              <option key={target.id} value={target.id}>
                {targetBaseLabel(target.id)}
              </option>
            ))}
          </select>
          <button type="submit" className={btn}>
            Add entry
          </button>
        </form>
        {timeline.log.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No log entries yet.</p>
        ) : (
          <ol className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto" data-exam-timeline-log>
            {timeline.log.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-1 text-sm"
              >
                <span className="font-mono text-xs text-muted">{formatStamp(entry.at)}</span>
                {entry.target ? (
                  <span className="rounded border border-border px-1 font-mono text-xs text-fg">
                    {timelineTargetLabel(entry.target, flags)}
                  </span>
                ) : null}
                <span className="flex-1 text-fg">{entry.text}</span>
                <button
                  type="button"
                  className="text-xs text-muted underline"
                  aria-label={`Remove log entry: ${entry.text}`}
                  onClick={() => updateExamTimeline((current) => removeLogEntry(current, entry.id))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={feedReport}>
          Add timeline to Report
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (!confirmReset) {
              setConfirmReset(true);
              return;
            }
            resetExamTimeline();
            setConfirmReset(false);
            setStatus("Time tracker reset");
          }}
        >
          {confirmReset ? "Confirm reset" : "Reset time tracker"}
        </button>
        {confirmReset ? (
          <button
            type="button"
            className={btn + " text-muted"}
            onClick={() => setConfirmReset(false)}
          >
            Cancel
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted">
        Add timeline to Report writes this timeline into section 4, Methodologies. Feeding it again
        replaces the earlier timeline block and leaves the rest of the section as written.
      </p>
      {status ? (
        <p className="mt-2 text-sm text-fg" role="status">
          {status}
        </p>
      ) : null}
    </div>
  );
}
