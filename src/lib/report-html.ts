import { brandLinkHtml } from "./brand.ts";
import {
  BRAND_KICKER,
  BRAND_NAME,
  brandLockup,
  resolveTheme,
  themeDocumentCss,
} from "./report-theme.ts";
import {
  exportBlocks,
  figureCaption,
  figureMap,
  flagRows,
  hostKindIndex,
  hostLabel,
  hostStarted,
  hostTitle,
  httpUrl,
  normaliseOsid,
  privescPlaceholder,
  reachedLabel,
  reportReferences,
  scoreCaveat,
  stepsForExport,
  type CodeBlock,
  type ExamReport,
  type HostReport,
  type LinkBlock,
  type ShotMeta,
  type WalkStep,
} from "./report-model.ts";
import { termHasMarkup, termTextHtml } from "./report-term.ts";

export type ShotFile = { dataUrl: string; w: number; h: number };

function esc(value: string): string {
  const amp = String.fromCharCode(38);
  return value
    .replaceAll(amp, amp + "amp;")
    .replaceAll("<", amp + "lt;")
    .replaceAll(">", amp + "gt;")
    .replaceAll('"', amp + "quot;");
}

function jpegSrc(url: string): string | null {
  const prefix = "data:image/jpeg;base64,";
  if (!url.startsWith(prefix)) return null;
  const body = url.slice(prefix.length);
  if (body.length < 16 || body.length > 12_000_000) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
  return url;
}

function block(text: string, empty: string): string {
  const body = text.trim() || empty.trim();
  if (!body) return "";
  return `<div class="prose">${esc(body)}</div>`;
}

/** Step TEXT blocks. Plain text stays one prose div. Paired terminal marks become code. */
function textBlock(text: string): string {
  const body = text.trim();
  if (!body) return "";
  if (!termHasMarkup(body)) return `<div class="prose">${esc(body)}</div>`;
  return termTextHtml(body);
}

function flagLine(label: string, value: string): string {
  return `<p><strong>${label}</strong> ${esc(value.trim() || "Not obtained.")}</p>`;
}

function figures(list: ShotMeta[], shots: Map<string, ShotFile>, numbers: Map<string, number>): string {
  if (list.length === 0) return "";
  return list
    .map((shot) => {
      const file = shots.get(shot.id);
      const src = file ? jpegSrc(file.dataUrl) : null;
      const n = numbers.get(shot.id) ?? 0;
      const label = figureCaption(n, shot.caption, !src);
      const img = src
        ? `<img alt="${esc(shot.caption.trim() || "Proof screenshot.")}" src="${src}" />`
        : `<p class="missing">File missing.</p>`;
      return `<figure>${img}<figcaption>${esc(label)}</figcaption></figure>`;
    })
    .join("\n");
}

function codeHtml(code: CodeBlock): string {
  const label = [code.label.trim(), code.language.trim()].filter(Boolean).join(" · ");
  const cap = label ? `<p class="codelabel">${esc(label)}</p>` : "";
  return `<div class="codeblock">${cap}<pre><code>${esc(code.code)}</code></pre></div>`;
}

function linkHtml(link: LinkBlock): string {
  const safe = httpUrl(link.url);
  const title = link.title.trim();
  if (safe) {
    return `<p class="ref"><a href="${esc(safe)}" rel="noopener noreferrer">${esc(title || safe)}</a></p>`;
  }
  const shown = [title, link.url.trim()].filter(Boolean).join(" — ");
  return shown ? `<p class="ref">${esc(shown)}</p>` : "";
}

function stepBody(step: WalkStep, shots: Map<string, ShotFile>, numbers: Map<string, number>): string {
  const parts: string[] = [];
  for (const item of exportBlocks(step)) {
    if (item.kind === "text") parts.push(textBlock(item.text));
    else if (item.kind === "code") parts.push(codeHtml(item));
    else if (item.kind === "link") parts.push(linkHtml(item));
    else parts.push(figures([{ id: item.shotId, caption: item.caption }], shots, numbers));
  }
  return parts.join("\n");
}

function phaseBlock(
  heading: string,
  intro: string,
  steps: WalkStep[],
  empty: string,
  shots: Map<string, ShotFile>,
  numbers: Map<string, number>,
): string {
  const visible = stepsForExport(steps);
  const introHtml = intro.trim() ? block(intro, "") : visible.length ? "" : block("", empty);
  const parts = visible.map((step, index) => {
    return `<div class="step"><h5>Step ${index + 1}</h5>${stepBody(step, shots, numbers)}</div>`;
  });
  return `<h4>${heading}</h4>\n${introHtml}${parts.join("\n")}`;
}

function hostSection(
  host: HostReport,
  number: string,
  hosts: HostReport[],
  shots: Map<string, ShotFile>,
  numbers: Map<string, number>,
): string {
  const index = hostKindIndex(hosts, host);
  const proof = figures(host.shots, shots, numbers);
  const proofHtml = host.shots.length ? `<h5>Proof and other evidence</h5>\n${proof}` : "";
  return `<section>
      <h3>${number} ${esc(hostTitle(host, index))}</h3>
      <p class="reached">Reached: ${esc(reachedLabel(host))}.</p>
      ${phaseBlock(`${number}.1 Service enumeration`, host.enumeration, host.enumerationSteps, "Not recorded.", shots, numbers)}
      <h4>${number}.2 Vulnerability</h4>
      ${block([host.vulnName.trim() && `Name: ${host.vulnName.trim()}`, host.severity.trim() && `Severity: ${host.severity.trim()}`, host.vulnExplanation.trim()].filter(Boolean).join("\n"), "Not recorded.")}
      ${phaseBlock(`${number}.3 Initial access`, host.foothold, host.footholdSteps, "Not recorded.", shots, numbers)}
      ${phaseBlock(`${number}.4 Privilege escalation`, host.privesc, host.privescSteps, privescPlaceholder(host), shots, numbers)}
      <h4>${number}.5 Exploit code</h4>
      ${block([host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`, host.exploitCode.trim() && `Modified code:\n${host.exploitCode.trim()}`, host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`].filter(Boolean).join("\n\n"), "Not recorded.")}
      <h4>${number}.6 Fix</h4>
      ${block(host.fix, "Not recorded.")}
      <h4>${number}.7 Proof</h4>
      ${flagLine("local.txt:", host.localFlag)}
      ${flagLine("proof.txt:", host.proofFlag)}
      ${proofHtml}
    </section>`;
}

export function reportHtml(report: ExamReport, shots: Map<string, ShotFile>): string {
  const theme = resolveTheme(report.theme);
  const numbers = figureMap(report);
  const stand = report.hosts.filter((host) => host.kind === "standalone" && hostStarted(host));
  const ad = report.hosts.filter((host) => host.kind === "ad" && hostStarted(host));
  const standHtml = stand.map((host, index) => hostSection(host, `5.${index + 1}`, report.hosts, shots, numbers));
  const adHtml = ad.map((host, index) => hostSection(host, `6.${index + 2}`, report.hosts, shots, numbers));
  const fixes = report.hosts.filter(hostStarted).filter((host) => host.fix.trim());
  const flags = flagRows(report);
  const refs = reportReferences(report);
  const title = `${BRAND_NAME} — OSCP Exam Report — ${normaliseOsid(report.osid)}`;
  const pocBlocks = report.hosts.filter(hostStarted).flatMap((host) => {
    if (!host.exploitCode.trim() && !host.exploitUrl.trim()) return [];
    const index = hostKindIndex(report.hosts, host);
    return [
      `${hostLabel(host, index)}\n${[host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`, host.exploitCode.trim(), host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`].filter(Boolean).join("\n\n")}`,
    ];
  });
  const appendix = [...pocBlocks, report.pocAppendix.trim()].filter(Boolean).join("\n\n");
  const logo = report.logoId ? jpegSrc(shots.get(report.logoId)?.dataUrl ?? "") : null;
  const lockup = brandLockup(logo, false);
  const coverLockup = brandLockup(logo, true);
  return `<!DOCTYPE html>
<html lang="en" data-theme="${esc(theme.id)}" data-kind="${esc(theme.kind)}">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${themeDocumentCss(theme)}</style>
</head>
<body class="kind-${theme.kind} chrome-${theme.chrome} rule-${theme.headingRule} table-${theme.table} code-${theme.code} cap-${theme.caption} effect-${theme.effect} marker-${theme.marker}${theme.kind === "hacker" ? ` flavor-${theme.id}` : ""}">
<header class="letterhead">
  ${lockup}
  <span>OSCP Exam Report</span>
</header>
<main>
  <section class="cover cover-${theme.cover}">
    ${theme.kind === "hacker" ? `<div class="flavor" aria-hidden="true"></div>` : ""}
    <div>
      ${coverLockup}
      <p class="kicker">${brandLinkHtml(BRAND_KICKER)}</p>
      <h1>OSCP Exam Report</h1>
    </div>
    <table class="meta">
      <tr><th>Student</th><td>${esc(report.name.trim() || "Not recorded")}</td></tr>
      <tr><th>OSID</th><td>${esc(normaliseOsid(report.osid))}</td></tr>
      <tr><th>Email</th><td>${esc(report.email.trim() || "Not recorded")}</td></tr>
      <tr><th>Exam date</th><td>${esc(report.examDate.trim() || "Not recorded")}</td></tr>
      <tr><th>Report date</th><td>${esc(report.reportDate.trim() || "Not recorded")}</td></tr>
    </table>
  </section>
  ${flags.length ? `<h2>Flags</h2><table class="findings flags"><thead><tr><th>Host</th><th>IP</th><th>Type</th><th>local.txt</th><th>proof.txt</th></tr></thead><tbody>${flags.map((row) => `<tr><td>${esc(row.host)}</td><td>${esc(row.ip)}</td><td>${esc(row.type)}</td><td>${esc(row.local)}</td><td>${esc(row.proof)}</td></tr>`).join("")}</tbody></table>` : ""}
  <h2>1. Introduction</h2>
  ${block(report.intro, "Not recorded.")}
  <h2>2. High-level summary</h2>
  ${block(report.summary, "Not recorded.")}
  <h2>3. Recommendations</h2>
  ${block(report.recommendations, fixes.length ? "" : "Not recorded.")}
  ${fixes.length ? `<ul>${fixes.map((host) => `<li><strong>${esc(hostLabel(host, hostKindIndex(report.hosts, host)))}</strong> — ${esc(host.fix.trim())}</li>`).join("")}</ul>` : ""}
  <h2>4. Methodologies</h2>
  ${block(report.methodologies, "Not recorded.")}
  <h2>5. Independent challenges</h2>
  ${standHtml.length ? standHtml.join("\n") : block("", "No standalone host is included.")}
  <h2>6. Active Directory</h2>
  <h3>6.1 Domain</h3>
  ${block([report.domain.trim() && `Domain: ${report.domain.trim()}`, report.adUser.trim() && `Starting credential: ${report.adUser.trim()}`, report.adNarrative.trim()].filter(Boolean).join("\n\n"), "Not recorded.")}
  ${adHtml.length ? adHtml.join("\n") : block("", "No Active Directory host is included.")}
  <h2>7. Appendix: proof of concept code</h2>
  ${block(appendix, "Not recorded.")}
  <h2>8. Scoring note</h2>
  ${block(report.rawPoints, "Not recorded.")}
  <p>${esc(scoreCaveat(report.examDate))}</p>
  ${refs.length ? `<h2>9. References</h2><ul>${refs.map((ref) => `<li><a href="${esc(ref.url)}" rel="noopener noreferrer">${esc(ref.title)}</a> — ${esc(ref.host)}</li>`).join("")}</ul>` : ""}
</main>
<footer class="colophon">
  <span>${brandLinkHtml()} &middot; confidential</span>
  <span>${esc(normaliseOsid(report.osid))}</span>
</footer>
</body>
</html>`;
}
