import { brandLinkMarkdown } from "./brand.ts";
import { resolveTheme } from "./report-theme.ts";
import {
  exportBlocks,
  figureCaption,
  figureMap,
  flagRows,
  hostKindIndex,
  hostLabel,
  hostShotList,
  hostStarted,
  hostTitle,
  httpUrl,
  normaliseOsid,
  privescPlaceholder,
  reachedLabel,
  reportReferences,
  scoreCaveat,
  stepsForExport,
  type ExamReport,
  type HostReport,
  type ShotMeta,
  type WalkStep,
} from "./report-model.ts";

function mdCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function body(text: string, empty = "Not recorded."): string {
  const value = text.trim();
  return value || empty;
}

function figureLines(shots: ShotMeta[], numbers: Map<string, number>): string[] {
  return shots.map((shot) => `- ${figureCaption(numbers.get(shot.id) ?? 0, shot.caption)}`);
}

function mdFence(code: string, language: string): string {
  const lang = language.trim().replace(/[^A-Za-z0-9_+-]/g, "");
  let ticks = "```";
  while (code.includes(ticks)) ticks += "`";
  return `${ticks}${lang}\n${code.replace(/\s+$/, "")}\n${ticks}`;
}

function mdLink(title: string, url: string): string {
  const safe = httpUrl(url);
  const label = title.trim().replace(/[[\]]/g, "");
  if (!safe) return [title.trim(), url.trim()].filter(Boolean).join(" — ");
  if (/[()]/.test(safe)) return `${label || safe} — ${safe}`;
  return `[${label || safe}](${safe})`;
}

function phasePart(
  heading: string,
  intro: string,
  steps: WalkStep[],
  empty: string,
  numbers: Map<string, number>,
): string[] {
  const visible = stepsForExport(steps);
  const lines = [`#### ${heading}`, ""];
  if (intro.trim()) lines.push(intro.trim(), "");
  else if (!visible.length) lines.push(empty, "");
  visible.forEach((step, index) => {
    lines.push(`##### Step ${index + 1}`, "");
    for (const block of exportBlocks(step)) {
      // Terminal marks stay Markdown: paired backticks and ``` fences.
      if (block.kind === "text") lines.push(block.text.trim(), "");
      else if (block.kind === "code") {
        const label = [block.label.trim(), block.language.trim()].filter(Boolean).join(" · ");
        if (label) lines.push(label, "");
        if (block.code.trim()) lines.push(mdFence(block.code, block.language), "");
      } else if (block.kind === "shot") {
        lines.push(
          figureLines([{ id: block.shotId, caption: block.caption }], numbers).join("\n"),
          "",
        );
      } else {
        const link = mdLink(block.title, block.url);
        if (link) lines.push(link, "");
      }
    }
  });
  return lines;
}

function hostPart(
  report: ExamReport,
  host: HostReport,
  number: string,
  numbers: Map<string, number>,
): string {
  const index = hostKindIndex(report.hosts, host);
  const vuln = [
    host.vulnName.trim() && `Name: ${host.vulnName.trim()}`,
    host.severity.trim() && `Severity: ${host.severity.trim()}`,
    host.vulnExplanation.trim(),
  ]
    .filter(Boolean)
    .join("\n");
  const exploit = [
    host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`,
    host.exploitCode.trim() && `Modified code:\n${host.exploitCode.trim()}`,
    host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const proofLines = figureLines(host.shots, numbers);
  const proofBlock = proofLines.length
    ? ["##### Proof and other evidence", "", proofLines.join("\n")]
    : hostShotList(host).length
      ? []
      : ["No screenshot listed."];
  return [
    `### ${number} ${hostTitle(host, index)}`,
    "",
    `Reached: ${reachedLabel(host)}.`,
    "",
    ...phasePart(
      `${number}.1 Service enumeration`,
      host.enumeration,
      host.enumerationSteps,
      "Not recorded.",
      numbers,
    ),
    `#### ${number}.2 Vulnerability`,
    "",
    body(vuln),
    "",
    ...phasePart(
      `${number}.3 Initial access`,
      host.foothold,
      host.footholdSteps,
      "Not recorded.",
      numbers,
    ),
    ...phasePart(
      `${number}.4 Privilege escalation`,
      host.privesc,
      host.privescSteps,
      privescPlaceholder(host),
      numbers,
    ),
    `#### ${number}.5 Exploit code`,
    "",
    body(exploit),
    "",
    `#### ${number}.6 Fix`,
    "",
    body(host.fix),
    "",
    `#### ${number}.7 Proof`,
    "",
    `local.txt: ${host.localFlag.trim() || "Not obtained."}`,
    "",
    `proof.txt: ${host.proofFlag.trim() || "Not obtained."}`,
    "",
    ...proofBlock,
  ].join("\n");
}

export function reportMarkdown(report: ExamReport): string {
  const numbers = figureMap(report);
  const started = report.hosts.filter(hostStarted);
  const theme = resolveTheme(report.theme);
  const flags = flagRows(report);
  const flagTable = flags.length
    ? [
        "| Host | IP | Type | local.txt | proof.txt |",
        "| --- | --- | --- | --- | --- |",
        ...flags.map(
          (row) =>
            `| ${mdCell(row.host)} | ${mdCell(row.ip)} | ${mdCell(row.type)} | ${mdCell(row.local)} | ${mdCell(row.proof)} |`,
        ),
      ].join("\n")
    : "";
  const refs = reportReferences(report);
  const stand = started.filter((host) => host.kind === "standalone");
  const ad = started.filter((host) => host.kind === "ad");
  const fixes = started
    .filter((host) => host.fix.trim())
    .map(
      (host) => `- **${hostLabel(host, hostKindIndex(report.hosts, host))}** — ${host.fix.trim()}`,
    );
  const appendix = started
    .flatMap((host) => {
      if (!host.exploitCode.trim() && !host.exploitUrl.trim()) return [];
      const index = hostKindIndex(report.hosts, host);
      return [
        `### ${hostLabel(host, index)}\n\n${[host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`, host.exploitCode.trim(), host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`].filter(Boolean).join("\n\n")}`,
      ];
    })
    .concat(report.pocAppendix.trim() ? [report.pocAppendix.trim()] : []);
  return [
    "# OSCP Exam Report",
    "",
    `${brandLinkMarkdown()} \u00b7 confidential`,
    "",
    `Prepared by ${brandLinkMarkdown()}. Report style: ${theme.name}.`,
    "",
    `**Student:** ${body(report.name)}`,
    `**OSID:** ${normaliseOsid(report.osid)}`,
    `**Email:** ${body(report.email)}`,
    `**Exam date:** ${body(report.examDate)}`,
    `**Report date:** ${body(report.reportDate)}`,
    "",
    flagTable ? "## Flags" : "",
    "",
    flagTable,
    "",
    "## 1. Introduction",
    "",
    body(report.intro),
    "",
    "## 2. High-level summary",
    "",
    body(report.summary),
    "",
    "## 3. Recommendations",
    "",
    body(report.recommendations, fixes.length ? "" : "Not recorded."),
    "",
    fixes.join("\n"),
    "",
    "## 4. Methodologies",
    "",
    body(report.methodologies),
    "",
    "## 5. Independent challenges",
    "",
    stand.length
      ? stand.map((host, index) => hostPart(report, host, `5.${index + 1}`, numbers)).join("\n\n")
      : "No standalone host is included.",
    "",
    "## 6. Active Directory",
    "",
    "### 6.1 Domain",
    "",
    body(
      [
        report.domain.trim() && `Domain: ${report.domain.trim()}`,
        report.adUser.trim() && `Starting credential: ${report.adUser.trim()}`,
        report.adNarrative.trim(),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "",
    ad.length
      ? ad.map((host, index) => hostPart(report, host, `6.${index + 2}`, numbers)).join("\n\n")
      : "No Active Directory host is included.",
    "",
    "## 7. Appendix: proof of concept code",
    "",
    appendix.join("\n\n") || "Not recorded.",
    "",
    "## 8. Scoring note",
    "",
    body(report.rawPoints),
    "",
    scoreCaveat(report.examDate),
    "",
    refs.length ? "## 9. References" : "",
    "",
    refs.map((ref) => `- ${mdLink(ref.title, ref.url)} — ${ref.host}`).join("\n"),
    "",
  ].join("\n");
}
