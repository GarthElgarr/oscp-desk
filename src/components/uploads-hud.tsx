import { useEffect, useRef, useState } from "react";
import { deskFetch } from "@/lib/desk-fetch";
import {
  barHeights,
  cpuPercent,
  formatLoad,
  formatMemReadout,
  formatPercent,
  formatUptime,
  isSystemStats,
  sparklinePoints,
  type CpuTick,
  type SystemStats,
} from "@/lib/system-stats";

const POLL_MS = 2000;
const HISTORY = 32;
const BAR_COUNT = 7;

type HudView = {
  cpuPercent: number | null;
  cores: number;
  memPercent: number | null;
  memReadout: string;
  loadText: string;
  uptimeText: string;
  cpuHistory: number[];
  ramHistory: number[];
};

const EMPTY: HudView = {
  cpuPercent: null,
  cores: 0,
  memPercent: null,
  memReadout: "— / — GB",
  loadText: "— / — / —",
  uptimeText: "—",
  cpuHistory: [],
  ramHistory: [],
};

function pushSample(history: number[], value: number): number[] {
  const next = [...history, value];
  return next.length > HISTORY ? next.slice(next.length - HISTORY) : next;
}

function Meter({ percent }: { percent: number | null }) {
  const width = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  return (
    <svg className="xfer-meter" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="1" width="100" height="4" className="xfer-meter-track" />
      <rect x="0" y="1" width={width} height="4" className="xfer-meter-fill" />
    </svg>
  );
}

function Spark({ samples }: { samples: readonly number[] }) {
  return (
    <svg className="xfer-spark" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={sparklinePoints(samples, 120, 22)} />
    </svg>
  );
}

export function UploadsHud() {
  const [live, setLive] = useState(true);
  const [view, setView] = useState<HudView>(EMPTY);
  const prevCpu = useRef<CpuTick | null>(null);
  const cpuHistory = useRef<number[]>([]);
  const ramHistory = useRef<number[]>([]);

  useEffect(() => {
    let gone = false;
    let timer = 0;
    let warmup = 0;

    async function sample() {
      if (gone || !live || document.hidden) return;
      try {
        const response = await deskFetch("/api/system-stats", { cache: "no-store" });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        if (!isSystemStats(payload) || gone) return;
        applyStats(payload);
      } catch {
        /* keep the last good readout */
      }
    }

    function applyStats(stats: SystemStats) {
      const previous = prevCpu.current;
      prevCpu.current = stats.cpu.aggregate;
      const nextCpu = previous ? cpuPercent(previous, stats.cpu.aggregate) : null;
      if (nextCpu !== null) cpuHistory.current = pushSample(cpuHistory.current, nextCpu);
      ramHistory.current = pushSample(ramHistory.current, stats.mem.percent);
      setView({
        cpuPercent: nextCpu ?? viewCpuFallback(),
        cores: stats.cpu.cores,
        memPercent: stats.mem.percent,
        memReadout: formatMemReadout(stats.mem.usedBytes, stats.mem.totalBytes),
        loadText: formatLoad(stats.loadAvg),
        uptimeText: formatUptime(stats.uptimeSec),
        cpuHistory: cpuHistory.current,
        ramHistory: ramHistory.current,
      });
    }

    function viewCpuFallback(): number | null {
      const last = cpuHistory.current[cpuHistory.current.length - 1];
      return last === undefined ? null : last;
    }

    function arm() {
      window.clearInterval(timer);
      if (!live) return;
      timer = window.setInterval(() => {
        void sample();
      }, POLL_MS);
    }

    function onVisibility() {
      if (document.hidden) {
        window.clearInterval(timer);
        return;
      }
      if (!live) return;
      void sample();
      arm();
    }

    if (live && !document.hidden) {
      void sample();
      warmup = window.setTimeout(() => {
        void sample();
      }, 250);
      arm();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      gone = true;
      window.clearInterval(timer);
      window.clearTimeout(warmup);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [live]);

  const bars = barHeights(view.cpuHistory.length ? view.cpuHistory : view.ramHistory, BAR_COUNT);
  const wave = sparklinePoints(view.cpuHistory.length ? view.cpuHistory : view.ramHistory, 640, 32);

  return (
    <div className="xfer-band xfer-band-live">
      <div className="xfer-grid" />
      <svg className="xfer-wave" viewBox="0 0 640 32" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={wave} />
      </svg>
      <div className="xfer-bars" aria-hidden="true">
        {bars.map((height, index) => (
          <span key={index} style={{ height: `${height}%` }} />
        ))}
      </div>
      <button
        type="button"
        className="xfer-live"
        aria-pressed={live}
        onClick={() => setLive((current) => !current)}
      >
        {live ? "Live" : "Pause"}
      </button>
      <section className="xfer-win xfer-win-a" aria-label="CPU">
        <div className="xfer-readout">
          <p className="xfer-kicker">CPU</p>
          <p className="xfer-value">{formatPercent(view.cpuPercent)}</p>
          <p className="xfer-sub">{view.cores ? `${view.cores} cores` : "cores —"}</p>
          <Spark samples={view.cpuHistory} />
        </div>
      </section>
      <section className="xfer-win xfer-win-b" aria-label="Memory">
        <div className="xfer-readout">
          <p className="xfer-kicker">MEMORY</p>
          <p className="xfer-value">{formatPercent(view.memPercent)}</p>
          <p className="xfer-sub">{view.memReadout}</p>
          <Meter percent={view.memPercent} />
        </div>
      </section>
      <section className="xfer-win xfer-win-c" aria-label="Load and system">
        <div className="xfer-readout">
          <p className="xfer-kicker">LOAD / SYS</p>
          <p className="xfer-value xfer-value-sm">{view.loadText}</p>
          <p className="xfer-sub">1m / 5m / 15m</p>
          <p className="xfer-sub">up {view.uptimeText}</p>
        </div>
      </section>
    </div>
  );
}
