import assert from "node:assert/strict";
import { type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { BLOODHOUND_UI_URL, bloodhoundStatusShape } from "./bloodhound.ts";
import {
  bloodhoundCliAvailable,
  bloodhoundHttp,
  bloodhoundRequest,
  bloodhoundStatus,
  loopbackHttpUrl,
  probeBloodhoundUi,
  setBloodhoundHooks,
  startBloodhound,
} from "./bloodhound.server.ts";
import { flushLiveJobs, listJobs, setLiveJobHooks } from "./live-jobs.server.ts";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";
import { testTmp } from "./test-tmp.ts";

function quietChild(): ChildProcess {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const child = new EventEmitter() as ChildProcess;
  child.stdout = stdout;
  child.stderr = stderr;
  child.kill = () => true;
  setImmediate(() => {
    stdout.end();
    stderr.end();
    child.emit("close", 0, null);
  });
  return child;
}

test("the loopback guard accepts only loopback BloodHound URLs", () => {
  assert.equal(loopbackHttpUrl("http://127.0.0.1:8080")?.hostname, "127.0.0.1");
  assert.equal(loopbackHttpUrl("http://localhost:8080/ui/login")?.hostname, "localhost");
  assert.ok(loopbackHttpUrl("http://[::1]:8080/"));
  assert.equal(loopbackHttpUrl("http://10.10.10.10:8080"), null);
  assert.equal(loopbackHttpUrl("http://example.com:8080"), null);
  assert.equal(loopbackHttpUrl("http://127.0.0.1.example:8080"), null);
  assert.equal(loopbackHttpUrl("file:///etc/passwd"), null);
  assert.equal(loopbackHttpUrl("http://user:pass@127.0.0.1:8080"), null);
});

test("a non-loopback probe is refused and never treated as running", async () => {
  let probed = "";
  setBloodhoundHooks({
    probe: async (url) => {
      probed = url;
      return true;
    },
  });
  try {
    assert.equal(await probeBloodhoundUi("http://10.10.14.5:8080", 500), false);
    assert.equal(probed, "");
    assert.equal(await probeBloodhoundUi("http://127.0.0.1:8080", 500), true);
    assert.equal(probed, "http://127.0.0.1:8080/");
  } finally {
    setBloodhoundHooks({});
  }
});

test("GET status reports running, the fixed URL, and whether the CLI is on PATH", async () => {
  setBloodhoundHooks({
    probe: async () => true,
    cliAvailable: () => false,
  });
  try {
    const status = await bloodhoundStatus();
    assert.equal(bloodhoundStatusShape(status), true);
    assert.deepEqual(status, { running: true, url: BLOODHOUND_UI_URL, cliAvailable: false });
  } finally {
    setBloodhoundHooks({});
  }
});

test("PATH lookup finds bloodhound-cli only as an executable file", () => {
  assert.equal(bloodhoundCliAvailable(""), false);
  assert.equal(bloodhoundCliAvailable("/no/such/bloodhound-dir"), false);
});

test("POST accepts only start or stop and a scan id", () => {
  assert.deepEqual(bloodhoundRequest({ action: "start", id: "bloodhound-1" }), { action: "start", id: "bloodhound-1" });
  assert.deepEqual(bloodhoundRequest({ action: "stop", id: "bloodhound-2", args: ["rm", "-rf", "/"] }), {
    action: "stop",
    id: "bloodhound-2",
  });
  assert.equal("error" in bloodhoundRequest({ action: "up", id: "bloodhound-1" }), true);
  assert.equal("error" in bloodhoundRequest({ action: "start" }), true);
  assert.equal("error" in bloodhoundRequest({ id: "bloodhound-1" }), true);
  assert.equal("error" in bloodhoundRequest("start"), true);
});

test("a non-Kali preview prints the command instead of spawning", async (t) => {
  const root = testTmp(t, "oscp-bh-preview-");
  setLiveJobHooks({ runsFile: path.join(root, "scans", "runs.json"), spawn: () => quietChild() });
  setBloodhoundHooks({ onKali: () => false });
  t.after(() => {
    flushLiveJobs();
    setLiveJobHooks({ runsFile: null, spawn: null });
    setBloodhoundHooks({});
  });
  const response = bloodhoundHttp({ action: "start", id: "bloodhound-preview", command: "id" });
  assert.equal(response.status, 200);
  const job = listJobs().find((item) => item.id === "bloodhound-preview");
  assert.ok(job);
  assert.equal(job?.running, false);
  assert.equal(job?.command, "bloodhound-cli containers up");
  assert.match(job?.output ?? "", /This machine is not Kali/);
  assert.match(job?.output ?? "", /bloodhound-cli containers up/);
  assert.equal((job?.output ?? "").includes("id"), false);
});

test("on Kali, start and stop spawn the allow-listed argv only", async (t) => {
  const root = testTmp(t, "oscp-bh-kali-");
  const spawned: { bin: string; args: string[] }[] = [];
  setLiveJobHooks({
    runsFile: path.join(root, "scans", "runs.json"),
    spawn: (bin, args) => {
      spawned.push({ bin, args: [...args] });
      return quietChild();
    },
  });
  setBloodhoundHooks({ onKali: () => true });
  t.after(() => {
    flushLiveJobs();
    setLiveJobHooks({ runsFile: null, spawn: null });
    setBloodhoundHooks({});
  });
  assert.equal(startBloodhound("bloodhound-up", "start"), true);
  assert.equal(startBloodhound("bloodhound-down", "stop"), true);
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(spawned, [
    { bin: "bloodhound-cli", args: ["containers", "up"] },
    { bin: "bloodhound-cli", args: ["containers", "down"] },
  ]);
});

test("the BloodHound API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/bloodhound", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status, 401);
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "evil.example:81", origin: undefined, token })?.status, 403);
  assert.equal(
    guardNodeRequest({ ...base, method: "POST", host: "10.10.14.5:81", origin: undefined, contentType: "application/json", token })?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/bloodhound.ts", import.meta.url), "utf8");
  assert.match(route, /readJsonBody/);
  assert.match(route, /bloodhoundStatus/);
  assert.match(route, /bloodhoundHttp/);
});
