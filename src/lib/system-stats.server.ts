import { readFileSync } from "node:fs";
import { cpus, freemem, loadavg, totalmem, uptime } from "node:os";
import {
  aggregateTicks,
  memorySnapshot,
  ticksFromTimes,
  type SystemStats,
} from "./system-stats.ts";

function readMeminfo(): string | null {
  try {
    return readFileSync("/proc/meminfo", "utf8");
  } catch {
    return null;
  }
}

/** Local CPU, memory, load, and uptime. No root and no extra packages. */
export function readSystemStats(): SystemStats {
  const list = cpus();
  const perCore = list.map((cpu) => ticksFromTimes(cpu.times));
  const load = loadavg();
  return {
    cpu: {
      cores: perCore.length,
      aggregate: aggregateTicks(perCore),
      perCore,
    },
    mem: memorySnapshot({
      meminfo: readMeminfo(),
      totalBytes: totalmem(),
      freeBytes: freemem(),
    }),
    loadAvg: [load[0] ?? 0, load[1] ?? 0, load[2] ?? 0],
    uptimeSec: uptime(),
    timestampMs: Date.now(),
  };
}
