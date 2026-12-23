import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { emptyLedger } from "./exam-ledger.ts";
import {
  LEDGER_CORRUPT,
  LEDGER_PERMISSION,
  ledgerFile,
  ledgerLoadError,
  legacyLedgerFile,
  migrateLedger,
  readLedger,
  updateLedger,
} from "./exam-ledger.server.ts";
import { testTmp } from "./test-tmp.ts";

const MOVED = '{"on":false,"scope":["10.10.10.5"]}\n';
const KEPT = '{"on":true,"scope":["10.10.10.0/24"]}\n';
const VALID = JSON.stringify({
  on: true,
  startedAt: 0,
  meterpreterHost: "",
  scope: ["10.10.10.0/24"],
  hosts: [],
  msf: [],
  audit: [],
});

function tempRoot(t: TestContext): string {
  return testTmp(t, "oscp-ledger-");
}

function asRoot(): boolean {
  return typeof process.getuid === "function" && process.getuid() === 0;
}

function writeLedger(root: string, body: string) {
  mkdirSync(path.join(root, "data"), { recursive: true });
  writeFileSync(ledgerFile(root), body);
}

async function withDeniedRead(target: string, restore: number, run: () => void | Promise<void>) {
  chmodSync(target, 0);
  try {
    await run();
  } finally {
    chmodSync(target, restore);
  }
}

test("a legacy exam ledger moves into data and stays there", (t) => {
  const dir = tempRoot(t);
  mkdirSync(path.join(dir, "scans"));
  writeFileSync(legacyLedgerFile(dir), MOVED);

  migrateLedger(dir);
  assert.equal(readFileSync(ledgerFile(dir), "utf8"), MOVED);
  assert.equal(existsSync(legacyLedgerFile(dir)), false);

  const stamp = statSync(ledgerFile(dir)).mtimeMs;
  migrateLedger(dir);
  assert.equal(readFileSync(ledgerFile(dir), "utf8"), MOVED);
  assert.equal(existsSync(legacyLedgerFile(dir)), false);
  assert.equal(statSync(ledgerFile(dir)).mtimeMs, stamp);

  const both = tempRoot(t);
  mkdirSync(path.join(both, "scans"));
  mkdirSync(path.join(both, "data"));
  writeFileSync(legacyLedgerFile(both), MOVED);
  writeFileSync(ledgerFile(both), KEPT);
  migrateLedger(both);
  assert.equal(readFileSync(ledgerFile(both), "utf8"), KEPT);
  assert.equal(readFileSync(legacyLedgerFile(both), "utf8"), MOVED);
  migrateLedger(both);
  assert.equal(readFileSync(ledgerFile(both), "utf8"), KEPT);
  assert.equal(readFileSync(legacyLedgerFile(both), "utf8"), MOVED);
});

test("the exam ledger turns off and back on", async (t) => {
  const root = tempRoot(t);
  const off = await updateLedger({ action: "patch", on: false }, Date.now(), root);
  assert.equal(off.error, undefined);
  assert.equal(off.ledger.on, false);
  assert.equal(readLedger(root).ledger.on, false);
  const on = await updateLedger({ action: "patch", on: true }, Date.now(), root);
  assert.equal(on.error, undefined);
  assert.equal(on.ledger.on, true);
  assert.equal(readLedger(root).ledger.on, true);
});

test("a missing exam ledger is an empty ledger", async (t) => {
  const root = tempRoot(t);
  const found = readLedger(root);
  assert.equal(found.error, undefined);
  assert.deepEqual(found.ledger, emptyLedger());
  const saved = await updateLedger({ action: "host", ip: "10.10.10.5", note: "dc" }, Date.now(), root);
  assert.equal(saved.error, undefined);
  assert.equal(saved.ledger.hosts[0]?.ip, "10.10.10.5");
});

test("invalid JSON or schema is reported as a corrupt ledger", async (t) => {
  const root = tempRoot(t);
  writeLedger(root, "{not json");
  const broken = readLedger(root);
  assert.equal(broken.error, LEDGER_CORRUPT);
  const refused = await updateLedger({ action: "host", ip: "10.10.10.5", note: "dc" }, Date.now(), root);
  assert.equal(refused.error, LEDGER_CORRUPT);

  writeLedger(root, '{"on":true}');
  const schema = readLedger(root);
  assert.equal(schema.error, LEDGER_CORRUPT);
  const still = await updateLedger({ action: "host", ip: "10.10.10.5", note: "dc" }, Date.now(), root);
  assert.equal(still.error, LEDGER_CORRUPT);
});

test("permission errors are distinct from a corrupt ledger", async (t) => {
  assert.equal(ledgerLoadError({ code: "ENOENT" }), undefined);
  assert.equal(ledgerLoadError({ code: "EACCES" }), LEDGER_PERMISSION);
  assert.equal(ledgerLoadError({ code: "EPERM" }), LEDGER_PERMISSION);
  assert.equal(ledgerLoadError(new SyntaxError("Unexpected token")), LEDGER_CORRUPT);

  if (asRoot()) {
    t.skip("root can still read a mode 000 ledger");
    return;
  }

  const root = tempRoot(t);
  writeLedger(root, VALID);
  await withDeniedRead(ledgerFile(root), 0o600, async () => {
    const found = readLedger(root);
    assert.equal(found.error, LEDGER_PERMISSION);
    assert.notEqual(found.error, LEDGER_CORRUPT);
    const refused = await updateLedger({ action: "host", ip: "10.10.10.5", note: "dc" }, Date.now(), root);
    assert.equal(refused.error, LEDGER_PERMISSION);
    const replaced = await updateLedger({ action: "replace", ledger: emptyLedger() }, Date.now(), root);
    assert.equal(replaced.error, LEDGER_PERMISSION);
  });
});

function badBackups(root: string): string[] {
  const dir = path.join(root, "data");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.startsWith("exam-ledger.json.bad-"));
}

test("resetting a corrupt exam ledger moves it aside and writes a fresh ledger", async (t) => {
  const root = tempRoot(t);
  writeLedger(root, "{not json");
  const now = Date.parse("2026-12-23T22:00:00.000Z");
  const reset = await updateLedger({ action: "reset" }, now, root);
  assert.equal(reset.error, undefined);
  assert.deepEqual(reset.ledger, emptyLedger());
  assert.ok(reset.backup);
  assert.match(reset.backup ?? "", /^exam-ledger\.json\.bad-/);
  const backups = badBackups(root);
  assert.equal(backups.length, 1);
  assert.equal(backups[0], reset.backup);
  assert.equal(readFileSync(path.join(root, "data", reset.backup ?? ""), "utf8"), "{not json");
  const found = readLedger(root);
  assert.equal(found.error, undefined);
  assert.deepEqual(found.ledger, emptyLedger());
  assert.equal(statSync(ledgerFile(root)).mode & 0o777, 0o600);
  const saved = await updateLedger({ action: "host", ip: "10.10.10.5", note: "dc" }, now + 1, root);
  assert.equal(saved.error, undefined);
  assert.equal(saved.ledger.hosts[0]?.ip, "10.10.10.5");
  assert.equal(readLedger(root).ledger.hosts[0]?.note, "dc");
});

test("resetting a valid exam ledger keeps a backup and starts empty", async (t) => {
  const root = tempRoot(t);
  writeLedger(root, VALID);
  const now = Date.parse("2026-12-23T22:05:00.000Z");
  const before = readLedger(root);
  assert.equal(before.error, undefined);
  assert.deepEqual(before.ledger.scope, ["10.10.10.0/24"]);
  const reset = await updateLedger({ action: "reset" }, now, root);
  assert.equal(reset.error, undefined);
  assert.deepEqual(reset.ledger, emptyLedger());
  assert.ok(reset.backup);
  assert.equal(readFileSync(path.join(root, "data", reset.backup ?? ""), "utf8"), VALID);
  const found = readLedger(root);
  assert.equal(found.error, undefined);
  assert.deepEqual(found.ledger, emptyLedger());
  const saved = await updateLedger({ action: "patch", on: false }, now + 1, root);
  assert.equal(saved.error, undefined);
  assert.equal(saved.ledger.on, false);
  assert.equal(readLedger(root).ledger.on, false);
});

test("resetting when the exam ledger file does not exist writes a fresh ledger", async (t) => {
  const root = tempRoot(t);
  const now = Date.parse("2026-12-23T22:10:00.000Z");
  assert.equal(existsSync(ledgerFile(root)), false);
  const reset = await updateLedger({ action: "reset" }, now, root);
  assert.equal(reset.error, undefined);
  assert.equal(reset.backup, undefined);
  assert.deepEqual(reset.ledger, emptyLedger());
  assert.equal(badBackups(root).length, 0);
  assert.equal(existsSync(ledgerFile(root)), true);
  const found = readLedger(root);
  assert.equal(found.error, undefined);
  assert.deepEqual(found.ledger, emptyLedger());
  assert.equal(statSync(ledgerFile(root)).mode & 0o777, 0o600);
  const saved = await updateLedger({ action: "host", ip: "10.10.10.8", note: "web" }, now + 1, root);
  assert.equal(saved.error, undefined);
  assert.equal(readLedger(root).ledger.hosts[0]?.ip, "10.10.10.8");
});

test("an unreadable data directory is a permission error, not corrupt JSON", async (t) => {
  if (asRoot()) {
    t.skip("root can still read a mode 000 directory");
    return;
  }
  const root = tempRoot(t);
  writeLedger(root, VALID);
  await withDeniedRead(path.join(root, "data"), 0o700, () => {
    const found = readLedger(root);
    assert.equal(found.error, LEDGER_PERMISSION);
  });
});
