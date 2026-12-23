import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { blankReport, migrateReport, sendHostToReport, type ExamReport } from "./report-model.ts";

function send(
  report: ExamReport,
  ip: string,
  over: Partial<{ hostname: string; localFlagText: string; proofFlagText: string }> = {},
  id = "from-ledger",
) {
  return sendHostToReport(
    report,
    {
      ip,
      hostname: over.hostname ?? "",
      localFlagText: over.localFlagText ?? "",
      proofFlagText: over.proofFlagText ?? "",
    },
    id,
  );
}

test("a ledger host with no matching IP is added, and a second send updates it", () => {
  const blank = blankReport();
  const added = send(
    blank,
    "10.10.10.21",
    { hostname: "MS01", localFlagText: "flag-local", proofFlagText: "flag-proof" },
    "from-ledger-1",
  );
  assert.equal(added.outcome, "added");
  assert.equal(added.hostId, "from-ledger-1");
  assert.equal(added.report.hosts.length, blank.hosts.length + 1);
  assert.equal(blank.hosts.length, 6);
  const created = added.report.hosts.at(-1);
  assert.ok(created);
  assert.equal(created.kind, "standalone");
  assert.equal(created.hostname, "MS01");
  assert.equal(created.ip, "10.10.10.21");
  assert.equal(created.localFlag, "flag-local");
  assert.equal(created.proofFlag, "flag-proof");
  assert.equal(created.enumeration, "");
  assert.equal(created.foothold, "");
  assert.equal(created.privesc, "");
  assert.deepEqual(created.shots, []);
  assert.deepEqual(created.enumerationSteps, []);
  assert.equal(created.access, "none");
  assert.equal(created.complete, false);
  assert.equal(added.report.intro, blank.intro);
  assert.equal(added.report.theme, blank.theme);

  const again = send(
    added.report,
    "10.10.10.21",
    { hostname: "MS01", localFlagText: "flag-local-2", proofFlagText: "flag-proof" },
    "other-id",
  );
  assert.equal(again.outcome, "updated");
  assert.equal(again.hostId, "from-ledger-1");
  assert.equal(again.report.hosts.length, added.report.hosts.length);
  assert.equal(again.report.hosts.at(-1)?.localFlag, "flag-local-2");
  assert.equal(again.report.hosts.at(-1)?.proofFlag, "flag-proof");
});

test("an update fills flags and hostname without wiping a write-up", () => {
  const report = blankReport();
  const host = report.hosts[3];
  host.kind = "ad";
  host.ip = " 10.10.10.10 ";
  host.hostname = "OLD";
  host.os = "Windows";
  host.access = "local";
  host.accessSet = true;
  host.complete = true;
  host.localFlag = "old-local";
  host.proofFlag = "old-proof";
  host.enumeration = "nmap kept";
  host.enumerationSteps = [
    { id: "s1", text: "scan", shots: [], blocks: [{ id: "b1", kind: "text", text: "scan" }] },
  ];
  host.foothold = "kept foothold";
  host.privesc = "kept privesc";
  host.fix = "kept fix";
  host.vulnName = "Widget";
  host.vulnExplanation = "why";
  host.severity = "high";
  host.exploitUrl = "https://example.test/1";
  host.exploitCode = "print(1)";
  host.exploitChanges = "set the ip";
  host.shots = [{ id: "shot-1", caption: "proof" }];

  const sent = send(
    report,
    "10.10.10.10",
    { hostname: "MS01", localFlagText: "new-local", proofFlagText: "" },
    "new-id",
  );
  assert.equal(sent.outcome, "updated");
  assert.equal(sent.hostId, host.id);
  assert.equal(sent.report.hosts.length, report.hosts.length);
  const next = sent.report.hosts[3];
  assert.equal(next.ip, "10.10.10.10");
  assert.equal(next.hostname, "MS01");
  assert.equal(next.localFlag, "new-local");
  assert.equal(next.proofFlag, "old-proof");
  assert.equal(next.kind, "ad");
  assert.equal(next.os, "Windows");
  assert.equal(next.access, "local");
  assert.equal(next.accessSet, true);
  assert.equal(next.complete, true);
  assert.equal(next.enumeration, "nmap kept");
  assert.equal(next.foothold, "kept foothold");
  assert.equal(next.privesc, "kept privesc");
  assert.equal(next.fix, "kept fix");
  assert.equal(next.vulnName, "Widget");
  assert.equal(next.exploitCode, "print(1)");
  assert.equal(next.enumerationSteps[0].text, "scan");
  assert.deepEqual(next.shots, [{ id: "shot-1", caption: "proof" }]);
  assert.equal(report.hosts[3].localFlag, "old-local");
  assert.equal(report.hosts[3].hostname, "OLD");
  assert.equal(sent.report.hosts[0], report.hosts[0]);
});

test("an empty hostname or flag string does not clear the report", () => {
  const report = blankReport();
  report.hosts[0].ip = "10.10.10.12";
  report.hosts[0].hostname = "DC01";
  report.hosts[0].localFlag = "kept-local";
  report.hosts[0].proofFlag = "kept-proof";
  report.hosts[0].enumeration = "still here";
  const sent = send(report, "10.10.10.12", {
    hostname: "  ",
    localFlagText: "",
    proofFlagText: "   ",
  });
  assert.equal(sent.outcome, "updated");
  assert.equal(sent.report.hosts[0].hostname, "DC01");
  assert.equal(sent.report.hosts[0].localFlag, "kept-local");
  assert.equal(sent.report.hosts[0].proofFlag, "kept-proof");
  assert.equal(sent.report.hosts[0].enumeration, "still here");
});

test("a hostname match updates that host, and a hostname with no IP can still be added", () => {
  const report = blankReport();
  report.hosts[1].hostname = "WEB01";
  report.hosts[1].enumeration = "kept scan";
  report.hosts[1].localFlag = "old-local";
  const updated = sendHostToReport(
    report,
    { ip: "", hostname: "web01", localFlagText: "new-local", proofFlagText: "" },
    "from-tracker",
  );
  assert.equal(updated.outcome, "updated");
  assert.equal(updated.report.hosts[1].hostname, "web01");
  assert.equal(updated.report.hosts[1].localFlag, "new-local");
  assert.equal(updated.report.hosts[1].enumeration, "kept scan");
  const added = sendHostToReport(
    updated.report,
    { ip: "", hostname: "dc01", localFlagText: "", proofFlagText: "proof-dc", kind: "ad" },
    "ad-3",
  );
  assert.equal(added.outcome, "added");
  assert.equal(added.report.hosts.at(-1)?.hostname, "dc01");
  assert.equal(added.report.hosts.at(-1)?.kind, "ad");
  assert.equal(added.report.hosts.at(-1)?.proofFlag, "proof-dc");
});

test("a colliding id is renamed, and a missing IP does not change the report", () => {
  const report = blankReport();
  report.hosts[0].id = "from-ledger";
  const added = send(report, "10.10.10.30", { hostname: "WEB" }, "from-ledger");
  assert.equal(added.outcome, "added");
  assert.equal(added.hostId, "from-ledger-2");
  assert.equal(added.report.hosts.at(-1)?.id, "from-ledger-2");
  const skipped = send(report, "   ");
  assert.equal(skipped.outcome, "skipped");
  assert.equal(skipped.report, report);
  assert.equal(skipped.hostId, "");
});

test("a send while the report is open reloads that writer", () => {
  const writer = readFileSync(new URL("../components/report-writer.tsx", import.meta.url), "utf8");
  const hosts = readFileSync(new URL("../components/global-config.tsx", import.meta.url), "utf8");
  assert.match(writer, /REPORT_EXTERNAL_EVENT/);
  assert.match(hosts, /publishReport/);
});

test("an older report still loads, then a send keeps its steps and screenshots", () => {
  const legacy = migrateReport({
    name: "A. Student",
    theme: "not-a-theme",
    hosts: [
      {
        id: "standalone-1",
        kind: "standalone",
        ip: "10.10.10.8",
        enumeration: "old scan",
        foothold: "python exploit.py",
        shots: [{ id: "shot-old", caption: "proof.txt as root" }],
      },
    ],
  });
  assert.ok(legacy);
  assert.equal(legacy.hosts[0].enumerationSteps.length, 0);
  assert.equal(legacy.name, "A. Student");
  const sent = send(
    legacy,
    "10.10.10.8",
    { hostname: "WEB", localFlagText: "loc", proofFlagText: "prf" },
    "n",
  );
  assert.equal(sent.outcome, "updated");
  assert.equal(sent.report.hosts.length, 1);
  assert.equal(sent.report.hosts[0].enumeration, "old scan");
  assert.equal(sent.report.hosts[0].foothold, "python exploit.py");
  assert.deepEqual(sent.report.hosts[0].shots, [{ id: "shot-old", caption: "proof.txt as root" }]);
  assert.equal(sent.report.hosts[0].hostname, "WEB");
  assert.equal(sent.report.hosts[0].localFlag, "loc");
  assert.equal(sent.report.hosts[0].proofFlag, "prf");
  assert.equal(sent.report.name, "A. Student");
});
