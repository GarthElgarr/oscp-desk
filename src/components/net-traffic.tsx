import { useEffect, useMemo, useRef, useState } from "react";
import { deskFetch } from "@/lib/desk-fetch";
import {
  NET_TRAFFIC_ALL,
  formatBytesPerSec,
  formatPacketsPerSec,
  pushCapped,
  rateBetween,
  rollingPeakBps,
  sparkArea,
  sparkPoints,
  sumInterfaces,
  type NetIfaceCounters,
  type NetTrafficRate,
  type NetTrafficSnapshot,
  type NetTrafficTotals,
} from "@/lib/net-traffic";

const SPARK_W = 220;
const SPARK_H = 44;
const ZERO_RATE: NetTrafficRate = { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 };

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

export function NetTrafficMonitor() {
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [selected, setSelected] = useState(NET_TRAFFIC_ALL);
  const [names, setNames] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [rate, setRate] = useState<NetTrafficRate>(ZERO_RATE);
  const [rates, setRates] = useState<NetTrafficRate[]>([]);
  const previous = useRef<NetTrafficTotals | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const live = !paused && !hidden;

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

  return (
    <aside
      className="w-full max-w-sm shrink-0 rounded-lg border border-border bg-surface px-3 py-2 sm:ml-auto sm:w-[22.5rem]"
      aria-label="Network traffic"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] tracking-widest text-primary">NET I/O · {status}</p>
        <div className="flex items-center gap-1.5">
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
      <div className="mt-1 grid grid-cols-2 gap-x-3 font-mono text-[11px] leading-5">
        <p className="text-primary">TX {formatBytesPerSec(rate.txBps)}</p>
        <p className="text-alive">RX {formatBytesPerSec(rate.rxBps)}</p>
        <p className="text-muted">{formatPacketsPerSec(rate.txPps + rate.rxPps)}</p>
        <p className="text-muted">peak {formatBytesPerSec(peak)}</p>
      </div>
    </aside>
  );
}
