import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { penelopePlan } from "./penelope-plan.ts";

test("the listen command uses the port and keeps OSCP-safe mode", () => {
  const plan = penelopePlan({ mode: "listen", port: "443", iface: "0.0.0.0", host: "" });
  assert.ok(!("error" in plan));
  if ("error" in plan) return;
  assert.equal(plan.command, "penelope -O -p 443");
  const tun = penelopePlan({ mode: "listen", port: "443", iface: "tun0", host: "" });
  assert.ok(!("error" in tun));
  if ("error" in tun) return;
  assert.equal(tun.command, "penelope -O -p 443 -i tun0");
});

test("a bind connect names the host and refuses a loopback listener", () => {
  const plan = penelopePlan({ mode: "connect", port: "4444", iface: "", host: "10.10.10.10" });
  assert.ok(!("error" in plan));
  if ("error" in plan) return;
  assert.equal(plan.command, "penelope -O -c 10.10.10.10 -p 4444");
  const loop = penelopePlan({ mode: "listen", port: "443", iface: "127.0.0.1", host: "" });
  assert.ok("error" in loop);
});

test("the Penelope card is a cheat sheet, not an embedded shell", () => {
  const card = readFileSync(new URL("../components/penelope-card.tsx", import.meta.url), "utf8");
  assert.match(card, /Penelope cheat sheet/);
  assert.match(card, /upload \/home\/kali\/linpeas\.sh/);
  assert.match(card, /download \/root\/proof\.txt/);
  assert.equal(card.includes("Start Penelope"), false);
  assert.equal(card.includes("/api/penelope"), false);
  assert.equal(card.includes("ShellTerm"), false);
});
