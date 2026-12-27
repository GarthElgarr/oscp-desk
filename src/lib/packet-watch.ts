/** Pure helpers for the Packet Watch widget. Capture itself lives on the server. */

export const PACKET_WATCH_CAP = 50;
export const PACKET_WATCH_ANY = "any";
export const PACKET_WATCH_IFACE_RE = /^[A-Za-z0-9_.:-]{1,32}$/;
export const PACKET_WATCH_FILTERS = ["icmp", "dns", "http", "smb", "tcp-syn", "all"] as const;
export type PacketWatchFilter = (typeof PACKET_WATCH_FILTERS)[number];
export const PACKET_WATCH_FILTER_DEFAULT: PacketWatchFilter = "icmp";

export const PACKET_WATCH_FILTER_ARGS: Record<PacketWatchFilter, readonly string[]> = {
  icmp: ["icmp"],
  dns: ["udp", "port", "53"],
  http: ["tcp", "port", "80", "or", "tcp", "port", "8080", "or", "tcp", "port", "8000"],
  smb: ["tcp", "port", "445"],
  "tcp-syn": ["tcp[tcpflags] & tcp-syn != 0"],
  all: [],
};

export const PACKET_WATCH_FILTER_LABEL: Record<PacketWatchFilter, string> = {
  icmp: "ICMP",
  dns: "DNS",
  http: "HTTP",
  smb: "SMB",
  "tcp-syn": "TCP SYN",
  all: "All",
};

export type PacketWatchPacket = {
  id: string;
  time: string;
  srcIp: string;
  dstIp: string;
  proto: string;
  summary: string;
  raw: string;
};

export type PacketWatchSource = {
  srcIp: string;
  hits: number;
  lastSeen: string;
};

export type PacketWatchSnapshot = {
  running: boolean;
  iface: string;
  filter: PacketWatchFilter;
  interfaces: string[];
  packets: PacketWatchPacket[];
  sources: PacketWatchSource[];
  error: string;
};

const SHELL_SAFE = /^[A-Za-z0-9_.:-]+$/;
const IPV4_ENDPOINT = /^(\d{1,3}(?:\.\d{1,3}){3})(?:\.(\d{1,5}))?$/;
const TIMESTAMP = /^(\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s+(.*)$/;
const IP_LINE = /^(IP6?)\s+(\S+)\s+>\s+(\S+):\s+(.*)$/;

export function isPacketWatchFilter(value: unknown): value is PacketWatchFilter {
  return typeof value === "string" && (PACKET_WATCH_FILTERS as readonly string[]).includes(value);
}

/** Allow-listed preset names only. Arbitrary BPF or shell strings return null. */
export function parsePacketWatchFilter(value: unknown): PacketWatchFilter | null {
  return isPacketWatchFilter(value) ? value : null;
}

export function packetWatchFilterArgs(filter: PacketWatchFilter): string[] {
  return [...PACKET_WATCH_FILTER_ARGS[filter]];
}

export function packetWatchTcpdumpArgs(iface: string, filter: PacketWatchFilter): string[] {
  return ["-l", "-n", "-i", iface, ...packetWatchFilterArgs(filter)];
}

function quoteCliArg(arg: string): string {
  if (SHELL_SAFE.test(arg)) return arg;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

/** User-facing tcpdump line for the current interface and preset. */
export function formatPacketWatchCli(iface: string, filter: PacketWatchFilter): string {
  const pick = parsePacketWatchFilter(filter) ?? PACKET_WATCH_FILTER_DEFAULT;
  const name = typeof iface === "string" && iface ? iface : PACKET_WATCH_ANY;
  return ["tcpdump", "-i", name, ...packetWatchFilterArgs(pick)].map(quoteCliArg).join(" ");
}

export function parseProcNetDevNames(text: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim();
    if (!name || name.includes(" ") || seen.has(name)) continue;
    if (!PACKET_WATCH_IFACE_RE.test(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

function ifaceSortRank(name: string): number {
  if (name === PACKET_WATCH_ANY) return -1;
  if (name.startsWith("tun") || name.startsWith("tap") || name.startsWith("wg")) return 0;
  if (name.startsWith("eth") || name.startsWith("en") || name.startsWith("wl")) return 1;
  return 2;
}

/** `"any"` first, then live `/proc/net/dev` names. */
export function listPacketWatchInterfaces(procNames: readonly string[]): string[] {
  const unique = [...new Set(procNames.filter((name) => PACKET_WATCH_IFACE_RE.test(name)))];
  unique.sort((a, b) => ifaceSortRank(a) - ifaceSortRank(b) || a.localeCompare(b, "en"));
  return [PACKET_WATCH_ANY, ...unique.filter((name) => name !== PACKET_WATCH_ANY)];
}

export function isAllowedPacketWatchIface(iface: unknown, procNames: readonly string[]): iface is string {
  if (typeof iface !== "string" || !PACKET_WATCH_IFACE_RE.test(iface)) return false;
  if (iface === PACKET_WATCH_ANY) return true;
  return procNames.includes(iface);
}

export function defaultPacketWatchIface(interfaces: readonly string[]): string {
  if (interfaces.includes("tun0")) return "tun0";
  if (interfaces.includes(PACKET_WATCH_ANY)) return PACKET_WATCH_ANY;
  return interfaces[0] ?? PACKET_WATCH_ANY;
}

function parseEndpoint(token: string, ipv6: boolean): { ip: string; port: string } {
  if (!ipv6) {
    const v4 = token.match(IPV4_ENDPOINT);
    if (v4) return { ip: v4[1] ?? token, port: v4[2] ?? "" };
  }
  if (token.includes(":")) {
    const withPort = token.match(/^(.*)\.(\d{1,5})$/);
    if (withPort && withPort[1]?.includes(":")) return { ip: withPort[1], port: withPort[2] ?? "" };
    return { ip: token, port: "" };
  }
  return { ip: token, port: "" };
}

function detectProto(summary: string, srcPort: string, dstPort: string): string {
  if (/\bICMP6?\b/i.test(summary) || /^ICMP/i.test(summary)) return "ICMP";
  if (/\bFlags\s*\[/.test(summary)) return "TCP";
  if (/\b(?:A|AAAA|PTR|MX|NS|SOA|TXT|CNAME)\?/i.test(summary) || /\bNXDomain\b/i.test(summary)) return "DNS";
  if (srcPort === "53" || dstPort === "53") return "DNS";
  if (srcPort || dstPort) return "UDP";
  return "IP";
}

function skipTcpdumpNoise(line: string): boolean {
  if (/^tcpdump:/i.test(line)) return true;
  if (/^listening on /i.test(line)) return true;
  if (/packets captured$/i.test(line)) return true;
  if (/packets received by filter$/i.test(line)) return true;
  if (/packets dropped by kernel$/i.test(line)) return true;
  return false;
}

/** Parse one `tcpdump -l -n` stdout line. Noise and blank lines return null. */
export function parseTcpdumpLine(raw: string, id = ""): PacketWatchPacket | null {
  const line = raw.replace(/\r$/, "").trim();
  if (!line || skipTcpdumpNoise(line)) return null;

  let rest = line;
  let time = "";
  const stamped = rest.match(TIMESTAMP);
  if (stamped) {
    time = stamped[1] ?? "";
    rest = stamped[2] ?? rest;
  }

  const ip = rest.match(IP_LINE);
  if (!ip) {
    return { id, time, srcIp: "", dstIp: "", proto: "", summary: rest, raw: line };
  }

  const ipv6 = ip[1] === "IP6";
  const src = parseEndpoint(ip[2] ?? "", ipv6);
  const dst = parseEndpoint(ip[3] ?? "", ipv6);
  const summary = ip[4] ?? "";
  return {
    id,
    time,
    srcIp: src.ip,
    dstIp: dst.ip,
    proto: detectProto(summary, src.port, dst.port),
    summary,
    raw: line,
  };
}

export function pushPacketRing<T>(history: readonly T[], sample: T, cap = PACKET_WATCH_CAP): T[] {
  const limit = Math.max(1, Math.floor(cap));
  const next = history.length >= limit ? history.slice(history.length - limit + 1) : history.slice();
  next.push(sample);
  return next;
}

export function recordPacketSource(
  sources: readonly PacketWatchSource[],
  srcIp: string,
  lastSeen: string,
): PacketWatchSource[] {
  if (!srcIp) return sources.map((row) => ({ ...row }));
  const next = sources.map((row) => ({ ...row }));
  const found = next.find((row) => row.srcIp === srcIp);
  if (found) {
    found.hits += 1;
    found.lastSeen = lastSeen;
    return next;
  }
  next.push({ srcIp, hits: 1, lastSeen });
  return next;
}

export function sortPacketSources(sources: readonly PacketWatchSource[]): PacketWatchSource[] {
  return [...sources].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen) || b.hits - a.hits || a.srcIp.localeCompare(b.srcIp, "en"));
}

export function isTcpdumpPermissionError(text: string): boolean {
  return /permission|not permitted|don't have permission|CAP_NET_RAW|You don't have permission to capture/i.test(text);
}

export function tcpdumpMissingError(): string {
  return "tcpdump is not installed.";
}

export function tcpdumpPermissionMessage(): string {
  return "tcpdump needs root or CAP_NET_RAW";
}
