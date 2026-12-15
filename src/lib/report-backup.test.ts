import assert from "node:assert/strict";
import test from "node:test";
import { blankReport, reportFileBase } from "./report-model.ts";
import {
  BACKUP_BROWSER_HINT,
  BACKUP_FOLDER_HINT,
  BACKUP_INTERVAL_MS,
  BACKUP_PERMISSION_ERROR,
  FALLBACK_BACKUP_CAP,
  backupContentKey,
  backupFilesToClear,
  backupFilename,
  backupStatusText,
  backupStoreMode,
  backupUnchanged,
  formatBackupWhen,
  isDeskBackupName,
  latestBackupName,
  nextBackupVersion,
  parseBackup,
  parseBackupFilename,
  planBackupWrite,
  removedBackupsMessage,
  serialiseBackup,
  uniqueBackupFilename,
  versionsToDrop,
} from "./report-backup.ts";

const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";
const WHEN = new Date("2026-12-15T07:08:00.123Z");

function sample() {
  const report = blankReport();
  report.osid = "OS-12345";
  report.name = "A. Student";
  report.summary = "One host fell.";
  report.hosts[0].ip = "192.0.2.10";
  report.hosts[0].hostname = "DC01";
  report.hosts[0].shots = [{ id: "shot-1", caption: "local.txt as www-data" }];
  const shots = new Map([["shot-1", { dataUrl: JPEG, w: 640, h: 480 }]]);
  return { report, shots };
}

test("auto-save waits five minutes and the browser path does not download", () => {
  assert.equal(BACKUP_INTERVAL_MS, 5 * 60 * 1000);
  assert.equal(backupStoreMode(true), "folder");
  assert.equal(backupStoreMode(false), "browser");
  assert.match(BACKUP_FOLDER_HINT, /name only/);
  assert.match(BACKUP_FOLDER_HINT, /folder you picked/);
  assert.match(BACKUP_BROWSER_HINT, /last 20/);
  assert.match(BACKUP_BROWSER_HINT, /Nothing is downloaded on a timer/);
  assert.match(BACKUP_PERMISSION_ERROR, /Grant access/);
  assert.equal(FALLBACK_BACKUP_CAP, 20);
});

test("version numbers continue from the highest desk backup and ignore other files", () => {
  const names = [
    "notes.txt",
    "OSCP-OS-12345-Exam-Report.pdf",
    "OSCP-OS-12345-Exam-Report-DC01-20261215-070800123.jpg",
    "OSCP-OS-12345-Exam-Report-backup-v2-20261214-213405007.json",
    "OSCP-OS-99999-Exam-Report-backup-v12-20261215-070800123.json",
    "OSCP-OS-12345-Exam-Report-backup-v3-20261214-213405008.json",
    "OSCP-OS-12345-Exam-Report-backup-v0-20261214-213405007.json",
    "OSCP-OS-12345-Exam-Report-backup-v01-20261214-213405007.json",
    "../OSCP-OS-12345-Exam-Report-backup-v99-20261214-213405007.json",
    "OSCP-OS-12345-Exam-Report-backup-v12-20261215-070800123.json.bak",
    "OSCP-OS-12345-Exam-Report-backup-v4-20261215-070800123.JSON",
  ];
  assert.equal(nextBackupVersion(names), 13);
  assert.equal(nextBackupVersion([]), 1);
  assert.equal(
    latestBackupName(names),
    "OSCP-OS-99999-Exam-Report-backup-v12-20261215-070800123.json",
  );
  assert.deepEqual(parseBackupFilename(names[4]), {
    version: 12,
    stamp: "20261215-070800123",
  });
  assert.equal(parseBackupFilename("notes.txt"), null);
});

test("clear matches only this desk's backup names", () => {
  const names = [
    "notes.txt",
    "OSCP-OS-12345-Exam-Report.pdf",
    "OSCP-OS-12345-Exam-Report-DC01-20261215-070800123.jpg",
    "OSCP-OS-12345-Exam-Report-backup-v2-20261214-213405007.json",
    "OSCP-OS-99999-Exam-Report-backup-v12-20261215-070800123.json",
    "OSCP-OS-12345-Exam-Report-backup-v0-20261214-213405007.json",
    "OSCP-OS-12345-Exam-Report-backup-v12-20261215-070800123.json.bak",
    "subdir/OSCP-OS-12345-Exam-Report-backup-v8-20261215-070800123.json",
    " OSCP-OS-12345-Exam-Report-backup-v8-20261215-070800123.json",
    "OSCP-OS-12345-Exam-Report-backup-v8-20261215-070800123.json ",
    "OSCP-OS-XXXXX-Exam-Report-backup-v1-20260101-000000000.json",
  ];
  assert.deepEqual(backupFilesToClear(names), [
    "OSCP-OS-12345-Exam-Report-backup-v2-20261214-213405007.json",
    "OSCP-OS-99999-Exam-Report-backup-v12-20261215-070800123.json",
    "OSCP-OS-XXXXX-Exam-Report-backup-v1-20260101-000000000.json",
  ]);
  for (const name of names) {
    if (
      name.endsWith(".json") &&
      !name.includes("/") &&
      !name.startsWith(" ") &&
      !name.endsWith(" ")
    ) {
      continue;
    }
    assert.equal(isDeskBackupName(name), false);
  }
  assert.equal(removedBackupsMessage(0, 0), "Removed 0 backups.");
  assert.equal(removedBackupsMessage(1, 0), "Removed 1 backup.");
  assert.equal(removedBackupsMessage(4, 0), "Removed 4 backups.");
  assert.equal(removedBackupsMessage(4, 1), "Removed 4 backups. 1 could not be deleted.");
});

test("a backup file name is versioned and is not reused", () => {
  const base = reportFileBase(sample().report);
  const name = backupFilename(base, 12, "20261215-070800123");
  assert.equal(name, "OSCP-OS-12345-Exam-Report-backup-v12-20261215-070800123.json");
  assert.equal(isDeskBackupName(name), true);
  const next = uniqueBackupFilename([name], base, 12, WHEN);
  assert.equal(next, "OSCP-OS-12345-Exam-Report-backup-v12-20261215-070800124.json");
  assert.notEqual(next, name);
  assert.throws(() => backupFilename("../etc/passwd", 1, "20261215-070800123"), /Could not name/);
  assert.throws(() => backupFilename(base, 0, "20261215-070800123"), /Could not name/);
  assert.throws(() => backupFilename(base, 1, "not-a-stamp"), /Could not name/);
});

test("unchanged report and screenshots are skipped, and a change or a cleared folder writes the next version", () => {
  const { report, shots } = sample();
  const first = planBackupWrite({
    names: ["readme.txt", "OSCP-OS-11111-Exam-Report-backup-v7-20261201-000000000.json"],
    previousKey: null,
    previousVersion: null,
    report,
    shots,
    now: WHEN,
  });
  assert.equal(first.action, "write");
  if (first.action !== "write") return;
  assert.equal(first.version, 8);
  assert.equal(first.name, "OSCP-OS-12345-Exam-Report-backup-v8-20261215-070800123.json");
  assert.equal(backupUnchanged(first.contentKey, report, shots), true);

  const same = planBackupWrite({
    names: [
      "readme.txt",
      "OSCP-OS-11111-Exam-Report-backup-v7-20261201-000000000.json",
      first.name,
    ],
    previousKey: first.contentKey,
    previousVersion: first.version,
    report,
    shots,
    now: new Date("2026-12-15T07:13:00.000Z"),
  });
  assert.deepEqual(same, { action: "skip", version: 8 });

  const cleared = planBackupWrite({
    names: ["readme.txt"],
    previousKey: first.contentKey,
    previousVersion: first.version,
    report,
    shots,
    now: new Date("2026-12-15T07:18:00.000Z"),
  });
  assert.equal(cleared.action, "write");
  if (cleared.action !== "write") return;
  assert.equal(cleared.version, 1);

  report.summary = "Two hosts fell.";
  const edited = planBackupWrite({
    names: [first.name],
    previousKey: first.contentKey,
    previousVersion: 8,
    report,
    shots,
    now: new Date("2026-12-15T07:13:00.500Z"),
  });
  assert.equal(edited.action, "write");
  if (edited.action !== "write") return;
  assert.equal(edited.version, 9);
  assert.equal(backupUnchanged(first.contentKey, report, shots), false);

  report.summary = "One host fell.";
  const caption = planBackupWrite({
    names: [first.name],
    previousKey: first.contentKey,
    previousVersion: 8,
    report: {
      ...report,
      hosts: report.hosts.map((host, index) =>
        index === 0 ? { ...host, shots: [{ id: "shot-1", caption: "proof.txt" }] } : host,
      ),
    },
    shots,
    now: WHEN,
  });
  assert.equal(caption.action, "write");

  const extra = new Map(shots);
  extra.set("not-on-the-report", { dataUrl: JPEG, w: 1, h: 1 });
  assert.equal(backupContentKey(report, extra), backupContentKey(report, shots));

  const pixels = new Map(shots);
  pixels.set("shot-1", { dataUrl: `${JPEG}QQ`, w: 640, h: 480 });
  assert.equal(backupUnchanged(first.contentKey, report, pixels), false);
});

test("a backup round-trips the report and its screenshots", () => {
  const { report, shots } = sample();
  const raw = serialiseBackup(report, shots, 4, WHEN);
  const parsed = parseBackup(raw);
  assert.ok(parsed);
  assert.equal(parsed.kind, "oscp-desk-report-backup");
  assert.equal(parsed.version, 4);
  assert.equal(parsed.savedAt, "2026-12-15T07:08:00.123Z");
  assert.equal(parsed.report.name, "A. Student");
  assert.equal(parsed.report.osid, "OS-12345");
  assert.equal(parsed.report.summary, "One host fell.");
  assert.equal(parsed.report.hosts[0].ip, "192.0.2.10");
  assert.equal(parsed.report.hosts[0].shots[0].caption, "local.txt as www-data");
  assert.deepEqual(parsed.shots["shot-1"], { dataUrl: JPEG, w: 640, h: 480 });
  assert.equal(backupContentKey(parsed.report, parsed.shots), backupContentKey(report, shots));

  const later = serialiseBackup(report, shots, 9, new Date("2026-12-15T08:00:00.000Z"));
  const parsedLater = parseBackup(later);
  assert.ok(parsedLater);
  assert.equal(
    backupContentKey(parsedLater.report, parsedLater.shots),
    backupContentKey(report, shots),
  );
  assert.notEqual(parsedLater.version, parsed.version);

  const png = new Map([["shot-1", { dataUrl: "data:image/png;base64,aaaa", w: 10, h: 10 }]]);
  const withoutImage = parseBackup(serialiseBackup(report, png, 1, WHEN));
  assert.ok(withoutImage);
  assert.deepEqual(withoutImage.shots, {});

  const broken = JSON.parse(raw) as { shots: Record<string, unknown> };
  broken.shots.bad = { dataUrl: "data:image/png;base64,aaaa", w: 4, h: 4 };
  broken.shots.also = { dataUrl: JPEG, w: 1.5, h: 2 };
  const kept = parseBackup(JSON.stringify(broken));
  assert.ok(kept);
  assert.deepEqual(Object.keys(kept.shots), ["shot-1"]);

  assert.equal(parseBackup(""), null);
  assert.equal(parseBackup("{}"), null);
  assert.equal(parseBackup("[]"), null);
  assert.equal(parseBackup(JSON.stringify(report)), null);
  assert.equal(parseBackup(raw.slice(0, 20)), null);
});

test("a backup round-trips steps, and an older backup without steps still loads", () => {
  const { report, shots } = sample();
  report.hosts[0].enumeration = "Ports that mattered.";
  report.hosts[0].enumerationSteps = [
    { id: "step-1", text: "Ran the scan.", shots: [{ id: "shot-step", caption: "nmap output" }] },
    { id: "step-2", text: "Checked the banner.", shots: [] },
  ];
  const withSteps = new Map(shots);
  withSteps.set("shot-step", { dataUrl: JPEG, w: 800, h: 600 });
  const key = backupContentKey(report, withSteps);
  const raw = serialiseBackup(report, withSteps, 5, WHEN);
  const parsed = parseBackup(raw);
  assert.ok(parsed);
  assert.equal(parsed.report.hosts[0].enumeration, "Ports that mattered.");
  assert.equal(parsed.report.hosts[0].enumerationSteps[0].text, "Ran the scan.");
  assert.equal(parsed.report.hosts[0].enumerationSteps[0].shots[0].caption, "nmap output");
  assert.equal(parsed.report.hosts[0].enumerationSteps[1].text, "Checked the banner.");
  assert.equal(parsed.report.hosts[0].shots[0].caption, "local.txt as www-data");
  assert.deepEqual(parsed.shots["shot-step"], { dataUrl: JPEG, w: 800, h: 600 });
  assert.deepEqual(parsed.shots["shot-1"], { dataUrl: JPEG, w: 640, h: 480 });
  assert.equal(backupContentKey(parsed.report, parsed.shots), key);

  report.hosts[0].enumerationSteps[0].text = "Ran a different scan.";
  assert.equal(backupUnchanged(key, report, withSteps), false);

  const old = JSON.parse(raw) as {
    report: { hosts: Array<Record<string, unknown>> };
    shots: Record<string, unknown>;
  };
  for (const host of old.report.hosts) {
    delete host.enumerationSteps;
    delete host.footholdSteps;
    delete host.privescSteps;
  }
  delete old.shots["shot-step"];
  const restored = parseBackup(JSON.stringify(old));
  assert.ok(restored);
  assert.equal(restored.report.hosts[0].enumeration, "Ports that mattered.");
  assert.equal(restored.report.hosts[0].shots[0].caption, "local.txt as www-data");
  assert.deepEqual(restored.report.hosts[0].enumerationSteps, []);
  assert.deepEqual(restored.report.hosts[0].footholdSteps, []);
  assert.deepEqual(restored.report.hosts[0].privescSteps, []);
  assert.ok(restored.shots["shot-1"]);
  assert.equal(restored.shots["shot-step"], undefined);
});

test("the status line names the last version, when it was written, and the next auto-save", () => {
  assert.equal(formatBackupWhen("2026-12-15T07:08:00.123Z"), "15 Dec 2026, 07:08 UTC");
  assert.equal(
    backupStatusText(
      { version: 12, savedAt: "2026-12-15T07:08:00.123Z" },
      Date.parse("2026-12-15T07:13:00.000Z"),
    ),
    "Last backup v12, 15 Dec 2026, 07:08 UTC. Next auto-save 15 Dec 2026, 07:13 UTC.",
  );
  assert.equal(
    backupStatusText(null, Date.parse("2026-12-15T07:13:00.000Z")),
    "No backup yet. Next auto-save 15 Dec 2026, 07:13 UTC.",
  );
});

test("a backup round-trips code and links, and an older step without blocks still loads", () => {
  const { report, shots } = sample();
  report.hosts[0].privescSteps = [
    {
      id: "p",
      text: "sudo -l",
      shots: [{ id: "shot-priv", caption: "root" }],
      blocks: [
        { id: "t", kind: "text", text: "sudo -l" },
        { id: "c", kind: "code", label: "vim", language: "bash", code: "!/bin/sh" },
        { id: "s", kind: "shot", shotId: "shot-priv", caption: "root" },
        {
          id: "l",
          kind: "link",
          title: "GTFOBins",
          url: "https://gtfobins.github.io/gtfobins/vim/",
        },
      ],
    },
  ];
  const withShots = new Map(shots);
  withShots.set("shot-priv", { dataUrl: JPEG, w: 320, h: 200 });
  const raw = serialiseBackup(report, withShots, 2, WHEN);
  const parsed = parseBackup(raw);
  assert.ok(parsed);
  const code = parsed.report.hosts[0].privescSteps[0].blocks?.[1];
  assert.equal(code?.kind, "code");
  if (code?.kind === "code") assert.equal(code.code, "!/bin/sh");
  assert.equal(parsed.report.hosts[0].privescSteps[0].blocks?.[3].kind, "link");
  assert.deepEqual(parsed.shots["shot-priv"], { dataUrl: JPEG, w: 320, h: 200 });

  const old = JSON.parse(raw) as {
    report: { hosts: Array<Record<string, Array<Record<string, unknown>>>> };
  };
  for (const host of old.report.hosts) {
    for (const key of ["enumerationSteps", "footholdSteps", "privescSteps"]) {
      for (const step of host[key] ?? []) delete step.blocks;
    }
  }
  const restored = parseBackup(JSON.stringify(old));
  assert.ok(restored);
  const step = restored.report.hosts[0].privescSteps[0];
  assert.equal(step.text, "sudo -l");
  assert.equal(step.shots[0].caption, "root");
  assert.deepEqual(
    step.blocks?.map((block) => block.kind),
    ["text", "shot"],
  );
});

test("a backup keeps the theme, the logo, shot order, and complete, and an older file still loads", () => {
  const { report, shots } = sample();
  report.theme = "matrix-phosphor";
  report.logoId = "logo-1";
  report.hosts[0].complete = true;
  report.hosts[0].shots = [
    { id: "shot-b", caption: "second" },
    { id: "shot-1", caption: "local.txt as www-data" },
  ];
  const withLogo = new Map(shots);
  withLogo.set("logo-1", { dataUrl: JPEG, w: 64, h: 32 });
  withLogo.set("shot-b", { dataUrl: JPEG, w: 20, h: 20 });
  const raw = serialiseBackup(report, withLogo, 3, WHEN);
  const parsed = parseBackup(raw);
  assert.ok(parsed);
  assert.equal(parsed.report.theme, "matrix-phosphor");
  assert.equal(parsed.report.logoId, "logo-1");
  assert.equal(parsed.report.hosts[0].complete, true);
  assert.deepEqual(
    parsed.report.hosts[0].shots.map((shot) => shot.id),
    ["shot-b", "shot-1"],
  );
  assert.deepEqual(parsed.shots["logo-1"], { dataUrl: JPEG, w: 64, h: 32 });
  assert.equal(backupContentKey(parsed.report, parsed.shots), backupContentKey(report, withLogo));

  const old = JSON.parse(raw) as {
    report: { theme?: string; logoId?: string; hosts: Array<Record<string, unknown>> };
  };
  delete old.report.theme;
  delete old.report.logoId;
  for (const host of old.report.hosts) delete host.complete;
  const restored = parseBackup(JSON.stringify(old));
  assert.ok(restored);
  assert.equal(restored.report.theme, "kerberos");
  assert.equal(restored.report.logoId, "");
  assert.equal(restored.report.hosts[0].complete, false);
  assert.equal(restored.report.hosts[0].shots[0].caption, "second");
  assert.equal(restored.report.hosts[0].ip, "192.0.2.10");
});

test("browser backups keep the newest copies only", () => {
  assert.deepEqual(versionsToDrop([1, 2, 3, 4, 5], 3), [1, 2]);
  assert.deepEqual(versionsToDrop([5, 1, 5, 2], FALLBACK_BACKUP_CAP), []);
  const many = Array.from({ length: 21 }, (_, index) => index + 1);
  assert.deepEqual(versionsToDrop(many, FALLBACK_BACKUP_CAP), [1]);
  assert.deepEqual(versionsToDrop([4, 4], 1), []);
});
