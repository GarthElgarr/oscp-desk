import { readFileSync } from "node:fs";
import { parseProcNetDev, type NetTrafficSnapshot } from "./net-traffic.ts";

export const PROC_NET_DEV = "/proc/net/dev";

type ReadUtf8 = (path: string, encoding: "utf8") => string;

/**
 * Live interface counters. Linux reads `/proc/net/dev` with no extra privileges.
 * Other platforms, or a missing table, return an empty snapshot instead of throwing.
 */
export function readNetTraffic(options?: {
  now?: number;
  platform?: NodeJS.Platform;
  readFile?: ReadUtf8;
}): NetTrafficSnapshot {
  const timestampMs = options?.now ?? Date.now();
  const platform = options?.platform ?? process.platform;
  if (platform !== "linux") return { timestampMs, available: false, interfaces: [] };
  try {
    const readFile = options?.readFile ?? ((path, encoding) => readFileSync(path, encoding));
    const text = readFile(PROC_NET_DEV, "utf8");
    return { timestampMs, available: true, interfaces: parseProcNetDev(text) };
  } catch {
    return { timestampMs, available: false, interfaces: [] };
  }
}
