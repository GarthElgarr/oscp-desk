import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DESK_BACKUP_EVENT } from "@/lib/desk-backup";
import { deskFetch } from "@/lib/desk-fetch";
import {
  NET_TRAFFIC_ALL,
  NET_TRAFFIC_STYLE_DEFAULT,
  NET_TRAFFIC_STYLE_LABEL,
  arcPath,
  clampRatio,
  cycleNetTrafficStyle,
  eqLitSegments,
  formatBytesPerSec,
  formatPacketsPerSec,
  gaugeValueAngle,
  peakHoldCaps,
  polarPoint,
  pushCapped,
  rateBetween,
  readNetTrafficStyle,
  rollingPeakBps,
  seriesPeak,
  sharedScale,
  sparkArea,
  sparkPoints,
  sparkPointsScaled,
  sumInterfaces,
  type NetIfaceCounters,
  type NetTrafficRate,
  type NetTrafficSnapshot,
  type NetTrafficStyle,
  type NetTrafficTotals,
} from "@/lib/net-traffic";

const SPARK_W = 220;
const SPARK_H = 44;
const SCOPE_H = 62;
const EQ_H = 72;
const EQ_SEGMENTS = 7;
const EQ_SLICES = 14;
const ZERO_RATE: NetTrafficRate = { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 };
const SCOPE_RX = "#3ee0d0";
const SCOPE_TX = "#e0b15a";
const LED_RX = "#7dcaa0";
const LED_TX = "#d4a054";
const LED_OFF = "#314038";
const GAUGE_TRACK = "#4a5c50";

function parseSnapshot(body: unknown): NetTrafficSnapshot | null {
  if (!body || typeof body !== "object") return null;
  const timestampMs = "timestampMs" in body && typeof body.timestampMs === "number" ? body.timestampMs : NaN;
  if (!Number.isFinite(timestampMs)) return null;
  const available = "available" in body ? body.available === true : true;
  const raw = "interfaces" in body && Array.isArray(body.interfaces) ? body.interfaces : [];
  const interfaces: NetIfaceCounters[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const name = "name" in row && typeof row.name === "string" ? row.name : "";
    const rxBytes = "rxBytes" in row && typeof row.rxBytes === "number" ? row.rxBytes : NaN;
    const rxPackets = "rxPackets" in row && typeof row.rxPackets === "number" ? row.rxPackets : NaN;
    const txBytes = "txBytes" in row && typeof row.txBytes === "number" ? row.txBytes : NaN;
    const txPackets = "txPackets" in row && typeof row.txPackets === "number" ? row.txPackets : NaN;
    if (!name || ![rxBytes, rxPackets, txBytes, txPackets].every((n) => Number.isFinite(n) && n >= 0)) continue;
    interfaces.push({ name, rxBytes, rxPackets, txBytes, txPackets });
  }
  return { timestampMs, available, interfaces };
}

function lastSlices(values: readonly number[], count: number): number[] {
  return values.length > count ? values.slice(values.length - count) : values.slice();
}

function ClassicSpark({ txSeries, rxSeries }: { txSeries: number[]; rxSeries: number[] }) {
  return (
    <svg
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      width="100%"
      height={SPARK_H}
      className="mt-1.5 block"
      role="img"
      aria-label="TX and RX throughput sparkline"
    >
      <rect x="0" y="0" width={SPARK_W} height={SPARK_H} fill="transparent" />
      {rxSeries.length ? (
        <polygon points={sparkArea(rxSeries, SPARK_W, SPARK_H)} fill="color-mix(in srgb, var(--color-alive) 22%, transparent)" />
      ) : null}
      {txSeries.length ? (
        <polygon points={sparkArea(txSeries, SPARK_W, SPARK_H)} fill="color-mix(in srgb, var(--color-primary) 22%, transparent)" />
      ) : null}
      {rxSeries.length ? (
        <polyline
          points={sparkPoints(rxSeries, SPARK_W, SPARK_H)}
          fill="none"
          stroke="var(--color-alive)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {txSeries.length ? (
        <polyline
          points={sparkPoints(txSeries, SPARK_W, SPARK_H)}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function OscilloscopeView({
  txSeries,
  rxSeries,
  rate,
  peak,
}: {
  txSeries: number[];
  rxSeries: number[];
  rate: NetTrafficRate;
  peak: number;
}) {
  const scale = sharedScale(txSeries, rxSeries);
  const peakY = 4 + (SCOPE_H - 8) * (1 - Math.min(1, Math.max(seriesPeak(txSeries), seriesPeak(rxSeries), 0) / scale));
  const cols = 10;
  const rows = 4;
  return (
    <div className="mt-1.5">
      <svg
        viewBox={`0 0 ${SPARK_W} ${SCOPE_H}`}
        width="100%"
        height={SCOPE_H}
        className="block rounded-sm"
        role="img"
        aria-label="Oscilloscope TX and RX traces"
      >
        <rect x="0" y="0" width={SPARK_W} height={SCOPE_H} fill="#06140e" />
        {Array.from({ length: cols + 1 }, (_, index) => {
          const x = (index / cols) * SPARK_W;
          return <line key={`v${index}`} x1={x} y1="0" x2={x} y2={SCOPE_H} stroke="#2f7a58" strokeWidth={index === cols / 2 ? 1.1 : 0.7} />;
        })}
        {Array.from({ length: rows + 1 }, (_, index) => {
          const y = (index / rows) * SCOPE_H;
          return <line key={`h${index}`} x1="0" y1={y} x2={SPARK_W} y2={y} stroke="#2f7a58" strokeWidth={index === rows / 2 ? 1.1 : 0.7} />;
        })}
        <line x1="0" y1={peakY} x2={SPARK_W} y2={peakY} stroke="#f0d48a" strokeWidth="1" strokeDasharray="3 2" />
        {rxSeries.length ? (
          <>
            <polyline
              points={sparkPointsScaled(rxSeries, SPARK_W, SCOPE_H, scale, 3)}
              fill="none"
              stroke={SCOPE_RX}
              strokeWidth="4"
              strokeOpacity="0.35"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <polyline
              points={sparkPointsScaled(rxSeries, SPARK_W, SCOPE_H, scale, 3)}
              fill="none"
              stroke={SCOPE_RX}
              strokeWidth="1.7"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        ) : null}
        {txSeries.length ? (
          <>
            <polyline
              points={sparkPointsScaled(txSeries, SPARK_W, SCOPE_H, scale, 3)}
              fill="none"
              stroke={SCOPE_TX}
              strokeWidth="4"
              strokeOpacity="0.35"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <polyline
              points={sparkPointsScaled(txSeries, SPARK_W, SCOPE_H, scale, 3)}
              fill="none"
              stroke={SCOPE_TX}
              strokeWidth="1.7"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        ) : null}
      </svg>
      <div className="mt-1 grid grid-cols-2 gap-x-3 font-mono text-[10px] leading-4 tracking-wide">
        <p style={{ color: SCOPE_TX }}>TX {formatBytesPerSec(rate.txBps)}</p>
        <p style={{ color: SCOPE_RX }}>RX {formatBytesPerSec(rate.rxBps)}</p>
        <p className="text-muted">{formatPacketsPerSec(rate.txPps + rate.rxPps)}</p>
        <p className="text-muted">PEAK {formatBytesPerSec(peak)}</p>
      </div>
    </div>
  );
}

function SpectrumView({ txSeries, rxSeries }: { txSeries: number[]; rxSeries: number[] }) {
  const tx = lastSlices(txSeries, EQ_SLICES);
  const rx = lastSlices(rxSeries, EQ_SLICES);
  const scale = sharedScale(tx, rx);
  const txHold = peakHoldCaps(tx);
  const rxHold = peakHoldCaps(rx);
  const count = Math.max(tx.length, rx.length, 1);
  const gap = 2;
  const colW = (SPARK_W - gap * (count + 1)) / count;
  const stackH = EQ_H - 10;
  const segH = stackH / (EQ_SEGMENTS * 2 + 0.6);
  return (
    <svg
      viewBox={`0 0 ${SPARK_W} ${EQ_H}`}
      width="100%"
      height={EQ_H}
      className="mt-1.5 block"
      role="img"
      aria-label="Spectrum equalizer for TX and RX"
    >
      <rect x="0" y="0" width={SPARK_W} height={EQ_H} fill="#0a100c" />
      {Array.from({ length: count }, (_, index) => {
        const x = gap + index * (colW + gap);
        const txLit = eqLitSegments(tx[index] ?? 0, scale, EQ_SEGMENTS);
        const rxLit = eqLitSegments(rx[index] ?? 0, scale, EQ_SEGMENTS);
        const txCap = eqLitSegments(txHold[index] ?? 0, scale, EQ_SEGMENTS);
        const rxCap = eqLitSegments(rxHold[index] ?? 0, scale, EQ_SEGMENTS);
        const blocks: ReactNode[] = [];
        for (let seg = 0; seg < EQ_SEGMENTS; seg += 1) {
          const rxY = EQ_H - 4 - (seg + 1) * segH;
          const txY = EQ_H - 4 - (EQ_SEGMENTS + seg + 1.6) * segH;
          blocks.push(
            <rect
              key={`rx${seg}`}
              x={x}
              y={rxY}
              width={Math.max(colW, 1)}
              height={Math.max(segH - 0.8, 1)}
              fill={seg < rxLit ? LED_RX : LED_OFF}
            />,
          );
          blocks.push(
            <rect
              key={`tx${seg}`}
              x={x}
              y={txY}
              width={Math.max(colW, 1)}
              height={Math.max(segH - 0.8, 1)}
              fill={seg < txLit ? LED_TX : LED_OFF}
            />,
          );
        }
        if (rxCap > 0) {
          const capY = EQ_H - 4 - rxCap * segH;
          blocks.push(<rect key="rxcap" x={x} y={capY} width={Math.max(colW, 1)} height="1.2" fill="#d7ffe8" />);
        }
        if (txCap > 0) {
          const capY = EQ_H - 4 - (EQ_SEGMENTS + txCap + 0.6) * segH;
          blocks.push(<rect key="txcap" x={x} y={capY} width={Math.max(colW, 1)} height="1.2" fill="#ffe6b0" />);
        }
        return <g key={index}>{blocks}</g>;
      })}
    </svg>
  );
}

function GaugeDial({
  label,
  value,
  peak,
  color,
}: {
  label: string;
  value: number;
  peak: number;
  color: string;
}) {
  const cx = 36;
  const cy = 38;
  const radius = 26;
  const ratio = clampRatio(value, Math.max(peak, 1));
  const start = 150;
  const end = 390;
  const valueEnd = gaugeValueAngle(ratio, start, 240);
  const needle = polarPoint(cx, cy, radius - 6, valueEnd);
  return (
    <svg viewBox="0 0 72 54" width="72" height="54" role="img" aria-label={`${label} gauge`} className="block">
      <path d={arcPath(cx, cy, radius, start, end)} fill="none" stroke={GAUGE_TRACK} strokeWidth="5.5" strokeLinecap="round" />
      {ratio > 0 ? (
        <path d={arcPath(cx, cy, radius, start, valueEnd)} fill="none" stroke={color} strokeWidth="5.5" strokeLinecap="round" />
      ) : null}
      <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke={color} strokeWidth="1.4" />
      <circle cx={cx} cy={cy} r="2.2" fill={color} />
    </svg>
  );
}

function GaugesView({
  txSeries,
  rxSeries,
  rate,
}: {
  txSeries: number[];
  rxSeries: number[];
  rate: NetTrafficRate;
}) {
  const txPeak = Math.max(seriesPeak(txSeries), rate.txBps, 1);
  const rxPeak = Math.max(seriesPeak(rxSeries), rate.rxBps, 1);
  const waveScale = sharedScale(txSeries, rxSeries);
  return (
    <div className="mt-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <span className="font-mono text-[10px] leading-3 text-primary">TX</span>
          <GaugeDial label="TX" value={rate.txBps} peak={txPeak} color="var(--color-primary)" />
        </div>
        <svg
          viewBox={`0 0 120 ${SPARK_H}`}
          width="100%"
          height={SPARK_H}
          className="min-w-0 flex-1"
          role="img"
          aria-label="Live mini waveform"
        >
          <rect x="0" y="0" width="120" height={SPARK_H} fill="transparent" />
          {rxSeries.length ? (
            <polyline
              points={sparkPointsScaled(rxSeries, 120, SPARK_H, waveScale)}
              fill="none"
              stroke="var(--color-alive)"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          ) : null}
          {txSeries.length ? (
            <polyline
              points={sparkPointsScaled(txSeries, 120, SPARK_H, waveScale)}
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          ) : null}
        </svg>
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <span className="font-mono text-[10px] leading-3 text-alive">RX</span>
          <GaugeDial label="RX" value={rate.rxBps} peak={rxPeak} color="var(--color-alive)" />
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 border-t border-border pt-1.5 font-mono text-[10px] leading-4">
        <p className="text-primary">TX {formatBytesPerSec(rate.txBps)}</p>
        <p className="text-center text-muted">{formatPacketsPerSec(rate.txPps + rate.rxPps)}</p>
        <p className="text-right text-alive">RX {formatBytesPerSec(rate.rxBps)}</p>
      </div>
    </div>
  );
}

const PULSE_BARS = 16;
const PULSE_BAR_H = 18;

/**
 * Terminal Pulse bars drawn as SVG rectangles rather than Unicode block glyphs
 * (U+2581..U+2588). Some monospace fonts draw those glyphs as thin slivers or
 * fall back to a font that does, which flattens the sparkline. Rectangles keep
 * the same look everywhere and scale with the data.
 */
function PulseBars({ label, values, max, color }: { label: string; values: number[]; max: number; color: string }) {
  const slice = lastSlices(values, PULSE_BARS);
  const bars = slice.length ? slice : Array.from({ length: 12 }, () => 0);
  const step = 7;
  const barW = 5;
  const width = PULSE_BARS * step;
  return (
    <div className="flex items-end gap-1.5">
      <span className="w-5 shrink-0 leading-none" style={{ color }}>
        {label}
      </span>
      <svg
        viewBox={`0 0 ${width} ${PULSE_BAR_H}`}
        width={width}
        height={PULSE_BAR_H}
        className="block max-w-full"
        role="img"
        aria-label={`${label} throughput bars`}
      >
        <line x1="0" y1={PULSE_BAR_H - 0.5} x2={width} y2={PULSE_BAR_H - 0.5} stroke={color} strokeOpacity="0.25" strokeWidth="1" />
        {bars.map((value, index) => {
          const ratio = clampRatio(value, max);
          const h = Math.max(1.5, Math.round(ratio * (PULSE_BAR_H - 2) * 10) / 10);
          return <rect key={index} x={index * step} y={PULSE_BAR_H - h} width={barW} height={h} fill={color} />;
        })}
      </svg>
    </div>
  );
}

function TerminalView({
  txSeries,
  rxSeries,
  rate,
  peak,
}: {
  txSeries: number[];
  rxSeries: number[];
  rate: NetTrafficRate;
  peak: number;
}) {
  const txScale = Math.max(seriesPeak(txSeries), 1);
  const rxScale = Math.max(seriesPeak(rxSeries), 1);
  return (
    <div className="mt-1.5 rounded-sm border border-border bg-[#07110c] px-2 py-1.5 font-mono text-[11px] leading-5">
      <div className="flex flex-col gap-1 py-0.5">
        <PulseBars label="TX" values={txSeries} max={txScale} color={LED_TX} />
        <PulseBars label="RX" values={rxSeries} max={rxScale} color={LED_RX} />
      </div>
      <p style={{ color: LED_TX }}>TX {formatBytesPerSec(rate.txBps)}</p>
      <p style={{ color: LED_RX }}>RX {formatBytesPerSec(rate.rxBps)}</p>
      <p className="text-muted">PKT/s {formatPacketsPerSec(rate.txPps + rate.rxPps)}</p>
      <p className="text-muted">PEAK {formatBytesPerSec(peak)}</p>
    </div>
  );
}

function StyleVisual({
  style,
  txSeries,
  rxSeries,
  rate,
  peak,
}: {
  style: NetTrafficStyle;
  txSeries: number[];
  rxSeries: number[];
  rate: NetTrafficRate;
  peak: number;
}) {
  if (style === "oscilloscope") return <OscilloscopeView txSeries={txSeries} rxSeries={rxSeries} rate={rate} peak={peak} />;
  if (style === "spectrum") return <SpectrumView txSeries={txSeries} rxSeries={rxSeries} />;
  if (style === "gauges") return <GaugesView txSeries={txSeries} rxSeries={rxSeries} rate={rate} />;
  if (style === "terminal") return <TerminalView txSeries={txSeries} rxSeries={rxSeries} rate={rate} peak={peak} />;
  return <ClassicSpark txSeries={txSeries} rxSeries={rxSeries} />;
}

function ClassicReadout({ rate, peak }: { rate: NetTrafficRate; peak: number }) {
  return (
    <div className="mt-1 grid grid-cols-2 gap-x-3 font-mono text-[11px] leading-5">
      <p className="text-primary">TX {formatBytesPerSec(rate.txBps)}</p>
      <p className="text-alive">RX {formatBytesPerSec(rate.rxBps)}</p>
      <p className="text-muted">{formatPacketsPerSec(rate.txPps + rate.rxPps)}</p>
      <p className="text-muted">peak {formatBytesPerSec(peak)}</p>
    </div>
  );
}

export function NetTrafficMonitor() {
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [selected, setSelected] = useState(NET_TRAFFIC_ALL);
  const [names, setNames] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [rate, setRate] = useState<NetTrafficRate>(ZERO_RATE);
  const [rates, setRates] = useState<NetTrafficRate[]>([]);
  const [style, setStyle] = useState<NetTrafficStyle>(() =>
    typeof window === "undefined" ? NET_TRAFFIC_STYLE_DEFAULT : readNetTrafficStyle(),
  );
  const previous = useRef<NetTrafficTotals | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const live = !paused && !hidden;

  useEffect(() => {
    setStyle(readNetTrafficStyle());
    const onRestore = () => setStyle(readNetTrafficStyle());
    window.addEventListener(DESK_BACKUP_EVENT, onRestore);
    return () => window.removeEventListener(DESK_BACKUP_EVENT, onRestore);
  }, []);

  useEffect(() => {
    const syncHidden = () => setHidden(document.hidden);
    syncHidden();
    document.addEventListener("visibilitychange", syncHidden);
    return () => document.removeEventListener("visibilitychange", syncHidden);
  }, []);

  useEffect(() => {
    previous.current = null;
    setRates([]);
    setRate(ZERO_RATE);
  }, [selected]);

  useEffect(() => {
    if (!live) return;
    let cancelled = false;

    async function tick() {
      try {
        const response = await deskFetch("/api/net-traffic", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const snapshot = parseSnapshot(await response.json());
        if (!snapshot || cancelled) return;
        setAvailable(snapshot.available);
        const nextNames = snapshot.interfaces.map((row) => row.name);
        setNames(nextNames);
        let pick = selectedRef.current;
        if (pick !== NET_TRAFFIC_ALL && !nextNames.includes(pick)) {
          pick = NET_TRAFFIC_ALL;
          selectedRef.current = pick;
          setSelected(pick);
        }
        const totals = sumInterfaces(snapshot.interfaces, pick, snapshot.timestampMs);
        if (!totals) {
          previous.current = null;
          return;
        }
        const prior = previous.current;
        previous.current = totals;
        if (!prior) return;
        const nextRate = rateBetween(prior, totals);
        setRate(nextRate);
        setRates((history) => pushCapped(history, nextRate));
      } catch {
        return;
      }
    }

    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [live]);

  const txSeries = useMemo(() => rates.map((row) => row.txBps), [rates]);
  const rxSeries = useMemo(() => rates.map((row) => row.rxBps), [rates]);
  const peak = rollingPeakBps(rates);
  const status = !available ? "no counters" : paused ? "paused" : hidden ? "hidden" : "live";
  const showClassicReadout = style === "classic" || style === "spectrum";

  return (
    <aside
      className="w-full rounded-lg border border-border bg-surface px-3 py-2"
      aria-label="Network traffic"
      data-net-style={style}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] tracking-widest text-primary">NET I/O · {status}</p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStyle(cycleNetTrafficStyle())}
            className="inline-flex h-8 items-center rounded-md border border-border px-2 font-mono text-[11px] text-muted"
            aria-label={`Style ${NET_TRAFFIC_STYLE_LABEL[style]}. Click to cycle.`}
            title={NET_TRAFFIC_STYLE_LABEL[style]}
          >
            Style
          </button>
          <label className="sr-only" htmlFor="net-traffic-iface">
            Interface
          </label>
          <select
            id="net-traffic-iface"
            value={names.includes(selected) || selected === NET_TRAFFIC_ALL ? selected : NET_TRAFFIC_ALL}
            onChange={(event) => setSelected(event.target.value)}
            className="h-8 max-w-[7.25rem] rounded-md border border-border bg-raised px-1.5 font-mono text-[11px] text-fg"
          >
            <option value={NET_TRAFFIC_ALL}>All</option>
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            className="inline-flex h-8 items-center rounded-md border border-border px-2 font-mono text-[11px] text-muted"
          >
            {paused ? "Live" : "Pause"}
          </button>
        </div>
      </div>
      <StyleVisual style={style} txSeries={txSeries} rxSeries={rxSeries} rate={rate} peak={peak} />
      {showClassicReadout ? <ClassicReadout rate={rate} peak={peak} /> : null}
    </aside>
  );
}
