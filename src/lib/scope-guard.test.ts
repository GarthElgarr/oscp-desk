import assert from "node:assert/strict";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { examBlock } from "./exam-block.ts";
import { LEDGER_CORRUPT, LEDGER_PERMISSION } from "./exam-ledger.server.ts";
import { hydraArgsOk } from "./hydra-args.ts";
import { hydraHttp } from "./hydra.server.ts";
import { nmapHttp } from "./nmap-scan.server.ts";
import { commandAllowed, examGuard, targetAllowed } from "./scope-guard.server.ts";
import { testTmp } from "./test-tmp.ts";

function scopedRoot(t: TestContext): string {
  const root = testTmp(t, "oscp-scope-");
  mkdirSync(path.join(root, "data"));
  writeFileSync(
    path.join(root, "data", "exam-ledger.json"),
    JSON.stringify({
      on: true,
      startedAt: 0,
      meterpreterHost: "",
      scope: ["10.10.10.0/24"],
      hosts: [],
      msf: [],
      audit: [],
    }),
  );
  return root;
}

test("a target outside the exam scope is refused before hydra or nmap starts", async (t) => {
  const root = scopedRoot(t);
  assert.equal(targetAllowed("10.10.11.5", root), "That target is outside the exam scope.");
  assert.equal(targetAllowed("10.10.10.5", root), null);
  let nmapStarted = false;
  const nmap = nmapHttp(
    { id: "nmap-1", profile: "quick", target: "10.10.11.5", name: "box" },
    () => {
      nmapStarted = true;
      return true;
    },
    root,
  );
  assert.equal(nmap.status, 403);
  assert.match(await nmap.text(), /outside the exam scope/);
  assert.equal(nmapStarted, false);

  let hydraStarted = false;
  const hydra = hydraHttp(
    { id: "hydra-1", args: ["-l", "admin", "-p", "NOTREAL", "10.10.11.5", "ssh"] },
    () => {
      hydraStarted = true;
      return true;
    },
    root,
  );
  assert.equal(hydra.status, 403);
  assert.equal(hydraStarted, false);

  let allowed = false;
  const inside = nmapHttp(
    { id: "nmap-2", profile: "quick", target: "10.10.10.5", name: "inbox" },
    () => {
      allowed = true;
      return true;
    },
    root,
  );
  assert.equal(inside.status, 200);
  assert.equal(allowed, true);
});

test("an in-scope hydra target is started once", (t) => {
  const root = scopedRoot(t);
  let started = 0;
  const hydra = hydraHttp(
    { id: "hydra-in", args: ["-l", "admin", "-p", "NOTREAL", "10.10.10.5", "ssh"] },
    () => {
      started += 1;
      return true;
    },
    root,
  );
  assert.equal(hydra.status, 200);
  assert.equal(started, 1);
});

test("hydra refuses an output path outside the desk and still allows a wordlist", () => {
  assert.equal(hydraArgsOk(["-o", "/tmp/x", "-l", "admin", "-p", "NOTREAL", "10.10.10.5", "ssh"]), false);
  assert.equal(hydraArgsOk(["-L", "/etc/passwd", "10.10.10.5", "ssh"]), false);
  assert.equal(hydraArgsOk(["-o/tmp/x", "-l", "admin", "-p", "NOTREAL", "10.10.10.5", "ssh"]), false);
  assert.equal(hydraArgsOk(["-p", ""]), true);
  assert.equal(
    hydraArgsOk(["-l", "admin", "-P", "/usr/share/wordlists/rockyou.txt", "10.10.10.5", "ssh"]),
    true,
  );
  assert.equal(
    hydraArgsOk(["-L", "scans/hydra/loot-users-abc.txt", "-P", "found.txt", "10.10.10.5", "ssh"]),
    true,
  );
});

test("a banned command is refused only while the exam lock is on", (t) => {
  const locked = examBlock({ on: true, scope: [] }, ["10.10.10.5"], "sqlmap -u http://10.10.10.5");
  assert.match(locked ?? "", /sqlmap/);
  assert.equal(examBlock({ on: false, scope: [] }, ["10.10.10.5"], "sqlmap -u http://10.10.10.5"), null);
  const root = scopedRoot(t);
  assert.match(commandAllowed("sqlmap -u http://10.10.10.5", root) ?? "", /sqlmap/);
});

test("a missing exam ledger does not block a scan", (t) => {
  const root = testTmp(t, "oscp-scope-");
  assert.equal(targetAllowed("10.10.10.5", root), null);
  assert.equal(commandAllowed("nmap -sV 10.10.10.5", root), null);
  assert.equal(examGuard(["10.10.10.5"], "nmap -sV 10.10.10.5", root), null);
});

test("a corrupt exam ledger is refused with the restore message", (t) => {
  const root = testTmp(t, "oscp-scope-");
  mkdirSync(path.join(root, "data"));
  writeFileSync(path.join(root, "data", "exam-ledger.json"), "{not json");
  assert.equal(targetAllowed("10.10.10.5", root), LEDGER_CORRUPT);
  assert.equal(commandAllowed("nmap -sV 10.10.10.5", root), LEDGER_CORRUPT);
  assert.equal(examGuard(["10.10.10.5"], "nmap -sV 10.10.10.5", root), LEDGER_CORRUPT);
});

test("an unreadable exam ledger is refused with the permission message", async (t) => {
  if (typeof process.getuid === "function" && process.getuid() === 0) {
    t.skip("root can still read a mode 000 ledger");
    return;
  }
  const root = scopedRoot(t);
  const file = path.join(root, "data", "exam-ledger.json");
  chmodSync(file, 0);
  try {
    assert.equal(targetAllowed("10.10.10.5", root), LEDGER_PERMISSION);
    assert.equal(commandAllowed("nmap -sV 10.10.10.5", root), LEDGER_PERMISSION);
    assert.equal(examGuard(["10.10.10.5"], "nmap -sV 10.10.10.5", root), LEDGER_PERMISSION);

    let nmapStarted = false;
    const nmap = nmapHttp(
      { id: "nmap-perm", profile: "quick", target: "10.10.10.5", name: "perm" },
      () => {
        nmapStarted = true;
        return true;
      },
      root,
    );
    assert.equal(nmap.status, 403);
    assert.equal(await nmap.text(), `${LEDGER_PERMISSION}\n`);
    assert.equal(nmapStarted, false);
  } finally {
    chmodSync(file, 0o600);
  }
});
