import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";
import {
  NET_TRAFFIC_STYLE_DEFAULT,
  NET_TRAFFIC_STYLE_KEY,
  NET_TRAFFIC_STYLES,
  arcPath,
  blockGlyph,
  blockHistogram,
  counterDelta,
  cycleNetTrafficStyle,
  eqLitSegments,
  formatBytesPerSec,
  formatPacketsPerSec,
  nextNetTrafficStyle,
  parseNetTrafficStyle,
  parseProcNetDev,
  peakHoldCaps,
  pushCapped,
  rateBetween,
  readNetTrafficStyle,
  rollingPeakBps,
  sharedScale,
  sortInterfaces,
  sparkPoints,
  sparkPointsScaled,
  sumInterfaces,
  writeNetTrafficStyle,
  type NetIfaceCounters,
} from "./net-traffic.ts";
import { PROC_NET_DEV, readNetTraffic } from "./net-traffic.server.ts";

const SAMPLE = `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo:    3219      35    0    0    0     0          0         0     3219      35    0    0    0     0       0          0
enp0s3:  802306    1048    0    0    0     0          0         0   219554     875    0    0    0     0       0          0
  tun0:   12000     80    0    0    0     0          0         0     4400      40    0    0    0     0       0          0
docker0:       0       0    0    0    0     0          0         0        0       0    0    2    0     0       0          0
    wg0:    9000      12    0    0    0     0          0         0     3000      10    0    0    0     0       0          0
  eth0:    1000       8    0    0    0     0          0         0      500       4    0    0    0     0       0          0
 wlan0:     200       3    0    0    0     0          0         0      100       2    0    0    0     0       0          0
  tap0:     700       6    0    0    0     0          0         0      250       3    0    0    0     0       0          0
ligolo:      50       1    0    0    0     0          0         0       25       1    0    0    0     0       0          0
`;

test("proc net dev parsing reads rx/tx bytes and packets and drops loopback", () => {
  const rows = parseProcNetDev(SAMPLE);
  assert.equal(
    rows.some((row) => row.name === "lo"),
    false,
  );
  const tun0 = rows.find((row) => row.name === "tun0");
  assert.deepEqual(tun0, { name: "tun0", rxBytes: 12000, rxPackets: 80, txBytes: 4400, txPackets: 40 });
  const eth = rows.find((row) => row.name === "enp0s3");
  assert.deepEqual(eth, { name: "enp0s3", rxBytes: 802306, rxPackets: 1048, txBytes: 219554, txPackets: 875 });
  const withLo = parseProcNetDev(SAMPLE, { includeLoopback: true });
  assert.equal(withLo.some((row) => row.name === "lo"), true);
});

test("interfaces sort tunnels first, then eth/en/wl, then the rest", () => {
  const names = parseProcNetDev(SAMPLE).map((row) => row.name);
  assert.deepEqual(names, ["tap0", "tun0", "wg0", "enp0s3", "eth0", "wlan0", "docker0", "ligolo"]);
  const shuffled: NetIfaceCounters[] = [
    { name: "ligolo", rxBytes: 1, rxPackets: 1, txBytes: 1, txPackets: 1 },
    { name: "eth0", rxBytes: 1, rxPackets: 1, txBytes: 1, txPackets: 1 },
    { name: "tun1", rxBytes: 1, rxPackets: 1, txBytes: 1, txPackets: 1 },
  ];
  assert.deepEqual(
    sortInterfaces(shuffled).map((row) => row.name),
    ["tun1", "eth0", "ligolo"],
  );
});

test("a short or broken proc line is skipped", () => {
  const rows = parseProcNetDev("bad\neth0: 1 2 3\neth1: xx 1 0 0 0 0 0 0 1 1 0 0 0 0 0 0\n");
  assert.deepEqual(rows, []);
});

test("counter deltas survive a wrap and ignore a reset", () => {
  assert.equal(counterDelta(150, 100), 50);
  assert.equal(counterDelta(100, 100), 0);
  const wrapPrev = 0xfffffff0;
  const wrapNow = 0x20;
  assert.equal(counterDelta(wrapNow, wrapPrev), 0x30);
  assert.equal(counterDelta(10, 1000), 0);
  assert.equal(counterDelta(Number.NaN, 10), 0);
});

test("rates use the elapsed second and stay at zero when time does not move", () => {
  const previous = { timestampMs: 1_000, rxBytes: 1000, rxPackets: 10, txBytes: 2000, txPackets: 20 };
  const next = { timestampMs: 2_000, rxBytes: 3048, rxPackets: 14, txBytes: 4048, txPackets: 26 };
  assert.deepEqual(rateBetween(previous, next), { rxBps: 2048, txBps: 2048, rxPps: 4, txPps: 6 });
  assert.deepEqual(rateBetween(previous, { ...next, timestampMs: 1_000 }), { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 });
  const reset = rateBetween(previous, { timestampMs: 2_000, rxBytes: 10, rxPackets: 1, txBytes: 10, txPackets: 1 });
  assert.deepEqual(reset, { rxBps: 0, txBps: 0, rxPps: 0, txPps: 0 });
});

test("All sums every interface and a missing name returns null", () => {
  const rows = parseProcNetDev(SAMPLE);
  const all = sumInterfaces(rows, "all", 50);
  assert.ok(all);
  assert.equal(all.rxBytes, rows.reduce((sum, row) => sum + row.rxBytes, 0));
  const tun = sumInterfaces(rows, "tun0", 50);
  assert.deepEqual(tun, { timestampMs: 50, rxBytes: 12000, rxPackets: 80, txBytes: 4400, txPackets: 40 });
  assert.equal(sumInterfaces(rows, "tun9", 50), null);
});

test("throughput formatting uses B/s, KB/s, and MB/s", () => {
  assert.equal(formatBytesPerSec(0), "0 B/s");
  assert.equal(formatBytesPerSec(512), "512 B/s");
  assert.equal(formatBytesPerSec(2048), "2.0 KB/s");
  assert.equal(formatBytesPerSec(20 * 1024), "20 KB/s");
  assert.equal(formatBytesPerSec(2.5 * 1024 * 1024), "2.50 MB/s");
  assert.equal(formatBytesPerSec(12 * 1024 * 1024), "12.0 MB/s");
  assert.equal(formatPacketsPerSec(0), "0.0 pkt/s");
  assert.equal(formatPacketsPerSec(3.2), "3.2 pkt/s");
  assert.equal(formatPacketsPerSec(18.6), "19 pkt/s");
});

test("the sparkline keeps the last samples and a rolling peak", () => {
  const history = pushCapped([1, 2, 3], 4, 3);
  assert.deepEqual(history, [2, 3, 4]);
  const peak = rollingPeakBps([
    { rxBps: 100, txBps: 50, rxPps: 1, txPps: 1 },
    { rxBps: 10, txBps: 400, rxPps: 1, txPps: 1 },
  ]);
  assert.equal(peak, 410);
  const points = sparkPoints([0, 10], 100, 20, 0);
  assert.equal(points, "0.0,20.0 100.0,0.0");
});

test("reading counters stays available on this Linux host and fails closed elsewhere", () => {
  if (process.platform === "linux") {
    const live = readNetTraffic({ now: 42 });
    assert.equal(live.timestampMs, 42);
    assert.equal(live.available, true);
    assert.equal(
      live.interfaces.some((row) => row.name === "lo"),
      false,
    );
    const disk = parseProcNetDev(readFileSync(PROC_NET_DEV, "utf8"));
    assert.deepEqual(
      live.interfaces.map((row) => row.name),
      disk.map((row) => row.name),
    );
  }
  const missing = readNetTraffic({
    now: 7,
    platform: "linux",
    readFile: () => {
      throw new Error("ENOENT");
    },
  });
  assert.deepEqual(missing, { timestampMs: 7, available: false, interfaces: [] });
  const other = readNetTraffic({ now: 8, platform: "darwin" });
  assert.deepEqual(other, { timestampMs: 8, available: false, interfaces: [] });
});

test("NET I/O styles cycle through all five looks and persist the choice", () => {
  assert.deepEqual([...NET_TRAFFIC_STYLES], ["oscilloscope", "spectrum", "gauges", "terminal", "classic"]);
  assert.equal(parseNetTrafficStyle("spectrum"), "spectrum");
  assert.equal(parseNetTrafficStyle("nope"), NET_TRAFFIC_STYLE_DEFAULT);
  assert.equal(parseNetTrafficStyle(null), "classic");
  assert.equal(nextNetTrafficStyle("classic"), "oscilloscope");
  assert.equal(nextNetTrafficStyle("oscilloscope"), "spectrum");
  assert.equal(nextNetTrafficStyle("spectrum"), "gauges");
  assert.equal(nextNetTrafficStyle("gauges"), "terminal");
  assert.equal(nextNetTrafficStyle("terminal"), "classic");

  const bag = new Map<string, string>();
  const storage = {
    getItem(key: string) {
      return bag.has(key) ? bag.get(key)! : null;
    },
    setItem(key: string, value: string) {
      bag.set(key, value);
    },
  };
  assert.equal(readNetTrafficStyle(storage), "classic");
  assert.equal(writeNetTrafficStyle("gauges", storage), "gauges");
  assert.equal(storage.getItem(NET_TRAFFIC_STYLE_KEY), "gauges");
  assert.equal(readNetTrafficStyle(storage), "gauges");
  assert.equal(cycleNetTrafficStyle(storage), "terminal");
  assert.equal(readNetTrafficStyle(storage), "terminal");
  writeNetTrafficStyle("classic", storage);
  assert.equal(cycleNetTrafficStyle(storage), "oscilloscope");
});

test("style helpers scale traces, peak-hold caps, EQ segments, and terminal blocks", () => {
  assert.equal(sharedScale([0, 4], [1, 2]), 4);
  assert.equal(sparkPointsScaled([0, 10], 100, 20, 10, 0), "0.0,20.0 100.0,0.0");
  assert.deepEqual(peakHoldCaps([1, 4, 2, 3], 2), [1, 4, 4, 3]);
  assert.equal(eqLitSegments(0, 10, 8), 0);
  assert.equal(eqLitSegments(10, 10, 8), 8);
  assert.equal(eqLitSegments(5, 10, 8), 4);
  assert.equal(blockGlyph(0, 8), "▁");
  assert.equal(blockGlyph(8, 8), "█");
  assert.equal(blockHistogram([0, 8], 8, 8), "▁█");
  assert.match(arcPath(36, 38, 26, 150, 390), /^M /);
});

test("the live widget keeps the interface selector, pause toggle, and skips CSS keyframes", () => {
  const widget = readFileSync(new URL("../components/net-traffic.tsx", import.meta.url), "utf8");
  assert.match(widget, /net-traffic-iface/);
  assert.match(widget, /All/);
  assert.match(widget, /Pause/);
  assert.match(widget, /Live/);
  assert.match(widget, /document\.hidden/);
  assert.match(widget, /\/api\/net-traffic/);
  assert.match(widget, /cycleNetTrafficStyle/);
  assert.match(widget, /OscilloscopeView/);
  assert.match(widget, /SpectrumView/);
  assert.match(widget, /GaugesView/);
  assert.match(widget, /TerminalView/);
  assert.match(widget, /ClassicSpark/);
  assert.doesNotMatch(widget, /@keyframes|animation:/);
});

test("the net-traffic API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/net-traffic", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: "nope" })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "evil.example:81", origin: undefined, token })?.status, 403);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: "http://evil.example:81", token })?.status, 403);
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "10.10.14.5:81", origin: undefined, token })?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/net-traffic.ts", import.meta.url), "utf8");
  assert.match(route, /GET:/);
  assert.match(route, /readNetTraffic/);
  assert.match(route, /cache-control": "no-store"/);
  assert.doesNotMatch(route, /POST:|PUT:|DELETE:/);
});
