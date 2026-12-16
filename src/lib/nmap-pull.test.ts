import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseNmapOutput,
  labelMarksNmapScan,
  nmapScanLabel,
  pullNmapIntoReport,
  pullNmapSummary,
  reportHasNmapScan,
} from "./nmap-pull.ts";
import {
  blankReport,
  stepBlocks,
  type CodeBlock,
  type ExamReport,
  type HostReport,
} from "./report-model.ts";

function ids() {
  let n = 0;
  return () => `id-${n++}`;
}

function codeBlock(report: ExamReport, ip: string): { host: HostReport; code: CodeBlock } {
  const host = report.hosts.find((item) => item.ip.trim() === ip);
  assert.ok(host);
  const blocks = host.enumerationSteps.flatMap((step) => stepBlocks(step));
  const code = blocks.filter((block) => block.kind === "code");
  assert.equal(code.length, 1);
  const found = code[0];
  if (!found || found.kind !== "code") assert.fail("expected one code block");
  return { host, code: found };
}

test("pulling appends a code block on the matching host and leaves the others", () => {
  const report = blankReport();
  report.hosts[0].ip = "10.10.10.10";
  report.hosts[0].hostname = "web";
  report.hosts[0].enumeration = "ports that mattered";
  report.hosts[0].enumerationSteps = [{ id: "keep", text: "existing note", shots: [] }];
  report.hosts[0].footholdSteps = [{ id: "foot", text: "shell", shots: [] }];
  report.hosts[1].ip = "10.10.10.11";
  report.hosts[1].enumerationSteps = [{ id: "other", text: "leave me", shots: [] }];
  const before = structuredClone(report);

  const result = pullNmapIntoReport(
    report,
    "quick",
    [{ ip: " 10.10.10.10 ", hostname: "ignored" }],
    "Nmap scan report for 10.10.10.10\n",
    "raw",
    ids(),
  );

  assert.equal(result.pulled, 1);
  assert.equal(result.created, 0);
  assert.equal(result.report.hosts.length, report.hosts.length);
  assert.deepEqual(report, before);
  assert.equal(result.report.hosts[1], report.hosts[1]);
  assert.equal(result.report.hosts[0].hostname, "web");
  assert.equal(result.report.hosts[0].enumeration, "ports that mattered");
  assert.equal(result.report.hosts[0].footholdSteps, report.hosts[0].footholdSteps);
  assert.equal(result.report.hosts[0].enumerationSteps[0].text, "existing note");
  const { code } = codeBlock(result.report, "10.10.10.10");
  assert.equal(code.kind, "code");
  assert.equal(code.label, "nmap: quick");
  assert.equal(code.language, "text");
  assert.equal(code.code, "Nmap scan report for 10.10.10.10\n");
  assert.equal(result.report.hosts[0].enumerationSteps.at(-1)?.id, "id-0");
  assert.equal(code.id, "id-0-code");
  assert.equal(result.report.hosts[1].enumerationSteps[0].text, "leave me");
  assert.equal(pullNmapSummary(result), "Pulled into 1 host.");
});

test("a missing report host is created once, and a second pull does not duplicate it", () => {
  const report = blankReport();
  const output = "Nmap done\n";
  const first = pullNmapIntoReport(
    report,
    "quick",
    [
      { ip: "10.10.10.10", hostname: "" },
      { ip: "10.10.10.10", hostname: "web" },
    ],
    output,
    "raw",
    ids(),
  );

  assert.equal(first.created, 1);
  assert.equal(first.pulled, 1);
  assert.equal(first.report.hosts.length, report.hosts.length + 1);
  const created = first.report.hosts.filter((host) => host.ip === "10.10.10.10");
  assert.equal(created.length, 1);
  const host = created[0];
  assert.ok(host);
  assert.equal(host.kind, "standalone");
  assert.equal(host.hostname, "web");
  assert.equal(host.enumeration, "");
  assert.equal(host.enumerationSteps.length, 1);
  const { code } = codeBlock(first.report, "10.10.10.10");
  assert.equal(code.label, nmapScanLabel("quick", "raw"));
  assert.equal(code.code, output);
  assert.equal(first.report.hosts[0], report.hosts[0]);

  const second = pullNmapIntoReport(
    first.report,
    "quick",
    [{ ip: "10.10.10.10", hostname: "web" }],
    output,
    "raw",
    ids(),
  );
  assert.equal(second.created, 0);
  assert.equal(second.pulled, 0);
  assert.equal(second.already, 1);
  assert.equal(second.report, first.report);
  const again = second.report.hosts.filter((item) => item.ip === "10.10.10.10");
  assert.equal(again.length, 1);
  assert.equal(again[0]?.enumerationSteps.length, 1);
  assert.equal(pullNmapSummary(second), "Already in the report.");
});

test("a second IP on the same scan is added without copying the scan twice onto the first host", () => {
  const report = blankReport();
  const first = pullNmapIntoReport(
    report,
    "deep",
    [{ ip: "10.10.10.10", hostname: "web" }],
    "first\n",
    "raw",
    ids(),
  );
  const second = pullNmapIntoReport(
    first.report,
    "deep",
    [
      { ip: "10.10.10.10", hostname: "web" },
      { ip: "10.10.10.12", hostname: "files" },
    ],
    "second\n",
    "html",
    ids(),
  );
  assert.equal(second.created, 1);
  assert.equal(second.pulled, 1);
  assert.equal(second.already, 1);
  const original = second.report.hosts.find((host) => host.ip === "10.10.10.10");
  const added = second.report.hosts.find((host) => host.ip === "10.10.10.12");
  assert.equal(original?.enumerationSteps.length, 1);
  assert.equal(
    original?.enumerationSteps[0] && stepBlocks(original.enumerationSteps[0])[0]?.kind,
    "code",
  );
  assert.equal(added?.hostname, "files");
  assert.equal(added?.kind, "standalone");
  const block = added?.enumerationSteps[0] ? stepBlocks(added.enumerationSteps[0])[0] : undefined;
  assert.equal(block?.kind, "code");
  if (block?.kind === "code") {
    assert.equal(block.label, "nmap: deep (HTML fallback)");
    assert.equal(block.code, "second\n");
  }
});

test("an unusable address is skipped and does not create a host", () => {
  const report = blankReport();
  const result = pullNmapIntoReport(
    report,
    "quick",
    [
      { ip: "unknown", hostname: "nope" },
      { ip: "aa:bb:cc:dd:ee:ff", hostname: "" },
    ],
    "Nmap done\n",
    "raw",
    ids(),
  );
  assert.equal(result.report, report);
  assert.equal(result.pulled, 0);
  assert.equal(result.created, 0);
  assert.equal(result.skipped, 2);
  assert.equal(pullNmapSummary(result), "No host IP in that scan.");
});

test("raw output wins, and an empty or failed raw read falls back to HTML", () => {
  const html = { ok: true, text: "<html>report</html>" };
  const raw = chooseNmapOutput({ ok: true, text: "PORT   STATE\n" }, html);
  assert.deepEqual(raw, { source: "raw", text: "PORT   STATE\n" });

  const missing = chooseNmapOutput(
    { ok: false, text: "That normal output is not in the scans folder.\n" },
    html,
  );
  assert.deepEqual(missing, { source: "html", text: html.text });

  const empty = chooseNmapOutput({ ok: true, text: "" }, html);
  assert.equal(empty?.source, "html");

  const blank = chooseNmapOutput({ ok: true, text: " \n" }, html);
  assert.equal(blank?.source, "html");
  assert.equal(blank?.text, html.text);

  assert.equal(chooseNmapOutput({ ok: false, text: "" }, { ok: false, text: "nope" }), null);
  assert.equal(chooseNmapOutput({ ok: true, text: "" }, { ok: true, text: "  " }), null);
  assert.deepEqual(chooseNmapOutput({ ok: true, text: "only raw\n" }, { ok: false, text: "" }), {
    source: "raw",
    text: "only raw\n",
  });
});

test("already pulled matches the scan-name label and not a longer name", () => {
  assert.equal(labelMarksNmapScan("nmap: quick", "quick"), true);
  assert.equal(labelMarksNmapScan("nmap: quick (HTML fallback)", "quick"), true);
  assert.equal(labelMarksNmapScan("nmap: quick-deep", "quick"), false);
  assert.equal(labelMarksNmapScan("nmap: quick-deep", "quick-deep"), true);
  assert.equal(labelMarksNmapScan("nmap: other", "quick"), false);
  assert.equal(nmapScanLabel("quick", "html"), "nmap: quick (HTML fallback)");

  const report = blankReport();
  report.hosts[0].ip = "10.10.10.10";
  report.hosts[0].privescSteps = [
    {
      id: "moved",
      text: "",
      shots: [],
      blocks: [
        {
          id: "moved-code",
          kind: "code",
          label: "nmap: quick (HTML fallback)",
          language: "text",
          code: "html",
        },
      ],
    },
  ];
  report.hosts[1].enumerationSteps = [
    {
      id: "other",
      text: "",
      shots: [],
      blocks: [
        {
          id: "other-code",
          kind: "code",
          label: "nmap: quick-deep",
          language: "text",
          code: "deep",
        },
      ],
    },
  ];
  assert.equal(reportHasNmapScan(report, "quick"), true);
  assert.equal(reportHasNmapScan(report, "quick-deep"), true);
  assert.equal(reportHasNmapScan(report, "missing"), false);
  assert.equal(reportHasNmapScan(null, "quick"), false);

  const cleared = blankReport();
  assert.equal(reportHasNmapScan(cleared, "quick"), false);
});

test("a colliding host id is suffixed the way other report ids are", () => {
  const report = blankReport();
  const result = pullNmapIntoReport(
    report,
    "quick",
    [{ ip: "10.10.10.10", hostname: "" }],
    "Nmap done\n",
    "raw",
    () => "standalone-1",
  );
  const host = result.report.hosts.find((item) => item.ip === "10.10.10.10");
  assert.equal(host?.id, "standalone-1-2");
  assert.equal(host?.enumerationSteps[0]?.id, "standalone-1-3");
});
