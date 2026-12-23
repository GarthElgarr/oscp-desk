export type CpuTick = {
  idle: number;
  total: number;
};

export type CpuTimes = {
  user: number;
  nice: number;
  sys: number;
  idle: number;
  irq: number;
};

export type MemStats = {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  percent: number;
};

export type SystemStats = {
  cpu: {
    cores: number;
    aggregate: CpuTick;
    perCore: CpuTick[];
  };
  mem: MemStats;
  loadAvg: [number, number, number];
  uptimeSec: number;
  timestampMs: number;
};

const MEMINFO_LINE = /^([A-Za-z0-9_()]+):\s+(\d+)\s+kB\s*$/;

function finiteNonNeg(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

/** Parse Linux `/proc/meminfo`. Values are kibibytes. Returns null when MemTotal is missing. */
export function parseMeminfo(text: string): {
  totalBytes: number;
  availableBytes: number | null;
  freeBytes: number | null;
} | null {
  let totalKb: number | null = null;
  let availableKb: number | null = null;
  let freeKb: number | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const match = MEMINFO_LINE.exec(raw.trim());
    if (!match) continue;
    const key = match[1];
    const kb = Number(match[2]);
    if (!Number.isFinite(kb)) continue;
    if (key === "MemTotal") totalKb = kb;
    else if (key === "MemAvailable") availableKb = kb;
    else if (key === "MemFree") freeKb = kb;
  }
  if (totalKb === null || totalKb <= 0) return null;
  return {
    totalBytes: totalKb * 1024,
    availableBytes: availableKb === null ? null : availableKb * 1024,
    freeBytes: freeKb === null ? null : freeKb * 1024,
  };
}

export function memorySnapshot(input: {
  meminfo?: string | null;
  totalBytes: number;
  freeBytes: number;
}): MemStats {
  const parsed = input.meminfo ? parseMeminfo(input.meminfo) : null;
  const totalBytes = parsed ? parsed.totalBytes : finiteNonNeg(input.totalBytes);
  const availableBytes = parsed
    ? finiteNonNeg(parsed.availableBytes ?? parsed.freeBytes ?? input.freeBytes)
    : finiteNonNeg(input.freeBytes);
  const cappedAvailable = totalBytes > 0 ? Math.min(availableBytes, totalBytes) : 0;
  const usedBytes = Math.max(0, totalBytes - cappedAvailable);
  const percent = totalBytes > 0 ? clampPercent((usedBytes / totalBytes) * 100) : 0;
  return { totalBytes, usedBytes, availableBytes: cappedAvailable, percent };
}

export function ticksFromTimes(times: CpuTimes): CpuTick {
  const idle = finiteNonNeg(times.idle);
  const total =
    finiteNonNeg(times.user) +
    finiteNonNeg(times.nice) +
    finiteNonNeg(times.sys) +
    idle +
    finiteNonNeg(times.irq);
  return { idle, total };
}

export function aggregateTicks(cores: readonly CpuTick[]): CpuTick {
  let idle = 0;
  let total = 0;
  for (const core of cores) {
    idle += finiteNonNeg(core.idle);
    total += finiteNonNeg(core.total);
  }
  return { idle, total };
}

/** Busy share of the tick delta. A missing, zero, or backwards interval is 0. */
export function cpuPercent(prev: CpuTick, next: CpuTick): number {
  const totalDelta = next.total - prev.total;
  const idleDelta = next.idle - prev.idle;
  if (!(totalDelta > 0) || idleDelta < 0) return 0;
  return clampPercent(((totalDelta - idleDelta) / totalDelta) * 100);
}

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Math.round(clampPercent(value))}%`;
}

export function formatGb(bytes: number): string {
  const gb = finiteNonNeg(bytes) / 1024 ** 3;
  return gb.toFixed(1);
}

export function formatMemReadout(usedBytes: number, totalBytes: number): string {
  return `${formatGb(usedBytes)} / ${formatGb(totalBytes)} GB`;
}

export function formatLoad(loadAvg: readonly [number, number, number] | number[]): string {
  const parts = [0, 1, 2].map((index) => {
    const value = loadAvg[index];
    return Number.isFinite(value) ? value.toFixed(2) : "0.00";
  });
  return `${parts[0]} / ${parts[1]} / ${parts[2]}`;
}

export function formatUptime(uptimeSec: number): string {
  const total = Math.max(0, Math.floor(finiteNonNeg(uptimeSec)));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function sparklinePoints(samples: readonly number[], width: number, height: number): string {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  if (samples.length === 0) return `0,${h / 2} ${w},${h / 2}`;
  const last = samples.length - 1;
  return samples
    .map((sample, index) => {
      const x = last === 0 ? 0 : (index / last) * w;
      const y = h - (clampPercent(sample) / 100) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function barHeights(samples: readonly number[], count: number): number[] {
  const size = Math.max(1, count);
  const recent = samples.slice(-size);
  const padded = [...Array(Math.max(0, size - recent.length)).fill(0), ...recent];
  return padded.map((sample) => Math.max(8, clampPercent(sample)));
}

function isCpuTick(value: unknown): value is CpuTick {
  if (!value || typeof value !== "object") return false;
  const row = value as { idle?: unknown; total?: unknown };
  return typeof row.idle === "number" && typeof row.total === "number";
}

export function isSystemStats(value: unknown): value is SystemStats {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<SystemStats>;
  if (!row.cpu || typeof row.cpu !== "object") return false;
  if (typeof row.cpu.cores !== "number" || !isCpuTick(row.cpu.aggregate) || !Array.isArray(row.cpu.perCore)) {
    return false;
  }
  if (!row.cpu.perCore.every(isCpuTick)) return false;
  if (!row.mem || typeof row.mem !== "object") return false;
  if (
    typeof row.mem.totalBytes !== "number" ||
    typeof row.mem.usedBytes !== "number" ||
    typeof row.mem.availableBytes !== "number" ||
    typeof row.mem.percent !== "number"
  ) {
    return false;
  }
  if (!Array.isArray(row.loadAvg) || row.loadAvg.length !== 3 || row.loadAvg.some((item) => typeof item !== "number")) {
    return false;
  }
  return typeof row.uptimeSec === "number" && typeof row.timestampMs === "number";
}
