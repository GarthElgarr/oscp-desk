import assert from "node:assert/strict";
import test from "node:test";
import { buildReportPdf } from "./report-pdf.ts";
import { reportHtml } from "./report-html.ts";
import { reportMarkdown } from "./report-md.ts";
import { pdfFlavorLabel } from "./report-theme-flavor.ts";
import { pdfColor, REPORT_THEMES, resolveTheme, themeDocumentCss } from "./report-theme.ts";
import {
  blankReport,
  figureMap,
  hostTitle,
  moveShots,
  normaliseOsid,
  reachedWarning,
  reportFileBase,
  reportGaps,
} from "./report-model.ts";

test("the filename and the header use the same OSID", () => {
  const report = blankReport();
  report.osid = "os-12345";
  assert.equal(normaliseOsid(report.osid), "OS-12345");
  assert.equal(reportFileBase(report), "OSCP-OS-12345-Exam-Report");
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.match(pdf, /OS-12345/);
  assert.equal(pdf.includes("os-12345"), false);
});

test("an emoji is one character, not two question marks", () => {
  const report = blankReport();
  report.intro = "ok \u{1F44D} done";
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.equal(pdf.includes("??"), false);
  assert.match(pdf, /ok {1,2}done/);
});

test("a missing screenshot keeps its number and caption", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "192.0.2.10";
  host.access = "local";
  host.foothold = "the command";
  host.shots = [{ id: "gone", caption: "local flag" }];
  assert.equal(hostTitle(host, 0), "192.0.2.10");
  assert.ok(reportGaps(report, new Set()).some((gap) => gap.text.includes("file is missing")));
  const html = reportHtml(report, new Map());
  assert.match(html, /<h3>5\.1 192\.0\.2\.10</);
  assert.match(html, /Figure 1 \u2014 local flag File missing\./);
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.match(pdf, /Figure 1 - local flag File missing\./);
  assert.match(pdf, /Standalone/);
});

test("an empty earlier host does not renumber the label", () => {
  const report = blankReport();
  report.hosts[2].enumeration = "22/tcp ssh";
  const html = reportHtml(report, new Map());
  assert.match(html, /Standalone 3 - IP not recorded/);
  assert.equal(html.includes("Standalone 1 - IP not recorded"), false);
});

test("the scoring note follows the exam date", () => {
  const before = blankReport();
  before.examDate = "2026-11-05";
  const beforeMd = reportMarkdown(before);
  assert.match(beforeMd, /70 raw points/);
  assert.equal(beforeMd.includes("400 out of 500"), false);
  assert.match(reportHtml(before, new Map()), /70 raw points/);
  const beforePdf = Buffer.from(buildReportPdf(before, new Map())).toString("latin1");
  assert.match(beforePdf, /70 raw points/);
  const after = blankReport();
  after.examDate = "2026-12-01T08:00:00Z";
  const afterMd = reportMarkdown(after);
  assert.match(afterMd, /400 out of 500/);
  assert.equal(afterMd.includes("70 raw points"), false);
  assert.match(reportHtml(after, new Map()), /scaled score, 400 out of 500/);
  const afterPdf = Buffer.from(buildReportPdf(after, new Map())).toString("latin1");
  assert.match(afterPdf, /400 out of 500/);
  const nov = blankReport();
  nov.examDate = "2026-11-30";
  assert.match(reportMarkdown(nov), /70 raw points/);
  assert.equal(reportMarkdown(nov).includes("400 out of 500"), false);
  const day = blankReport();
  day.examDate = "2026-12-01";
  for (const body of [
    reportMarkdown(day),
    reportHtml(day, new Map()),
    Buffer.from(buildReportPdf(day, new Map())).toString("latin1"),
  ]) {
    assert.match(body, /70 raw points/);
    assert.match(body, /400 out of 500/);
    assert.match(body, /08:00 GMT/);
  }
  assert.ok(
    reportGaps(day).some(
      (gap) =>
        gap.text ===
        "Exam date is 1 Dec 2026. Confirm whether the sitting started before 08:00 GMT.",
    ),
  );
  const dec2 = blankReport();
  dec2.examDate = "2026-12-02";
  for (const body of [
    reportMarkdown(dec2),
    reportHtml(dec2, new Map()),
    Buffer.from(buildReportPdf(dec2, new Map())).toString("latin1"),
  ]) {
    assert.match(body, /400 out of 500/);
    assert.equal(body.includes("70 raw points"), false);
  }
});

test("filled proofs are not exported as not compromised unless REACHED was chosen", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.5";
  host.localFlag = "localflag";
  host.proofFlag = "proofflag";
  assert.ok(reachedWarning(host));
  assert.ok(
    reportGaps(report).some((gap) =>
      gap.text.includes("The export uses the filled proofs until you set REACHED."),
    ),
  );
  assert.equal(reachedWarning(host)?.includes("will not say not compromised"), false);
  const md = reportMarkdown(report);
  assert.match(md, /Reached: local\.txt and proof\.txt\./);
  assert.equal(md.includes("not compromised"), false);
  assert.match(reportHtml(report, new Map()), /Reached: local\.txt and proof\.txt\./);
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.equal(pdf.includes("not compromised"), false);
  host.accessSet = true;
  assert.equal(reachedWarning(host), null);
  assert.match(reportMarkdown(report), /not compromised/);
  host.accessSet = false;
  host.proofFlag = "";
  assert.match(reportMarkdown(report), /Reached: local\.txt only\./);
});

test("filled proofs count as reached when privilege escalation is still empty", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.5";
  host.localFlag = "localflag";
  host.proofFlag = "proofflag";
  const gaps = reportGaps(report).map((gap) => gap.text);
  assert.ok(
    gaps.some((text) => text.includes("proof.txt is claimed, but privilege escalation is empty")),
  );
  assert.ok(gaps.some((text) => text.includes("no screenshot")));
  for (const body of [
    reportMarkdown(report),
    reportHtml(report, new Map()),
    Buffer.from(buildReportPdf(report, new Map())).toString("latin1"),
  ]) {
    assert.equal(body.includes("Privilege escalation was not reached."), false);
  }
  host.accessSet = true;
  host.access = "none";
  assert.match(reportMarkdown(report), /Privilege escalation was not reached\./);
  assert.match(reportHtml(report, new Map()), /Privilege escalation was not reached\./);
  assert.match(
    Buffer.from(buildReportPdf(report, new Map())).toString("latin1"),
    /Privilege escalation was not reached\./,
  );
  assert.equal(
    reportGaps(report).some((gap) => gap.text.includes("proof.txt is claimed")),
    false,
  );
});

test("a step description is exported before its screenshots", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.8";
  host.hostname = "WEB";
  host.access = "local";
  host.accessSet = true;
  host.enumeration = "ENUM-INTRO-TOKEN";
  host.enumerationSteps = [
    {
      id: "s1",
      text: "STEP-SCAN-TEXT",
      shots: [
        { id: "shot-scan", caption: "cap-scan-output" },
        { id: "shot-scan-2", caption: "cap-scan-extra" },
      ],
    },
    { id: "blank", text: "   ", shots: [] },
    {
      id: "s2",
      text: "STEP-VERSION-TEXT",
      shots: [{ id: "shot-version", caption: "cap-version-banner" }],
    },
  ];
  host.footholdSteps = [
    {
      id: "s3",
      text: "STEP-SHELL-TEXT",
      shots: [{ id: "shot-shell", caption: "cap-shell-frame" }],
    },
  ];
  host.shots = [{ id: "shot-flag", caption: "cap-flag-proof" }];
  const files = new Map(
    ["shot-scan", "shot-scan-2", "shot-version", "shot-shell", "shot-flag"].map((id) => [
      id,
      { dataUrl: `data:image/jpeg;base64,${"A".repeat(24)}`, w: 640, h: 480 },
    ]),
  );
  const html = reportHtml(report, files);
  const enumHtml = html.slice(html.indexOf("Service enumeration"), html.indexOf("Vulnerability"));
  assert.equal(enumHtml.includes("Not recorded."), false);
  assert.equal(enumHtml.includes("Step 3"), false);
  assert.ok(enumHtml.indexOf("ENUM-INTRO-TOKEN") < enumHtml.indexOf("STEP-SCAN-TEXT"));
  const scan = enumHtml.indexOf("STEP-SCAN-TEXT");
  const scanImg = enumHtml.indexOf("<img", scan);
  const scanCap = enumHtml.indexOf("cap-scan-output", scanImg);
  const scanExtra = enumHtml.indexOf("cap-scan-extra", scanCap);
  const version = enumHtml.indexOf("STEP-VERSION-TEXT", scanExtra);
  const versionImg = enumHtml.indexOf("<img", version);
  const versionCap = enumHtml.indexOf("cap-version-banner", versionImg);
  assert.ok(scan >= 0 && scanImg > scan && scanCap > scanImg && scanExtra > scanCap);
  assert.ok(version > scanExtra && versionImg > version && versionCap > versionImg);
  const foothold = html.slice(html.indexOf("Initial access"), html.indexOf("Privilege escalation"));
  assert.equal(foothold.includes("Not recorded."), false);
  assert.ok(foothold.indexOf("STEP-SHELL-TEXT") < foothold.indexOf("<img"));
  assert.ok(foothold.indexOf("<img") < foothold.indexOf("cap-shell-frame"));
  const proofAt = html.indexOf("Proof and other evidence");
  assert.ok(proofAt > html.indexOf("cap-shell-frame"));
  assert.ok(html.indexOf("cap-flag-proof") > proofAt);
  assert.match(html, /Figure 1 \u2014 cap-scan-output/);
  assert.match(html, /Figure 2 \u2014 cap-scan-extra/);
  assert.match(html, /Figure 5 \u2014 cap-flag-proof/);

  const md = reportMarkdown(report);
  const mdEnum = md.slice(md.indexOf("Service enumeration"), md.indexOf("Vulnerability"));
  assert.ok(mdEnum.indexOf("ENUM-INTRO-TOKEN") < mdEnum.indexOf("STEP-SCAN-TEXT"));
  assert.ok(mdEnum.indexOf("STEP-SCAN-TEXT") < mdEnum.indexOf("cap-scan-output"));
  assert.ok(mdEnum.indexOf("cap-scan-extra") < mdEnum.indexOf("STEP-VERSION-TEXT"));
  assert.ok(mdEnum.indexOf("STEP-VERSION-TEXT") < mdEnum.indexOf("cap-version-banner"));
  assert.equal(mdEnum.includes("##### Step 3"), false);
  const mdFoot = md.slice(md.indexOf("Initial access"), md.indexOf("Privilege escalation"));
  assert.ok(mdFoot.indexOf("STEP-SHELL-TEXT") < mdFoot.indexOf("cap-shell-frame"));
  assert.ok(md.indexOf("Proof and other evidence") > md.indexOf("cap-shell-frame"));
  assert.ok(md.indexOf("cap-flag-proof") > md.indexOf("Proof and other evidence"));
  assert.equal(md.includes("No screenshot listed."), false);

  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, 0x00]);
  const images = new Map<string, { jpeg: Uint8Array; w: number; h: number }>([
    ["shot-scan", { jpeg, w: 640, h: 480 }],
    ["shot-scan-2", { jpeg, w: 800, h: 600 }],
    ["shot-version", { jpeg, w: 640, h: 4000 }],
    ["shot-shell", { jpeg, w: 100, h: 8000 }],
    ["shot-flag", { jpeg, w: 400, h: 300 }],
  ]);
  const pdf = Buffer.from(buildReportPdf(report, images)).toString("latin1");
  const order = [
    "ENUM-INTRO-TOKEN",
    "STEP-SCAN-TEXT",
    "/Im1 Do",
    "Figure 1 - cap-scan-output",
    "/Im2 Do",
    "Figure 2 - cap-scan-extra",
    "STEP-VERSION-TEXT",
    "/Im3 Do",
    "Figure 3 - cap-version-banner",
    "STEP-SHELL-TEXT",
    "/Im4 Do",
    "Figure 4 - cap-shell-frame",
    "Proof and other evidence",
    "/Im5 Do",
    "Figure 5 - cap-flag-proof",
  ];
  let at = -1;
  for (const token of order) {
    const next = pdf.indexOf(token, at + 1);
    assert.ok(next > at, token);
    at = next;
  }
  const streams = pdf
    .split("stream\n")
    .slice(1)
    .map((part) => part.split("endstream")[0]);
  for (const [name, caption] of [
    ["/Im1 Do", "Figure 1 - cap-scan-output"],
    ["/Im3 Do", "Figure 3 - cap-version-banner"],
    ["/Im4 Do", "Figure 4 - cap-shell-frame"],
    ["/Im5 Do", "Figure 5 - cap-flag-proof"],
  ] as const) {
    const stream = streams.find((item) => item.includes(name));
    assert.ok(stream, name);
    assert.ok(stream.includes(caption));
  }
  const tall = streams.find((item) => item.includes("/Im4 Do")) ?? "";
  const placed = /([\d.]+) 0 0 ([\d.]+) [\d.-]+ [\d.-]+ cm\n\/Im4 Do/.exec(tall);
  assert.ok(placed);
  assert.ok(Number(placed[2]) <= 360);
  assert.ok(Number(placed[2]) > 40);
});

test("privilege escalation steps are exported even when proof.txt was not reached", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.4";
  host.hostname = "PRIVESC";
  host.access = "local";
  host.accessSet = true;
  host.privescSteps = [
    {
      id: "p",
      text: "",
      shots: [],
      blocks: [
        { id: "t", kind: "text", text: "PRIV-ESC-STEP" },
        { id: "c", kind: "code", label: "vim", language: "bash", code: "sudo vim </code><script>" },
        { id: "s", kind: "shot", shotId: "shot-priv", caption: "root id and proof" },
        { id: "l", kind: "link", title: "<b>GTFOBins</b>", url: "https://gtfobins.github.io/gtfobins/vim/" },
        { id: "bad", kind: "link", title: "bad", url: "javascript:alert(1)" },
      ],
    },
  ];
  const html = reportHtml(report, new Map());
  const priv = html.slice(html.indexOf("Privilege escalation"), html.indexOf("Exploit code"));
  assert.equal(priv.includes("Privilege escalation was not reached."), false);
  assert.ok(priv.indexOf("PRIV-ESC-STEP") < priv.indexOf("<pre><code>"));
  assert.ok(priv.indexOf("<pre><code>") < priv.indexOf("root id and proof"));
  assert.ok(priv.indexOf("root id and proof") < priv.indexOf("gtfobins.github.io"));
  assert.match(priv, /&lt;\/code&gt;&lt;script&gt;/);
  assert.equal(priv.includes("<script>"), false);
  assert.match(priv, /href="https:\/\/gtfobins\.github\.io\/gtfobins\/vim\/"/);
  assert.equal(priv.includes('href="javascript:'), false);
  assert.match(priv, /&lt;b&gt;GTFOBins&lt;\/b&gt;/);
  const md = reportMarkdown(report);
  const mdPriv = md.slice(md.indexOf("Privilege escalation"), md.indexOf("Exploit code"));
  assert.equal(mdPriv.includes("Privilege escalation was not reached."), false);
  assert.ok(mdPriv.indexOf("PRIV-ESC-STEP") < mdPriv.indexOf("```bash"));
  assert.ok(mdPriv.indexOf("```bash") < mdPriv.indexOf("root id and proof"));
  assert.match(mdPriv, /\[<b>GTFOBins<\/b>\]\(https:\/\/gtfobins\.github\.io\/gtfobins\/vim\/\)/);
  assert.equal(md.includes("](javascript:"), false);
  assert.match(md, /## 9\. References/);
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.ok(pdf.indexOf("PRIV-ESC-STEP") < pdf.indexOf("sudo vim"));
  assert.equal(pdf.includes("Privilege escalation was not reached."), false);
  assert.match(pdf, /\/URI \(https:\/\/gtfobins\.github\.io\/gtfobins\/vim\/\)/);
  assert.equal(pdf.includes("/URI (javascript:"), false);
});

test("the flags table sits above the introduction and keeps long flags", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.hostname = "FLAGBOX";
  host.ip = "10.9.9.9";
  host.localFlag = "L".repeat(90);
  host.proofFlag = "";
  report.hosts[3].hostname = "DC";
  report.hosts[3].ip = "10.9.9.10";
  report.hosts[3].proofFlag = "proof-dc";
  for (const body of [reportHtml(report, new Map()), reportMarkdown(report)]) {
    const flagsAt = body.indexOf("FLAGBOX");
    const introAt = body.indexOf("1. Introduction");
    const summaryAt = body.indexOf("2. High-level summary");
    assert.ok(flagsAt > 0 && flagsAt < introAt && introAt < summaryAt);
    assert.ok(body.indexOf("DC") < introAt);
    assert.ok(body.indexOf("DC") > flagsAt);
    assert.match(body, /Not obtained/);
    assert.equal(body.slice(summaryAt, summaryAt + 400).includes("<table"), false);
    assert.equal(body.slice(summaryAt, summaryAt + 200).includes("| Host |"), false);
  }
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  const flagStart = pdf.indexOf("L".repeat(20));
  const flagEnd = pdf.indexOf("L".repeat(20), flagStart + 21);
  assert.ok(flagStart > 0);
  assert.ok(flagEnd > flagStart);
  assert.ok(pdf.indexOf("1. Introduction") > flagStart);
  assert.ok(pdf.indexOf("proof-dc") < pdf.indexOf("1. Introduction"));
  assert.equal(pdf.includes("L".repeat(20) + "..."), false);
});

test("markdown carries the methodologies, the set, and the score caveat", () => {
  const report = blankReport();
  report.hosts[0].ip = "10.10.10.10";
  report.methodologies = "nmap then the service cards";
  report.rawPoints = "Raw total: 20";
  const md = reportMarkdown(report);
  assert.match(md, /## 4\. Methodologies/);
  assert.match(md, /\| local\.txt \|/);
  assert.ok(md.indexOf("## Flags") < md.indexOf("## 1. Introduction"));
  assert.equal(md.includes("| Set |"), false);
  assert.match(md, /scales that total/);
  assert.match(md, /nmap then the service cards/);
  assert.match(md, /Kerberos Security/);
  assert.match(md, /Report style: Kerberos Default/);
});

test("export figure labels match the editor order after a proof shot moves", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "192.0.2.30";
  host.hostname = "FIGS";
  host.shots = [
    { id: "shot-a", caption: "first frame" },
    { id: "shot-b", caption: "second frame" },
  ];
  host.shots = moveShots(host.shots, "shot-b", -1);
  assert.equal(figureMap(report).get("shot-b"), 1);
  assert.equal(figureMap(report).get("shot-a"), 2);
  const html = reportHtml(report, new Map());
  const md = reportMarkdown(report);
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  for (const body of [html, md]) {
    assert.ok(body.indexOf("Figure 1 \u2014 second frame") < body.indexOf("Figure 2 \u2014 first frame"));
  }
  assert.ok(pdf.indexOf("Figure 1 - second frame") < pdf.indexOf("Figure 2 - first frame"));
  assert.match(html, /Kerberos Security/);
  assert.match(html, /data-theme="kerberos"/);
  assert.match(html, /class="wordmark/);
  assert.match(pdf, /Kerberos Security/);
  assert.match(pdf, /confidential/);
});

function channel(hex: string, shift: number): number {
  const raw = Number.parseInt(hex.slice(1), 16);
  const value = ((raw >> shift) & 255) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relLuminance(hex: string): number {
  return 0.2126 * channel(hex, 16) + 0.7152 * channel(hex, 8) + 0.0722 * channel(hex, 0);
}

function contrast(a: string, b: string): number {
  const hi = Math.max(relLuminance(a), relLuminance(b));
  const lo = Math.min(relLuminance(a), relLuminance(b));
  return (hi + 0.05) / (lo + 0.05);
}

test("a theme and a logo change the exported report and stay readable", () => {
  assert.equal(REPORT_THEMES.length, 20);
  assert.equal(new Set(REPORT_THEMES.map((theme) => theme.id)).size, 20);
  const pro = REPORT_THEMES.filter((theme) => theme.kind === "pro");
  const hacker = REPORT_THEMES.filter((theme) => theme.kind === "hacker");
  assert.deepEqual(
    pro.map((theme) => theme.id),
    ["kerberos", "classic-navy", "ivory-formal", "slate-minimal"],
  );
  assert.equal(hacker.length, 16);
  const kerberosTheme = pro[0];
  assert.equal(kerberosTheme.bodyFont, "serif");
  assert.equal(kerberosTheme.headingFont, "sans");
  assert.equal(kerberosTheme.cover, "band");
  assert.equal(kerberosTheme.caption, "rule");
  assert.equal(kerberosTheme.table, "grid");
  assert.equal(kerberosTheme.code, "fill");
  assert.equal(kerberosTheme.chrome, "line");
  assert.equal(kerberosTheme.accent, "#8a6232");
  assert.equal(kerberosTheme.paper, "#f7f4ef");
  assert.equal(pro[1].cover, "centered");
  assert.equal(pro[1].chrome, "double");
  assert.equal(pro[2].accent, "#6b2d3c");
  assert.equal(pro[2].headingRule, "double");
  assert.equal(pro[3].cover, "rule");
  assert.equal(pro[3].chrome, "plain");
  assert.equal(pro[3].table, "open");
  for (const theme of pro) {
    assert.ok(contrast(theme.ink, theme.paper) >= 7, `${theme.id} body`);
    assert.ok(contrast(theme.ink, theme.codeBg) >= 7, `${theme.id} prose`);
    assert.ok(contrast(theme.accent, theme.paper) >= 4.5, `${theme.id} accent`);
    assert.ok(contrast(theme.bandInk, theme.band) >= 4.5, `${theme.id} cover`);
    assert.ok(contrast(theme.codeInk, theme.codeBg) >= 7, `${theme.id} code`);
    assert.ok(contrast(theme.codeInk, theme.paper) >= 7, `${theme.id} code on paper`);
    assert.equal(theme.effect, "none");
    assert.equal(theme.marker, "plain");
  }
  const lightCode = new Set(["outline", "bar", "fill", "alert", "window"]);
  for (const theme of hacker) {
    assert.ok(contrast(theme.ink, theme.paper) >= 7, `${theme.id} body`);
    assert.ok(contrast(theme.muted, theme.paper) >= 4.5, `${theme.id} muted`);
    assert.ok(contrast(theme.accent, theme.paper) >= 4.5, `${theme.id} accent`);
    assert.ok(contrast(theme.bandInk, theme.band) >= 4.5, `${theme.id} cover`);
    assert.ok(contrast(theme.codeInk, theme.codeBg) >= 7, `${theme.id} code`);
    assert.ok(contrast(theme.link, theme.paper) >= 4.5, `${theme.id} link`);
    if (lightCode.has(theme.code)) assert.ok(contrast(theme.codeInk, theme.paper) >= 7, `${theme.id} code on paper`);
    if (theme.table === "band" || theme.table === "neon") {
      assert.ok(contrast(theme.accentInk, theme.accent) >= 4.5, `${theme.id} table`);
    } else {
      assert.ok(contrast(theme.ink, theme.tableHead) >= 4.5, `${theme.id} table head`);
    }
  }
  assert.ok(new Set(hacker.map((theme) => theme.cover)).size >= 8);
  assert.ok(new Set(hacker.map((theme) => theme.marker)).size >= 6);
  assert.ok(new Set(hacker.map((theme) => theme.bodyFont)).size >= 3);
  assert.ok(new Set(hacker.map((theme) => theme.code)).size >= 5);
  assert.ok(new Set(hacker.map((theme) => theme.effect)).size >= 6);
  assert.ok(hacker.filter((theme) => relLuminance(theme.paper) < 0.08).length >= 4);
  assert.ok(hacker.filter((theme) => relLuminance(theme.paper) > 0.85).length >= 8);
  const matrix = hacker.find((theme) => theme.id === "matrix-phosphor");
  assert.equal(matrix?.cover, "crt");
  assert.equal(matrix?.marker, "prompt");
  assert.equal(matrix?.effect, "scanline");
  assert.equal(matrix?.bodyFont, "mono");
  assert.equal(matrix?.headingFont, "mono");
  const flavorToken: Record<string, string> = {
    "matrix-phosphor": "matrix-rain",
    "amber-crt": "crt-vignette",
    "phosphor-mono": "ascii-banner",
    "neon-circuit": "neon-frame",
    "redline-hex": "hex-dump",
    "ice-terminal": "radar-sweep",
    "violet-wire": "glitch-title",
    "copper-trace": "pcb-traces",
    "emerald-shell": "tty-window",
    "cobalt-prompt": "bios-screen",
    "lime-console": "arcade-pixels",
    "magenta-ops": "wanted-poster",
    "carbon-terminal": "dossier-stamp",
    "aurora-grid": "aurora-wash",
    "signal-orange": "hazard-tape",
    "console-strict": "phrack-zine",
  };
  for (const theme of hacker) {
    const css = themeDocumentCss(theme);
    assert.match(css, new RegExp(flavorToken[theme.id]));
    assert.match(css, /code\.inline-code/);
    assert.match(css, /pre\.term/);
    assert.equal(pdfFlavorLabel(theme.id).length > 0, true);
  }
  assert.equal(themeDocumentCss(kerberosTheme).includes("matrix-rain"), false);
  assert.equal(themeDocumentCss(kerberosTheme).includes("flavor-matrix-phosphor"), false);
  assert.equal(resolveTheme("blueprint").id, "kerberos");
  assert.equal(resolveTheme("matrix-phosphor").kind, "hacker");
  const report = blankReport();
  report.osid = "OS-12345";
  report.hosts[0].ip = "192.0.2.40";
  report.theme = "ivory-formal";
  const logo = `data:image/jpeg;base64,${"A".repeat(24)}`;
  report.logoId = "logo-1";
  const files = new Map([["logo-1", { dataUrl: logo, w: 80, h: 40 }]]);
  const html = reportHtml(report, files);
  assert.match(html, /data-theme="ivory-formal"/);
  assert.match(html, /data-kind="pro"/);
  assert.match(html, /effect-none/);
  assert.match(html, /marker-plain/);
  assert.match(html, /class="logo"/);
  assert.match(html, new RegExp(REPORT_THEMES.find((theme) => theme.id === "ivory-formal")?.accent ?? "missing"));
  assert.equal(html.includes("class=\"wordmark"), false);
  const plain = blankReport();
  plain.hosts[0].ip = "192.0.2.40";
  const word = reportHtml(plain, files);
  assert.match(word, /class="wordmark/);
  assert.equal(word.includes('class="logo"'), false);
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, 0x00]);
  const pdf = Buffer.from(
    buildReportPdf(report, new Map([["logo-1", { jpeg, w: 80, h: 40 }]])),
  ).toString("latin1");
  const accent = pdfColor("#6b2d3c");
  assert.ok(pdf.includes(accent));
  assert.match(pdf, /\/Logo Do/);
  assert.match(pdf, /Times-Bold/);
  const kerberos = Buffer.from(buildReportPdf(plain, new Map())).toString("latin1");
  assert.equal(kerberos.includes(accent), false);
  assert.match(kerberos, /Helvetica-Bold/);
  assert.equal(kerberos.includes("Courier-Bold"), false);
  const terminal = blankReport();
  terminal.hosts[0].ip = "192.0.2.40";
  terminal.theme = "matrix-phosphor";
  const terminalHtml = reportHtml(terminal, new Map());
  assert.match(terminalHtml, /data-theme="matrix-phosphor"/);
  assert.match(terminalHtml, /data-kind="hacker"/);
  assert.match(terminalHtml, /class="cover cover-crt"/);
  assert.match(terminalHtml, /effect-scanline/);
  assert.match(terminalHtml, /marker-prompt/);
  assert.match(terminalHtml, /code-pane/);
  assert.match(terminalHtml, /table-zebra/);
  assert.match(terminalHtml, /h1, h2, h3, h4, h5 \{[^}]*Consolas/);
  assert.match(terminalHtml, /content: "> "/);
  assert.match(word, /class="cover cover-band"/);
  assert.equal(word.includes('class="cover cover-crt"'), false);
  const terminalPdf = Buffer.from(buildReportPdf(terminal, new Map())).toString("latin1");
  assert.match(terminalPdf, /Courier-Bold/);
  assert.match(terminalPdf, /> 1\. Introduction/);
  assert.match(terminalPdf, /\(MATRIX\)/);
  assert.equal(kerberos.includes("(MATRIX)"), false);
  const amber = blankReport();
  amber.hosts[0].ip = "192.0.2.41";
  amber.theme = "amber-crt";
  const amberHtml = reportHtml(amber, new Map());
  assert.match(amberHtml, /class="cover cover-window"/);
  assert.match(amberHtml, /marker-dollar/);
  assert.match(amberHtml, /code-crt/);
  assert.match(amberHtml, /AMBER\.CRT/);
  const amberPdf = Buffer.from(buildReportPdf(amber, new Map())).toString("latin1");
  assert.match(amberPdf, /\$ 1\. Introduction/);
  const copper = blankReport();
  copper.hosts[0].ip = "192.0.2.42";
  copper.theme = "copper-trace";
  const copperPdf = Buffer.from(buildReportPdf(copper, new Map())).toString("latin1");
  assert.match(copperPdf, /Times-Bold/);
  assert.match(copperPdf, /\(1\. Introduction\)/);
  assert.equal(copperPdf.includes("> 1. Introduction"), false);
  assert.equal(copperPdf.includes("$ 1. Introduction"), false);
  const terminalMd = reportMarkdown(terminal);
  assert.match(terminalMd, /Report style: Matrix Phosphor/);
  assert.match(terminalMd, /## 1\. Introduction/);
  assert.equal(terminalMd.includes("> 1. Introduction"), false);
});
