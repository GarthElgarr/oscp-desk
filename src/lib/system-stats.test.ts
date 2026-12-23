import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";
import {
  aggregateTicks,
  barHeights,
  cpuPercent,
  formatGb,
  formatLoad,
  formatMemReadout,
  formatPercent,
  formatUptime,
  isSystemStats,
  memorySnapshot,
  parseMeminfo,
  sparklinePoints,
  ticksFromTimes,
} from "./system-stats.ts";
import { readSystemStats } from "./system-stats.server.ts";

const MEMINFO = `MemTotal:       16384000 kB
MemFree:         2048000 kB
MemAvailable:    8192000 kB
Buffers:          128000 kB
Cached:          4096000 kB
`;

test("parseMeminfo reads MemTotal, MemAvailable, and MemFree", () => {
  const parsed = parseMeminfo(MEMINFO);
  assert.ok(parsed);
  assert.equal(parsed.totalBytes, 16384000 * 1024);
  assert.equal(parsed.availableBytes, 8192000 * 1024);
  assert.equal(parsed.freeBytes, 2048000 * 1024);
  assert.equal(parseMeminfo("MemFree: 12 kB\n"), null);
  assert.equal(parseMeminfo(""), null);
});

test("memorySnapshot prefers MemAvailable and falls back to os free memory", () => {
  const fromProc = memorySnapshot({
    meminfo: MEMINFO,
    totalBytes: 1,
    freeBytes: 1,
  });
  assert.equal(fromProc.totalBytes, 16384000 * 1024);
  assert.equal(fromProc.availableBytes, 8192000 * 1024);
  assert.equal(fromProc.usedBytes, 8192000 * 1024);
  assert.equal(fromProc.percent, 50);

  const withoutAvailable = memorySnapshot({
    meminfo: "MemTotal: 1000 kB\nMemFree: 250 kB\n",
    totalBytes: 1,
    freeBytes: 1,
  });
  assert.equal(withoutAvailable.availableBytes, 250 * 1024);
  assert.equal(withoutAvailable.usedBytes, 750 * 1024);

  const fallback = memorySnapshot({
    meminfo: null,
    totalBytes: 8 * 1024 ** 3,
    freeBytes: 2 * 1024 ** 3,
  });
  assert.equal(fallback.totalBytes, 8 * 1024 ** 3);
  assert.equal(fallback.availableBytes, 2 * 1024 ** 3);
  assert.equal(fallback.usedBytes, 6 * 1024 ** 3);
  assert.equal(fallback.percent, 75);
});

test("cpuPercent uses idle and total tick deltas", () => {
  const prev = ticksFromTimes({ user: 100, nice: 0, sys: 50, idle: 850, irq: 0 });
  const next = ticksFromTimes({ user: 140, nice: 0, sys: 70, idle: 890, irq: 0 });
  assert.equal(prev.total, 1000);
  assert.equal(next.total, 1100);
  assert.equal(cpuPercent(prev, next), 60);
  assert.equal(cpuPercent(next, next), 0);
  assert.equal(cpuPercent(next, prev), 0);
  const cores = aggregateTicks([prev, next]);
  assert.equal(cores.idle, 1740);
  assert.equal(cores.total, 2100);
});

test("format helpers keep the HUD readout short", () => {
  assert.equal(formatPercent(null), "—");
  assert.equal(formatPercent(12.4), "12%");
  assert.equal(formatPercent(140), "100%");
  assert.equal(formatGb(1.5 * 1024 ** 3), "1.5");
  assert.equal(formatMemReadout(6.2 * 1024 ** 3, 15.6 * 1024 ** 3), "6.2 / 15.6 GB");
  assert.equal(formatLoad([0.12, 0.08, 0.05]), "0.12 / 0.08 / 0.05");
  assert.equal(formatUptime(8), "8s");
  assert.equal(formatUptime(75), "1m 15s");
  assert.equal(formatUptime(3720), "1h 2m");
  assert.equal(formatUptime(90000), "1d 1h");
});

test("sparkline and bar helpers stay in range", () => {
  assert.equal(sparklinePoints([], 100, 20), "0,10 100,10");
  assert.match(sparklinePoints([0, 100], 100, 20), /^0\.0,20\.0 100\.0,0\.0$/);
  assert.deepEqual(barHeights([10, 50, 90], 3), [10, 50, 90]);
  assert.deepEqual(barHeights([40], 3), [8, 8, 40]);
});

test("readSystemStats returns live local counters", () => {
  const stats = readSystemStats();
  assert.equal(isSystemStats(stats), true);
  assert.ok(stats.cpu.cores >= 1);
  assert.equal(stats.cpu.perCore.length, stats.cpu.cores);
  assert.ok(stats.cpu.aggregate.total >= stats.cpu.aggregate.idle);
  assert.ok(stats.mem.totalBytes > 0);
  assert.ok(stats.mem.usedBytes >= 0);
  assert.ok(stats.mem.availableBytes >= 0);
  assert.ok(stats.mem.percent >= 0 && stats.mem.percent <= 100);
  assert.equal(stats.loadAvg.length, 3);
  assert.ok(stats.uptimeSec >= 0);
  assert.ok(stats.timestampMs > 0);
});

test("the system-stats API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/system-stats", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: "nope" })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "evil.example:81", origin: undefined, token })?.status, 403);
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: "http://evil.example:81", token })?.status,
    403,
  );
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "10.10.14.5:81", origin: undefined, token })?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/system-stats.ts", import.meta.url), "utf8");
  assert.match(route, /readSystemStats/);
  assert.match(route, /cache-control/);
});
