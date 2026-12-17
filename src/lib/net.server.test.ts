import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findTunnelAddress, type TunnelNic, type TunnelNicMap } from "./net.server.ts";

function nic(address: string, family: TunnelNic["family"], internal = false): TunnelNic {
  return { address, family, internal };
}

const v4 = (address: string) => nic(address, "IPv4");

test("tun0 is preferred over eth0 and tun1", () => {
  const map: TunnelNicMap = {
    eth0: [v4("198.51.100.8")],
    tun1: [v4("192.0.2.11")],
    lo: [nic("127.0.0.1", "IPv4", true)],
    tun0: [nic("fe80::1", "IPv6"), v4("192.0.2.10")],
  };
  assert.deepEqual(findTunnelAddress(map), { iface: "tun0", ip: "192.0.2.10" });
});

test("a tun interface is used when tun0 has no usable IPv4 address", () => {
  const map: TunnelNicMap = {
    eth0: [v4("198.51.100.8")],
    tap0: [v4("203.0.113.4")],
    tun0: [nic("2001:db8::1", "IPv6"), nic("127.0.0.1", 4, true)],
    tun2: [v4("192.0.2.22")],
    tun1: [nic("192.0.2.11", 4)],
  };
  assert.deepEqual(findTunnelAddress(map), { iface: "tun1", ip: "192.0.2.11" });
});

test("a tap interface is the fallback when no tun interface is up", () => {
  const map: TunnelNicMap = {
    eth0: [v4("198.51.100.8")],
    wlan0: [v4("203.0.113.9")],
    tap1: [v4("203.0.113.6")],
    tap0: [v4("203.0.113.4"), nic("2001:db8::2", 6)],
  };
  assert.deepEqual(findTunnelAddress(map), { iface: "tap0", ip: "203.0.113.4" });
});

test("internal and IPv6-only interfaces are ignored", () => {
  const map: TunnelNicMap = {
    tun0: [nic("192.0.2.10", "IPv4", true), nic("2001:db8::10", "IPv6")],
    tun1: [nic("192.0.2.11", "IPv6")],
    tap0: [nic("203.0.113.4", 6)],
    eth0: [v4("198.51.100.8")],
  };
  assert.deepEqual(findTunnelAddress(map), { iface: "", ip: "" });
});

test("no tunnel interface returns an empty address", () => {
  assert.deepEqual(findTunnelAddress({}), { iface: "", ip: "" });
  assert.deepEqual(findTunnelAddress({ eth0: [v4("198.51.100.8")], lo: [nic("127.0.0.1", "IPv4", true)] }), {
    iface: "",
    ip: "",
  });
  assert.deepEqual(findTunnelAddress({ tun0: undefined, tap0: [] }), { iface: "", ip: "" });
});

test("the tun0 route is a read-only JSON response that is not cached", () => {
  const route = readFileSync(new URL("../routes/api/tun0.ts", import.meta.url), "utf8");
  assert.match(route, /GET:/);
  assert.match(route, /findTunnelAddress/);
  assert.match(route, /cache-control": "no-store"/);
  assert.doesNotMatch(route, /POST:|PUT:|DELETE:/);
});
