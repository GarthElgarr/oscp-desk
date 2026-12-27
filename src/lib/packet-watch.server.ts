import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  PACKET_WATCH_ANY,
  PACKET_WATCH_FILTER_DEFAULT,
  defaultPacketWatchIface,
  isAllowedPacketWatchIface,
  isTcpdumpPermissionError,
  listPacketWatchInterfaces,
  packetWatchTcpdumpArgs,
  parsePacketWatchFilter,
  parseProcNetDevNames,
  parseTcpdumpLine,
  pushPacketRing,
  recordPacketSource,
  sortPacketSources,
  tcpdumpMissingError,
  tcpdumpPermissionMessage,
  type PacketWatchFilter,
  type PacketWatchPacket,
  type PacketWatchSnapshot,
  type PacketWatchSource,
} from "./packet-watch.ts";

export const PROC_NET_DEV = "/proc/net/dev";

const WATCH_SLOT = Symbol.for("oscp.packet.watch");

type ReadUtf8 = (path: string, encoding: "utf8") => string;

type SpawnTcpdump = (
  command: string,
  args: readonly string[],
  options: { shell: false; stdio: ["ignore", "pipe", "pipe"] },
) => ChildProcess;

type WatchState = {
  running: boolean;
  iface: string;
  filter: PacketWatchFilter;
  packets: PacketWatchPacket[];
  sources: PacketWatchSource[];
  error: string;
  child: ChildProcess | null;
  seq: number;
  stdoutBuf: string;
  stderrBuf: string;
  stopping: boolean;
  cleanupArmed: boolean;
};

type WatchBag = typeof globalThis & { [WATCH_SLOT]?: WatchState };

function emptyState(): WatchState {
  return {
    running: false,
    iface: PACKET_WATCH_ANY,
    filter: PACKET_WATCH_FILTER_DEFAULT,
    packets: [],
    sources: [],
    error: "",
    child: null,
    seq: 0,
    stdoutBuf: "",
    stderrBuf: "",
    stopping: false,
    cleanupArmed: false,
  };
}

function state(): WatchState {
  const bag = globalThis as WatchBag;
  if (!bag[WATCH_SLOT]) bag[WATCH_SLOT] = emptyState();
  return bag[WATCH_SLOT]!;
}

function defaultSpawn(command: string, args: readonly string[], options: { shell: false; stdio: ["ignore", "pipe", "pipe"] }): ChildProcess {
  return spawn(command, [...args], options);
}

let spawnTcpdump: SpawnTcpdump = defaultSpawn;
let readFile: ReadUtf8 = (path, encoding) => readFileSync(path, encoding);

/** Tests replace the process spawner and the `/proc/net/dev` reader. */
export function setPacketWatchHooks(hooks: { spawn?: SpawnTcpdump | null; readFile?: ReadUtf8 | null }): void {
  if ("spawn" in hooks) spawnTcpdump = hooks.spawn ?? defaultSpawn;
  if ("readFile" in hooks) readFile = hooks.readFile ?? ((path, encoding) => readFileSync(path, encoding));
}

export function readPacketWatchProcNames(): string[] {
  try {
    return parseProcNetDevNames(readFile(PROC_NET_DEV, "utf8"));
  } catch {
    return [];
  }
}

export function readPacketWatchInterfaces(): string[] {
  return listPacketWatchInterfaces(readPacketWatchProcNames());
}

function snapshot(): PacketWatchSnapshot {
  const current = state();
  const interfaces = readPacketWatchInterfaces();
  const iface = isAllowedPacketWatchIface(current.iface, readPacketWatchProcNames())
    ? current.iface
    : defaultPacketWatchIface(interfaces);
  return {
    running: current.running,
    iface,
    filter: current.filter,
    interfaces,
    packets: current.packets.slice(),
    sources: sortPacketSources(current.sources),
    error: current.error,
  };
}

export function readPacketWatch(): PacketWatchSnapshot {
  const current = state();
  if (!current.iface || current.iface === PACKET_WATCH_ANY) {
    current.iface = defaultPacketWatchIface(readPacketWatchInterfaces());
  }
  return snapshot();
}

function killChild(current: WatchState): void {
  const child = current.child;
  current.child = null;
  current.running = false;
  current.stdoutBuf = "";
  if (!child) return;
  current.stopping = true;
  try {
    child.kill("SIGTERM");
  } catch {
    /* already gone */
  }
}

function armCleanup(current: WatchState): void {
  if (current.cleanupArmed) return;
  current.cleanupArmed = true;
  const stop = () => {
    killChild(state());
  };
  process.on("exit", stop);
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

function ingestLine(current: WatchState, line: string): void {
  current.seq += 1;
  const packet = parseTcpdumpLine(line, String(current.seq));
  if (!packet) {
    current.seq -= 1;
    return;
  }
  current.packets = pushPacketRing(current.packets, packet);
  const seenAt = packet.time || new Date().toISOString();
  current.sources = recordPacketSource(current.sources, packet.srcIp, seenAt);
}

function attachChild(current: WatchState, child: ChildProcess): void {
  current.child = child;
  current.running = true;
  current.stopping = false;
  current.stdoutBuf = "";
  current.stderrBuf = "";

  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");

  child.stdout?.on("data", (chunk: string) => {
    if (state().child !== child) return;
    const live = state();
    live.stdoutBuf += chunk;
    const parts = live.stdoutBuf.split(/\n/);
    live.stdoutBuf = parts.pop() ?? "";
    for (const line of parts) ingestLine(live, line);
  });

  child.stderr?.on("data", (chunk: string) => {
    if (state().child !== child) return;
    const live = state();
    live.stderrBuf = `${live.stderrBuf}${chunk}`.slice(-4000);
    if (isTcpdumpPermissionError(live.stderrBuf)) {
      live.error = tcpdumpPermissionMessage();
      killChild(live);
    }
  });

  child.on("error", (err: NodeJS.ErrnoException) => {
    const live = state();
    if (live.child !== child && live.child !== null) return;
    live.child = null;
    live.running = false;
    live.error = err.code === "ENOENT" ? tcpdumpMissingError() : err.message || "tcpdump failed to start.";
  });

  child.on("exit", () => {
    const live = state();
    if (live.child !== child) return;
    live.child = null;
    live.running = false;
    if (live.stdoutBuf) {
      ingestLine(live, live.stdoutBuf);
      live.stdoutBuf = "";
    }
    if (live.stopping) {
      live.stopping = false;
      return;
    }
    if (!live.error && isTcpdumpPermissionError(live.stderrBuf)) live.error = tcpdumpPermissionMessage();
    else if (!live.error && live.stderrBuf.trim()) live.error = live.stderrBuf.trim().split(/\n/)[0] ?? "tcpdump stopped.";
  });
}

export type PacketWatchStartResult = { ok: true; snapshot: PacketWatchSnapshot } | { ok: false; status: 400; error: string };

export function startPacketWatch(iface: unknown, filter: unknown): PacketWatchStartResult {
  const procNames = readPacketWatchProcNames();
  if (!isAllowedPacketWatchIface(iface, procNames)) {
    return { ok: false, status: 400, error: "That interface is not available." };
  }
  const preset = parsePacketWatchFilter(filter ?? PACKET_WATCH_FILTER_DEFAULT);
  if (!preset) return { ok: false, status: 400, error: "That filter is not allowed." };

  const current = state();
  killChild(current);
  current.iface = iface;
  current.filter = preset;
  current.error = "";
  armCleanup(current);

  const args = packetWatchTcpdumpArgs(iface, preset);
  let child: ChildProcess;
  try {
    child = spawnTcpdump("tcpdump", args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "";
    current.running = false;
    current.error = code === "ENOENT" ? tcpdumpMissingError() : "tcpdump failed to start.";
    return { ok: true, snapshot: snapshot() };
  }
  attachChild(current, child);
  return { ok: true, snapshot: snapshot() };
}

export function stopPacketWatch(): PacketWatchSnapshot {
  const current = state();
  killChild(current);
  current.stopping = false;
  return snapshot();
}

export function clearPacketWatch(): PacketWatchSnapshot {
  const current = state();
  current.packets = [];
  current.sources = [];
  current.seq = 0;
  return snapshot();
}

export function resetPacketWatchForTests(): void {
  const current = state();
  killChild(current);
  const armed = current.cleanupArmed;
  Object.assign(current, emptyState(), { cleanupArmed: armed });
}
