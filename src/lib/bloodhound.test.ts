import assert from "node:assert/strict";
import test from "node:test";
import {
  BLOODHOUND_INSTALL_NOTE,
  BLOODHOUND_PROBE_URL,
  BLOODHOUND_UI_URL,
  bloodhoundPlan,
  bloodhoundStatusShape,
  parseBloodhoundAction,
} from "./bloodhound.ts";

test("only start and stop are BloodHound actions", () => {
  assert.equal(parseBloodhoundAction("start"), "start");
  assert.equal(parseBloodhoundAction("stop"), "stop");
  assert.equal(parseBloodhoundAction("up"), null);
  assert.equal(parseBloodhoundAction("START"), null);
  assert.equal(parseBloodhoundAction("containers up"), null);
  assert.equal(parseBloodhoundAction({ action: "start" }), null);
  assert.equal(parseBloodhoundAction(""), null);
});

test("start and stop use the fixed bloodhound-cli argv", () => {
  assert.deepEqual(bloodhoundPlan("start"), {
    action: "start",
    bin: "bloodhound-cli",
    args: ["containers", "up"],
    command: "bloodhound-cli containers up",
    title: "Start BloodHound",
  });
  assert.deepEqual(bloodhoundPlan("stop"), {
    action: "stop",
    bin: "bloodhound-cli",
    args: ["containers", "down"],
    command: "bloodhound-cli containers down",
    title: "Stop BloodHound",
  });
});

test("the UI URL and probe stay on loopback 8080", () => {
  assert.equal(BLOODHOUND_UI_URL, "http://127.0.0.1:8080/ui/login");
  assert.equal(BLOODHOUND_PROBE_URL, "http://127.0.0.1:8080");
  assert.match(BLOODHOUND_INSTALL_NOTE, /sudo apt install bloodhound-cli/);
  assert.match(BLOODHOUND_INSTALL_NOTE, /bloodhound-cli install/);
});

test("status shape requires running, the fixed URL, and cliAvailable", () => {
  assert.equal(bloodhoundStatusShape({ running: false, url: BLOODHOUND_UI_URL, cliAvailable: false }), true);
  assert.equal(bloodhoundStatusShape({ running: true, url: BLOODHOUND_UI_URL, cliAvailable: true }), true);
  assert.equal(bloodhoundStatusShape({ running: true, url: "http://10.10.10.10:8080/ui/login", cliAvailable: true }), false);
  assert.equal(bloodhoundStatusShape({ running: "yes", url: BLOODHOUND_UI_URL, cliAvailable: true }), false);
  assert.equal(bloodhoundStatusShape({ running: true, url: BLOODHOUND_UI_URL }), false);
});
