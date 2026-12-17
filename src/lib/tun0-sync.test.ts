import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setGlobals, getGlobals } from "./desk-globals.ts";
import { resolveGlobalField } from "./use-global-field.ts";
import {
  applyTunnelSighting,
  freshTunnelSession,
  noteManualLocalIp,
  reduceTunnel,
  resetTunnelSession,
  type TunnelSession,
} from "./tun0-sync.ts";

const idle: TunnelSession = freshTunnelSession();

test("the first sighting replaces a stored address from the previous page load", () => {
  const next = reduceTunnel(idle, { localIp: "192.0.2.5", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(next.localIp, "192.0.2.10");
  assert.equal(next.iface, "tun0");
  assert.equal(next.session.manualIp, false);
  assert.equal(next.session.lastAutoIp, "192.0.2.10");
});

test("an empty stored address is filled, and a repeated sighting stays quiet", () => {
  const first = reduceTunnel(idle, { localIp: "", iface: "" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.deepEqual(
    { localIp: first.localIp, iface: first.iface },
    { localIp: "192.0.2.10", iface: "tun0" },
  );
  const again = reduceTunnel(first.session, { localIp: first.localIp, iface: first.iface }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(again.localIp, "192.0.2.10");
  assert.equal(again.iface, "tun0");
});

test("a manual address is kept while the tunnel address stays the same", () => {
  const seen = reduceTunnel(idle, { localIp: "192.0.2.5", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  const typed: TunnelSession = { ...seen.session, manualIp: true };
  const kept = reduceTunnel(typed, { localIp: "198.51.100.9", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(kept.localIp, "198.51.100.9");
  assert.equal(kept.session.manualIp, true);
});

test("a new tunnel address replaces a manual override", () => {
  const seen = reduceTunnel(idle, { localIp: "", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  const typed: TunnelSession = { ...seen.session, manualIp: true };
  const next = reduceTunnel(typed, { localIp: "198.51.100.9", iface: "tun0" }, { ip: "192.0.2.30", iface: "tun1" });
  assert.equal(next.localIp, "192.0.2.30");
  assert.equal(next.iface, "tun1");
  assert.equal(next.session.manualIp, false);
  assert.equal(next.session.lastAutoIp, "192.0.2.30");
});

test("typing before the first sighting is not replaced by that sighting", () => {
  const typed: TunnelSession = { ...idle, manualIp: true };
  const next = reduceTunnel(typed, { localIp: "198.51.100.9", iface: "eth0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(next.localIp, "198.51.100.9");
  assert.equal(next.iface, "eth0");
  assert.equal(next.session.lastAutoIp, "192.0.2.10");
});

test("a cleared address is filled again, and a named interface is left alone", () => {
  const seen = reduceTunnel(idle, { localIp: "192.0.2.10", iface: "eth0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(seen.iface, "eth0");
  const cleared = reduceTunnel(seen.session, { localIp: "", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(cleared.localIp, "192.0.2.10");
});

test("a stored tap interface follows the live tunnel, then a typed name stays", () => {
  const first = reduceTunnel(idle, { localIp: "", iface: "tap0" }, { ip: "203.0.113.4", iface: "tap0" });
  assert.equal(first.iface, "tap0");
  const tun = reduceTunnel(first.session, { localIp: first.localIp, iface: first.iface }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(tun.iface, "tun0");
  assert.equal(tun.localIp, "192.0.2.10");
  const named = reduceTunnel(tun.session, { localIp: tun.localIp, iface: "eth0" }, { ip: "192.0.2.10", iface: "tun0" });
  assert.equal(named.iface, "eth0");
});

test("a missing tunnel does not clear the stored address", () => {
  const seen = reduceTunnel(idle, { localIp: "192.0.2.10", iface: "tun0" }, { ip: "192.0.2.10", iface: "tun0" });
  const down = reduceTunnel(seen.session, { localIp: seen.localIp, iface: seen.iface }, { ip: "", iface: "" });
  assert.equal(down.localIp, "192.0.2.10");
  assert.equal(down.iface, "tun0");
  assert.equal(down.session.lastAutoIp, "192.0.2.10");
});

test("applyTunnelSighting writes globals and keeps a manual address for the same tunnel", () => {
  resetTunnelSession();
  setGlobals({ localIp: "192.0.2.5", iface: "tun0", target: "198.51.100.20" });
  applyTunnelSighting({ ip: "192.0.2.10", iface: "tun0" });
  assert.equal(getGlobals().localIp, "192.0.2.10");
  assert.equal(getGlobals().target, "198.51.100.20");
  noteManualLocalIp();
  setGlobals({ localIp: "198.51.100.9" });
  applyTunnelSighting({ ip: "192.0.2.10", iface: "tun0" });
  assert.equal(getGlobals().localIp, "198.51.100.9");
  applyTunnelSighting({ ip: "192.0.2.30", iface: "tun1" });
  assert.equal(getGlobals().localIp, "192.0.2.30");
  assert.equal(getGlobals().iface, "tun1");
  resetTunnelSession();
  setGlobals({ localIp: "", iface: "", target: "" });
});

test("an unedited field follows a tunnel address that arrives after mount", () => {
  assert.equal(resolveGlobalField(null, "", "0.0.0.0"), "0.0.0.0");
  assert.equal(resolveGlobalField(null, "192.0.2.5"), "192.0.2.5");
  assert.equal(resolveGlobalField(null, "192.0.2.10"), "192.0.2.10");
  assert.equal(resolveGlobalField("198.51.100.9", "192.0.2.10"), "198.51.100.9");
  assert.equal(resolveGlobalField("", "192.0.2.10"), "");

  const hook = readFileSync(new URL("./use-global-field.ts", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/uploads-panel.tsx", import.meta.url), "utf8");
  const config = readFileSync(new URL("../components/global-config.tsx", import.meta.url), "utf8");
  assert.match(hook, /return \[resolveGlobalField\(override, globalValue, fallback\), set\]/);
  assert.doesNotMatch(hook, /useEffect/);
  assert.match(panel, /useGlobalField\(globals\.localIp\)/);
  assert.match(panel, /transferPlan\(\{\s*host/);
  assert.match(panel, /transferBundle\(\{\s*host/);
  assert.match(panel, /useTunnelWatch\(\)/);
  assert.match(panel, /refreshTunnelAddress\(\)/);
  assert.match(config, /useTunnelWatch\(\)/);
  assert.match(config, /noteManualLocalIp\(\)/);
  assert.match(config, /refreshTunnelAddress\(\{ force: true \}\)/);
  assert.match(config, /Detect tun0/);
});
