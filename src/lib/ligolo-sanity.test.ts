import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyLigoloChecks,
  ligoloAgentName,
  ligoloCheckedCount,
  ligoloSanityPlan,
  parseLigoloChecks,
  resetLigoloChecks,
  toggleLigoloCheck,
  type LigoloSanityInput,
} from "./ligolo-sanity.ts";

function input(over: Partial<LigoloSanityInput> = {}): LigoloSanityInput {
  return {
    kali: "10.10.10.10",
    subnet: "172.16.0.0/24",
    proxyPort: "11601",
    callbackPort: "443",
    penelopePort: "443",
    os: "linux",
    ...over,
  };
}

test("the sanity plan has five checks with the Ligolo troubleshooting commands", () => {
  const plan = ligoloSanityPlan(input());
  assert.equal(plan.steps.length, 5);
  assert.deepEqual(
    plan.steps.map((step) => step.id),
    ["tun", "session", "start", "route", "listener"],
  );

  const tun = plan.steps[0]?.cmd ?? "";
  assert.match(tun, /ip link show ligolo/);
  assert.match(tun, /sudo ip tuntap add user \$USER mode tun ligolo/);
  assert.match(tun, /sudo ip link set ligolo up/);

  const session = plan.steps[1]?.cmd ?? "";
  assert.match(session, /ss -tlnp \| grep ':11601'/);
  assert.match(session, /^session$/m);
  assert.match(plan.steps[1]?.why ?? "", /ligolo_agent/);
  assert.match(plan.steps[1]?.why ?? "", /10\.10\.10\.10:11601/);

  assert.equal(plan.steps[2]?.cmd, "start");

  const route = plan.steps[3]?.cmd ?? "";
  assert.match(route, /ip route show dev ligolo/);
  assert.match(route, /sudo ip route add 172\.16\.0\.0\/24 dev ligolo/);
  assert.match(plan.steps[3]?.why ?? "", /autoroute/);

  const listener = plan.steps[4]?.cmd ?? "";
  assert.match(listener, /listener_add --addr 0\.0\.0\.0:443 --to 127\.0\.0\.1:443 --tcp/);
  assert.match(listener, /listener_list/);
  assert.match(listener, /ifconfig/);
});

test("Windows uses ligolo_agent.exe and invalid fields fall back to placeholders", () => {
  assert.equal(ligoloAgentName("linux"), "ligolo_agent");
  assert.equal(ligoloAgentName("windows"), "ligolo_agent.exe");

  const windows = ligoloSanityPlan(input({ os: "windows" }));
  assert.match(windows.steps[1]?.why ?? "", /ligolo_agent\.exe/);
  assert.equal((windows.steps[1]?.why ?? "").includes("ligolo_agent "), false);

  const bad = ligoloSanityPlan(
    input({
      kali: "127.0.0.1",
      subnet: "10.10.10.10",
      proxyPort: "99999",
      callbackPort: "nope",
      penelopePort: "0",
    }),
  );
  assert.match(bad.steps[1]?.why ?? "", /<KALI>:11601/);
  assert.match(bad.steps[3]?.cmd ?? "", /sudo ip route add <SUBNET> dev ligolo/);
  assert.match(bad.steps[4]?.cmd ?? "", /listener_add --addr 0\.0\.0\.0:443 --to 127\.0\.0\.1:443 --tcp/);
  assert.ok(bad.notes.length >= 4);
});

test("check state parses, toggles, counts, and resets", () => {
  assert.deepEqual(parseLigoloChecks(null), emptyLigoloChecks());
  assert.deepEqual(parseLigoloChecks("{"), emptyLigoloChecks());
  assert.deepEqual(parseLigoloChecks("[]"), emptyLigoloChecks());
  assert.deepEqual(parseLigoloChecks(JSON.stringify({ tun: true, session: "yes", extra: true })), {
    tun: true,
    session: false,
    start: false,
    route: false,
    listener: false,
  });

  const once = toggleLigoloCheck(emptyLigoloChecks(), "route");
  assert.equal(once.route, true);
  assert.equal(ligoloCheckedCount(once), 1);
  const twice = toggleLigoloCheck(once, "route");
  assert.equal(twice.route, false);
  assert.equal(ligoloCheckedCount(twice), 0);
  assert.deepEqual(resetLigoloChecks(), emptyLigoloChecks());
});
