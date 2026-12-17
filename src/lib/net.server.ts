import { networkInterfaces } from "node:os";

/** A tunnel address the desk can hand to a transfer command. Empty when no VPN interface is up. */
export type TunnelAddress = { iface: string; ip: string };

export type TunnelNic = {
  address: string;
  family: string | number;
  internal: boolean;
};

/** `os.networkInterfaces()` shape, or a map injected by a test. */
export type TunnelNicMap = Readonly<Record<string, readonly TunnelNic[] | undefined>>;

const EMPTY: TunnelAddress = { iface: "", ip: "" };

function isIpv4(family: string | number): boolean {
  return family === "IPv4" || family === 4;
}

function usableIpv4(list: readonly TunnelNic[] | undefined): string {
  if (!list) return "";
  for (const nic of list) {
    if (nic.internal || !isIpv4(nic.family)) continue;
    if (!nic.address) continue;
    return nic.address;
  }
  return "";
}

function tunnelRank(name: string): number {
  if (name.startsWith("tun")) return 0;
  if (name.startsWith("tap")) return 1;
  return 2;
}

/**
 * Live VPN address. `tun0` wins when it has a non-internal IPv4 address.
 * Otherwise the first `tun*` interface, then the first `tap*`.
 * Loopback, internal, and IPv6-only interfaces are ignored.
 */
export function findTunnelAddress(interfaces?: TunnelNicMap): TunnelAddress {
  const map = interfaces ?? (networkInterfaces() as TunnelNicMap);
  const tun0 = usableIpv4(map.tun0);
  if (tun0) return { iface: "tun0", ip: tun0 };

  const names = Object.keys(map)
    .filter((name) => name !== "tun0" && (name.startsWith("tun") || name.startsWith("tap")))
    .sort((a, b) => tunnelRank(a) - tunnelRank(b) || a.localeCompare(b, "en"));

  for (const name of names) {
    const ip = usableIpv4(map[name]);
    if (ip) return { iface: name, ip };
  }
  return EMPTY;
}
