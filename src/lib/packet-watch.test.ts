import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import test from "node:test";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";
import {
  PACKET_WATCH_CAP,
  PACKET_WATCH_FILTER_ARGS,
  defaultPacketWatchIface,
  formatPacketWatchCli,
  isAllowedPacketWatchIface,
  listPacketWatchInterfaces,
  parsePacketWatchFilter,
  parseProcNetDevNames,
  parseTcpdumpLine,
  pushPacketRing,
  recordPacketSource,
  sortPacketSources,
  type PacketWatchPacket,
} from "./packet-watch.ts";
import {
  clearPacketWatch,
  readPacketWatch,
  resetPacketWatchForTests,
  setPacketWatchHooks,
  startPacketWatch,
  stopPacketWatch,
} from "./packet-watch.server.ts";

const SAMPLE_DEV = `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo:    3219      35    0    0    0     0          0         0     3219      35    0    0    0     0       0          0
enp0s3:  802306    1048    0    0    0     0          0         0   219554     875    0    0    0     0       0          0
  tun0:   12000     80    0    0    0     0          0         0     4400      40    0    0    0     0       0          0
docker0:       0       0    0    0    0     0          0         0        0       0    0    2    0     0       0          0
`;

class FakeChild extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed = false;
  kill(): boolean {
    this.killed = true;
    queueMicrotask(() => this.emit("exit", 0, "SIGTERM"));
    return true;
  }
}

function packet(id: string, srcIp: string): PacketWatchPacket {
  return {
    id,
    time: "12:00:00.000001",
    srcIp,
    dstIp: "192.0.2.5",
    proto: "ICMP",
    summary: "ICMP echo request, id 1, seq 1, length 64",
    raw: `12:00:00.000001 IP ${srcIp} > 192.0.2.5: ICMP echo request, id 1, seq 1, length 64`,
  };
}

test("tcpdump ICMP echo request and reply lines parse source and destination IPs", () => {
  const request = parseTcpdumpLine(
    "12:34:56.789012 IP 192.0.2.10 > 192.0.2.5: ICMP echo request, id 1234, seq 1, length 64",
    "1",
  );
  assert.deepEqual(request, {
    id: "1",
    time: "12:34:56.789012",
    srcIp: "192.0.2.10",
    dstIp: "192.0.2.5",
    proto: "ICMP",
    summary: "ICMP echo request, id 1234, seq 1, length 64",
    raw: "12:34:56.789012 IP 192.0.2.10 > 192.0.2.5: ICMP echo request, id 1234, seq 1, length 64",
  });
  const reply = parseTcpdumpLine("12:34:56.789100 IP 192.0.2.5 > 192.0.2.10: ICMP echo reply, id 1234, seq 1, length 64", "2");
  assert.equal(reply?.srcIp, "192.0.2.5");
  assert.equal(reply?.dstIp, "192.0.2.10");
  assert.equal(reply?.proto, "ICMP");
  assert.match(reply?.summary ?? "", /echo reply/);
});

test("tcpdump TCP and UDP/DNS lines split addresses from ports", () => {
  const syn = parseTcpdumpLine(
    "01:02:03.000004 IP 192.0.2.10.54321 > 192.0.2.5.80: Flags [S], seq 1, win 64240, length 0",
    "3",
  );
  assert.equal(syn?.srcIp, "192.0.2.10");
  assert.equal(syn?.dstIp, "192.0.2.5");
  assert.equal(syn?.proto, "TCP");
  const dns = parseTcpdumpLine("01:02:03.000005 IP 192.0.2.10.53000 > 192.0.2.53.53: 12+ A? example.com. (29)", "4");
  assert.equal(dns?.srcIp, "192.0.2.10");
  assert.equal(dns?.dstIp, "192.0.2.53");
  assert.equal(dns?.proto, "DNS");
  const six = parseTcpdumpLine("01:02:03.000006 IP6 2001:db8::10 > 2001:db8::5: ICMP6, echo request, seq 1, length 64", "5");
  assert.equal(six?.srcIp, "2001:db8::10");
  assert.equal(six?.dstIp, "2001:db8::5");
  assert.equal(six?.proto, "ICMP");
  assert.equal(parseTcpdumpLine("tcpdump: verbose output suppressed, use -v[v]... for full protocol decode"), null);
  assert.equal(parseTcpdumpLine("listening on tun0, link-type RAW (Raw IP), snapshot length 262144 bytes"), null);
});

test("seen source IPs aggregate hit counts and last-seen times", () => {
  let sources = recordPacketSource([], "192.0.2.10", "12:00:00.1");
  sources = recordPacketSource(sources, "192.0.2.11", "12:00:00.2");
  sources = recordPacketSource(sources, "192.0.2.10", "12:00:00.3");
  sources = recordPacketSource(sources, "192.0.2.10", "12:00:00.4");
  const ping = sources.find((row) => row.srcIp === "192.0.2.10");
  assert.deepEqual(ping, { srcIp: "192.0.2.10", hits: 3, lastSeen: "12:00:00.4" });
  assert.equal(sources.find((row) => row.srcIp === "192.0.2.11")?.hits, 1);
  assert.deepEqual(
    sortPacketSources(sources).map((row) => row.srcIp),
    ["192.0.2.10", "192.0.2.11"],
  );
});

test("the packet ring keeps only the latest 50 entries", () => {
  let ring: PacketWatchPacket[] = [];
  for (let i = 1; i <= 55; i += 1) ring = pushPacketRing(ring, packet(String(i), "192.0.2.10"));
  assert.equal(ring.length, PACKET_WATCH_CAP);
  assert.equal(ring[0]?.id, "6");
  assert.equal(ring[ring.length - 1]?.id, "55");
});

test("interface names come from /proc/net/dev and only any or an exact live name is allowed", () => {
  const proc = parseProcNetDevNames(SAMPLE_DEV);
  assert.deepEqual(proc, ["lo", "enp0s3", "tun0", "docker0"]);
  const listed = listPacketWatchInterfaces(proc);
  assert.equal(listed[0], "any");
  assert.equal(listed.includes("tun0"), true);
  assert.equal(listed.includes("lo"), true);
  assert.equal(defaultPacketWatchIface(listed), "tun0");
  assert.equal(defaultPacketWatchIface(["any", "enp0s3"]), "any");
  assert.equal(isAllowedPacketWatchIface("any", proc), true);
  assert.equal(isAllowedPacketWatchIface("tun0", proc), true);
  assert.equal(isAllowedPacketWatchIface("tun1", proc), false);
  assert.equal(isAllowedPacketWatchIface("tun0;id", proc), false);
  assert.equal(isAllowedPacketWatchIface("eth0 && reboot", proc), false);
  assert.equal(isAllowedPacketWatchIface("../tun0", proc), false);
});

test("filter presets are an allow-list and arbitrary BPF strings are rejected", () => {
  assert.equal(parsePacketWatchFilter("icmp"), "icmp");
  assert.equal(parsePacketWatchFilter("dns"), "dns");
  assert.equal(parsePacketWatchFilter("http"), "http");
  assert.equal(parsePacketWatchFilter("smb"), "smb");
  assert.equal(parsePacketWatchFilter("tcp-syn"), "tcp-syn");
  assert.equal(parsePacketWatchFilter("all"), "all");
  assert.equal(parsePacketWatchFilter("icmp or host 192.0.2.10"), null);
  assert.equal(parsePacketWatchFilter("tcp port 22"), null);
  assert.equal(parsePacketWatchFilter("'; reboot; '"), null);
  assert.equal(parsePacketWatchFilter(""), null);
  assert.deepEqual([...PACKET_WATCH_FILTER_ARGS.icmp], ["icmp"]);
  assert.deepEqual([...PACKET_WATCH_FILTER_ARGS.dns], ["udp", "port", "53"]);
  assert.deepEqual([...PACKET_WATCH_FILTER_ARGS.smb], ["tcp", "port", "445"]);
  assert.deepEqual([...PACKET_WATCH_FILTER_ARGS.all], []);
});

test("the live CLI line follows the selected interface and filter preset", () => {
  assert.equal(formatPacketWatchCli("tun0", "icmp"), "tcpdump -i tun0 icmp");
  assert.equal(formatPacketWatchCli("tun0", "dns"), "tcpdump -i tun0 udp port 53");
  assert.equal(formatPacketWatchCli("any", "http"), "tcpdump -i any tcp port 80 or tcp port 8080 or tcp port 8000");
  assert.equal(formatPacketWatchCli("tun0", "smb"), "tcpdump -i tun0 tcp port 445");
  assert.equal(formatPacketWatchCli("tun0", "tcp-syn"), "tcpdump -i tun0 'tcp[tcpflags] & tcp-syn != 0'");
  assert.equal(formatPacketWatchCli("enp0s3", "all"), "tcpdump -i enp0s3");
});

test("starting a capture uses allow-listed argv and a second start replaces the first child", async () => {
  resetPacketWatchForTests();
  const spawned: { command: string; args: string[]; child: FakeChild }[] = [];
  setPacketWatchHooks({
    readFile: () => SAMPLE_DEV,
    spawn: (command, args) => {
      const child = new FakeChild();
      spawned.push({ command, args: [...args], child });
      return child as never;
    },
  });
  try {
    const badIface = startPacketWatch("tun9", "icmp");
    assert.equal(badIface.ok, false);
    const badFilter = startPacketWatch("tun0", "icmp or host 1.1.1.1");
    assert.equal(badFilter.ok, false);
    const started = startPacketWatch("tun0", "icmp");
    assert.equal(started.ok, true);
    if (started.ok) {
      assert.equal(started.snapshot.running, true);
      assert.equal(started.snapshot.iface, "tun0");
      assert.equal(started.snapshot.filter, "icmp");
    }
    assert.equal(spawned[0]?.command, "tcpdump");
    assert.deepEqual(spawned[0]?.args, ["-l", "-n", "-i", "tun0", "icmp"]);
    spawned[0]?.child.stdout.write("12:00:00.1 IP 192.0.2.10 > 192.0.2.5: ICMP echo request, id 1, seq 1, length 64\n");
    spawned[0]?.child.stdout.write("12:00:00.2 IP 192.0.2.10 > 192.0.2.5: ICMP echo request, id 1, seq 2, length 64\n");
    await new Promise((resolve) => setImmediate(resolve));
    const live = readPacketWatch();
    assert.equal(live.packets.length, 2);
    assert.equal(live.sources[0]?.srcIp, "192.0.2.10");
    assert.equal(live.sources[0]?.hits, 2);
    const restarted = startPacketWatch("any", "dns");
    assert.equal(restarted.ok, true);
    assert.equal(spawned[0]?.child.killed, true);
    assert.deepEqual(spawned[1]?.args, ["-l", "-n", "-i", "any", "udp", "port", "53"]);
    stopPacketWatch();
    assert.equal(readPacketWatch().running, false);
    assert.equal(readPacketWatch().packets.length, 2);
    clearPacketWatch();
    assert.equal(readPacketWatch().packets.length, 0);
    assert.equal(readPacketWatch().sources.length, 0);
  } finally {
    resetPacketWatchForTests();
    setPacketWatchHooks({ spawn: null, readFile: null });
  }
});

test("a missing tcpdump binary or a permission error stops cleanly with a readable message", async () => {
  resetPacketWatchForTests();
  setPacketWatchHooks({
    readFile: () => SAMPLE_DEV,
    spawn: () => {
      const child = new FakeChild();
      queueMicrotask(() => {
        const err = new Error("spawn tcpdump ENOENT") as NodeJS.ErrnoException;
        err.code = "ENOENT";
        child.emit("error", err);
      });
      return child as never;
    },
  });
  try {
    startPacketWatch("tun0", "icmp");
    await new Promise((resolve) => setImmediate(resolve));
    const missing = readPacketWatch();
    assert.equal(missing.running, false);
    assert.equal(missing.error, "tcpdump is not installed.");
  } finally {
    resetPacketWatchForTests();
  }

  setPacketWatchHooks({
    readFile: () => SAMPLE_DEV,
    spawn: () => {
      const child = new FakeChild();
      queueMicrotask(() => {
        child.stderr.write("You don't have permission to capture on that device (socket: Operation not permitted)\n");
      });
      return child as never;
    },
  });
  try {
    startPacketWatch("tun0", "icmp");
    await new Promise((resolve) => setImmediate(resolve));
    const denied = readPacketWatch();
    assert.equal(denied.running, false);
    assert.equal(denied.error, "tcpdump needs root or CAP_NET_RAW");
  } finally {
    resetPacketWatchForTests();
    setPacketWatchHooks({ spawn: null, readFile: null });
  }
});

test("the Packet Watch widget sits under NET I/O, polls only while live, and shows the CLI line", () => {
  const widget = readFileSync(new URL("../components/packet-watch.tsx", import.meta.url), "utf8");
  const desk = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(widget, /PACKET WATCH/);
  assert.match(widget, /packet-watch-iface/);
  assert.match(widget, /packet-watch-filter/);
  assert.match(widget, /Start/);
  assert.match(widget, /Stop/);
  assert.match(widget, /Clear/);
  assert.match(widget, /Copy/);
  assert.match(widget, /formatPacketWatchCli/);
  assert.match(widget, /document\.hidden/);
  assert.match(widget, /\/api\/packet-watch/);
  assert.match(widget, /max-h-\[110px\]/);
  assert.doesNotMatch(widget, /@keyframes|animation:/);
  const netAt = desk.indexOf("<NetTrafficMonitor");
  const watchAt = desk.indexOf("<PacketWatchMonitor");
  assert.ok(netAt >= 0 && watchAt > netAt);
});

test("the packet-watch API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/packet-watch", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "POST", host: "127.0.0.1:81", origin: undefined, contentType: "application/json", token })?.status ?? null, null);
  assert.equal(guardNodeRequest({ ...base, method: "POST", host: "evil.example:81", origin: undefined, contentType: "application/json", token })?.status, 403);
  assert.equal(
    guardNodeRequest({ ...base, method: "POST", host: "127.0.0.1:81", origin: "http://evil.example:81", contentType: "application/json", token })
      ?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/packet-watch.ts", import.meta.url), "utf8");
  assert.match(route, /GET:/);
  assert.match(route, /POST:/);
  assert.match(route, /readPacketWatch/);
  assert.match(route, /startPacketWatch/);
  assert.match(route, /cache-control": "no-store"/);
});
