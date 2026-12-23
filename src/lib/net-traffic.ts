/** Per-interface counters from `/proc/net/dev`. Loopback is omitted unless asked for. */
export type NetIfaceCounters = {
  name: string;
  rxBytes: number;
  rxPackets: number;
  txBytes: number;
  txPackets: number;
};

export type NetTrafficSnapshot = {
  timestampMs: number;
  available: boolean;
  interfaces: NetIfaceCounters[];
};

export type NetTrafficTotals = {
  timestampMs: number;
  rxBytes: number;
  rxPackets: number;
  txBytes: number;
  txPackets: number;
};

export type NetTrafficRate = {
  rxBps: number;
  txBps: number;
  rxPps: number;
  txPps: number;
};

export const NET_TRAFFIC_SAMPLES = 45;
export const NET_TRAFFIC_ALL = "all";

const UINT32 = 2 ** 32;
const ZERO_RATE: NetTrafficRate = { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 };

/** VPN tunnels first, then wired and wireless NICs, then everything else. */
export function ifaceSortRank(name: string): number {
  if (name.startsWith("tun") || name.startsWith("tap") || name.startsWith("wg")) return 0;
  if (name.startsWith("eth") || name.startsWith("en") || name.startsWith("wl")) return 1;
  return 2;
}

export function sortInterfaces(list: readonly NetIfaceCounters[]): NetIfaceCounters[] {
  return [...list].sort((a, b) => ifaceSortRank(a.name) - ifaceSortRank(b.name) || a.name.localeCompare(b.name, "en"));
}

function finiteCount(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

/**
 * Parse the Linux `/proc/net/dev` table.
 * Columns: rx bytes, packets, errs, drop, fifo, frame, compressed, multicast,
 * then the same eight fields for tx.
 */
export function parseProcNetDev(text: string, options?: { includeLoopback?: boolean }): NetIfaceCounters[] {
  const includeLoopback = options?.includeLoopback === true;
  const out: NetIfaceCounters[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim();
    if (!name || name.includes(" ")) continue;
    if (!includeLoopback && name === "lo") continue;
    const fields = line
      .slice(colon + 1)
      .trim()
      .split(/\s+/);
    if (fields.length < 10) continue;
    const rxBytes = Number(fields[0]);
    const rxPackets = Number(fields[1]);
    const txBytes = Number(fields[8]);
    const txPackets = Number(fields[9]);
    if (![rxBytes, rxPackets, txBytes, txPackets].every(finiteCount)) continue;
    out.push({ name, rxBytes, rxPackets, txBytes, txPackets });
  }
  return sortInterfaces(out);
}

/**
 * Bytes or packets since the previous sample.
 * A 32-bit wrap is reconstructed. Any other drop is treated as a reset and counted as zero
 * so a counter restart cannot paint a fake spike.
 */
export function counterDelta(current: number, previous: number): number {
  if (!finiteCount(current) || !finiteCount(previous)) return 0;
  if (current >= previous) return current - previous;
  if (previous < UINT32 && current < UINT32 && previous >= UINT32 * 0.75 && current <= UINT32 * 0.25) {
    return UINT32 - previous + current;
  }
  return 0;
}

export function sumInterfaces(
  interfaces: readonly NetIfaceCounters[],
  selected: string,
  timestampMs: number,
): NetTrafficTotals | null {
  const pick = selected && selected !== NET_TRAFFIC_ALL ? interfaces.filter((row) => row.name === selected) : interfaces;
  if (selected && selected !== NET_TRAFFIC_ALL && pick.length === 0) return null;
  return {
    timestampMs,
    rxBytes: pick.reduce((sum, row) => sum + row.rxBytes, 0),
    rxPackets: pick.reduce((sum, row) => sum + row.rxPackets, 0),
    txBytes: pick.reduce((sum, row) => sum + row.txBytes, 0),
    txPackets: pick.reduce((sum, row) => sum + row.txPackets, 0),
  };
}

export function rateBetween(previous: NetTrafficTotals, next: NetTrafficTotals): NetTrafficRate {
  const seconds = (next.timestampMs - previous.timestampMs) / 1000;
  if (!(seconds > 0)) return ZERO_RATE;
  return {
    rxBps: counterDelta(next.rxBytes, previous.rxBytes) / seconds,
    txBps: counterDelta(next.txBytes, previous.txBytes) / seconds,
    rxPps: counterDelta(next.rxPackets, previous.rxPackets) / seconds,
    txPps: counterDelta(next.txPackets, previous.txPackets) / seconds,
  };
}

export function formatBytesPerSec(bps: number): string {
  const n = Number.isFinite(bps) && bps > 0 ? bps : 0;
  if (n < 1024) return `${Math.round(n)} B/s`;
  if (n < 1024 * 1024) {
    const kb = n / 1024;
    return `${kb < 10 ? kb.toFixed(1) : kb.toFixed(0)} KB/s`;
  }
  const mb = n / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB/s`;
}

export function formatPacketsPerSec(pps: number): string {
  const n = Number.isFinite(pps) && pps > 0 ? pps : 0;
  if (n < 10) return `${n.toFixed(1)} pkt/s`;
  return `${Math.round(n)} pkt/s`;
}

export function pushCapped<T>(history: readonly T[], sample: T, cap = NET_TRAFFIC_SAMPLES): T[] {
  const next = history.length >= cap ? history.slice(history.length - cap + 1) : history.slice();
  next.push(sample);
  return next;
}

export function rollingPeakBps(rates: readonly NetTrafficRate[]): number {
  let peak = 0;
  for (const row of rates) {
    const combined = row.rxBps + row.txBps;
    if (combined > peak) peak = combined;
  }
  return peak;
}

/** SVG polyline points. Empty input yields an empty string. */
export function sparkPoints(values: readonly number[], width: number, height: number, pad = 1.5): string {
  if (values.length === 0) return "";
  const max = Math.max(...values, 1);
  const innerW = Math.max(width - pad * 2, 1);
  const innerH = Math.max(height - pad * 2, 1);
  const step = values.length === 1 ? 0 : innerW / (values.length - 1);
  return values
    .map((value, index) => {
      const x = pad + index * step;
      const y = pad + innerH - (Math.max(0, value) / max) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function sparkArea(values: readonly number[], width: number, height: number, pad = 1.5): string {
  const line = sparkPoints(values, width, height, pad);
  if (!line) return "";
  const firstX = pad.toFixed(1);
  const lastX = (values.length === 1 ? pad : width - pad).toFixed(1);
  const base = (height - pad).toFixed(1);
  return `${firstX},${base} ${line} ${lastX},${base}`;
}
