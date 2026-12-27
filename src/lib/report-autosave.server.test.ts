import assert from "node:assert/strict";
import { lstat, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { blankReport } from "./report-model.ts";
import { parseBackup, serialiseBackup } from "./report-backup.ts";
import { slotFilename } from "./report-autosave.ts";
import {
  folderInsideRepo,
  loadAutosaveSlot,
  readAutosaveConfig,
  readAutosaveStatus,
  saveAutosaveBackup,
  setAutosaveFolder,
  validateAutosaveFolder,
} from "./report-autosave.server.ts";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";

function sampleJson(summary: string, version: number): string {
  const report = blankReport();
  report.osid = "OS-12345";
  report.summary = summary;
  return serialiseBackup(report, new Map(), version, new Date(`2026-12-27T12:${String(version).padStart(2, "0")}:00.000Z`));
}

test("the autosave config is gitignored", () => {
  const ignore = readFileSync(new URL("../../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^data\/report-autosave-config\.json$/m);
});

test("folder validation rejects traversal, system dirs, and relative paths", () => {
  const relative = validateAutosaveFolder("exam/report-backups");
  const dots = validateAutosaveFolder("/tmp/../etc");
  const nul = validateAutosaveFolder("/tmp/a\0b");
  const root = validateAutosaveFolder("/");
  const etc = validateAutosaveFolder("/etc");
  const usr = validateAutosaveFolder("/usr/local/share");
  const proc = validateAutosaveFolder("/proc/self");
  assert.ok("error" in relative);
  assert.ok("error" in dots);
  assert.ok("error" in nul);
  assert.ok("error" in root);
  assert.ok("error" in etc);
  assert.ok("error" in usr);
  assert.ok("error" in proc);
  if ("error" in relative) assert.match(relative.error, /absolute path/);
  if ("error" in dots) assert.match(dots.error, /\.\./);
  if ("error" in nul) assert.match(nul.error, /NUL/);
  if ("error" in root) assert.match(root.error, /filesystem root/);
  if ("error" in etc) assert.match(etc.error, /system directory/);

  const tmp = validateAutosaveFolder("/tmp/oscp-report-backups");
  assert.ok(!("error" in tmp));
  if (!("error" in tmp)) assert.equal(tmp.path, "/tmp/oscp-report-backups");

  const home = validateAutosaveFolder("~/exam/report-backups");
  assert.ok(!("error" in home));
  if (!("error" in home)) assert.equal(home.path, path.join(homedir(), "exam", "report-backups"));
});

test("a folder inside the repo is flagged without being refused", async () => {
  const inside = path.join(process.cwd(), "report-backups-test");
  assert.equal(folderInsideRepo(inside), true);
  assert.equal(folderInsideRepo("/tmp/oscp-report-backups"), false);
  const valid = validateAutosaveFolder(inside);
  assert.ok(!("error" in valid));
});

test("twelve saves fill slots 01 to 10, then overwrite 01 and 02", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "oscp-autosave-"));
  const folder = path.join(home, "copies");
  const previous = process.env.OSCP_REPORT_AUTOSAVE_CONFIG;
  process.env.OSCP_REPORT_AUTOSAVE_CONFIG = path.join(home, "config.json");
  try {
    const savedFolder = await setAutosaveFolder(folder);
    assert.ok(!("error" in savedFolder));
    assert.equal((await lstat(folder)).isDirectory(), true);
    assert.equal((await lstat(folder)).mode & 0o777, 0o700);

    const bodies: string[] = [];
    for (let i = 1; i <= 12; i += 1) {
      const json = sampleJson(`save ${i}`, i);
      bodies.push(json);
      const saved = await saveAutosaveBackup(json);
      assert.ok(!("error" in saved), "error" in saved ? saved.error : "");
      if ("error" in saved) return;
      const expectSlot = ((i - 1) % 10) + 1;
      assert.equal(saved.slot, expectSlot);
      assert.equal(saved.filename, slotFilename(expectSlot));
      const mode = (await lstat(path.join(folder, saved.filename))).mode & 0o777;
      assert.equal(mode, 0o600);
    }

    const one = await readFile(path.join(folder, "report-autosave-01.json"), "utf8");
    const two = await readFile(path.join(folder, "report-autosave-02.json"), "utf8");
    const three = await readFile(path.join(folder, "report-autosave-03.json"), "utf8");
    const ten = await readFile(path.join(folder, "report-autosave-10.json"), "utf8");
    assert.equal(parseBackup(one)?.report.summary, "save 11");
    assert.equal(parseBackup(two)?.report.summary, "save 12");
    assert.equal(parseBackup(three)?.report.summary, "save 3");
    assert.equal(parseBackup(ten)?.report.summary, "save 10");
    assert.equal(parseBackup(one)?.report.summary === "save 1", false);

    const status = await readAutosaveStatus();
    assert.equal(status.folder, folder);
    assert.equal(status.nextSlot, 3);
    assert.equal(status.slots.length, 10);
    assert.equal(status.slots.find((item) => item.latest)?.slot, 2);

    const loaded = await loadAutosaveSlot(2);
    assert.ok(!("error" in loaded));
    if (!("error" in loaded)) {
      assert.equal(loaded.filename, "report-autosave-02.json");
      assert.equal(parseBackup(loaded.backupJson)?.report.summary, "save 12");
      assert.equal(loaded.backupJson.trim(), bodies[11].trim());
    }

    const missing = await loadAutosaveSlot(99);
    assert.ok("error" in missing);

    const config = JSON.parse(await readFile(process.env.OSCP_REPORT_AUTOSAVE_CONFIG, "utf8")) as {
      folder: string;
      nextSlot: number;
    };
    assert.equal(config.folder, folder);
    assert.equal(config.nextSlot, 3);
    assert.equal((await readAutosaveConfig()).nextSlot, 3);

    const cleared = await setAutosaveFolder("");
    assert.ok(!("error" in cleared));
    if (!("error" in cleared)) {
      assert.equal(cleared.folder, "");
      assert.equal(cleared.slots.length, 0);
    }
    assert.equal(await readFile(path.join(folder, "report-autosave-03.json"), "utf8").then((raw) => parseBackup(raw)?.report.summary), "save 3");
  } finally {
    if (previous === undefined) delete process.env.OSCP_REPORT_AUTOSAVE_CONFIG;
    else process.env.OSCP_REPORT_AUTOSAVE_CONFIG = previous;
    await rm(home, { recursive: true, force: true });
  }
});

test("an invalid backup is refused and a missing folder does not write", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "oscp-autosave-bad-"));
  const previous = process.env.OSCP_REPORT_AUTOSAVE_CONFIG;
  process.env.OSCP_REPORT_AUTOSAVE_CONFIG = path.join(home, "config.json");
  try {
    const noFolder = await saveAutosaveBackup(sampleJson("no folder", 1));
    assert.ok("error" in noFolder);
    const folder = path.join(home, "copies");
    const set = await setAutosaveFolder(folder);
    assert.ok(!("error" in set));
    const bad = await saveAutosaveBackup("{not a backup}");
    assert.ok("error" in bad);
    const relative = await setAutosaveFolder("relative/path");
    assert.ok("error" in relative);
    await writeFile(path.join(folder, "notes.txt"), "keep");
    const empty = await loadAutosaveSlot(1);
    assert.ok("error" in empty);
  } finally {
    if (previous === undefined) delete process.env.OSCP_REPORT_AUTOSAVE_CONFIG;
    else process.env.OSCP_REPORT_AUTOSAVE_CONFIG = previous;
    await rm(home, { recursive: true, force: true });
  }
});

test("the report autosave API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/report-autosave", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status,
    401,
  );
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "evil.example:81", origin: undefined, token })?.status,
    403,
  );
  assert.equal(
    guardNodeRequest({
      ...base,
      method: "POST",
      host: "10.10.14.5:81",
      origin: undefined,
      contentType: "application/json",
      token,
    })?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/report-autosave.ts", import.meta.url), "utf8");
  assert.match(route, /readJsonBody/);
  assert.match(route, /setAutosaveFolder/);
  assert.match(route, /saveAutosaveBackup/);
  assert.match(route, /loadAutosaveSlot/);
});
