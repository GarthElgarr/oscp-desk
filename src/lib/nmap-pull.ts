import {
  addStep,
  hostTemplate,
  phaseSteps,
  stepBlocks,
  withPhaseSteps,
  withStepBlocks,
  type CodeBlock,
  type ExamReport,
  type HostReport,
  type PhaseKey,
  type WalkStep,
} from "./report-model.ts";

const PHASES: PhaseKey[] = ["enumeration", "foothold", "privesc"];
const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export type NmapOutputSource = "raw" | "html";

export type NmapText = { ok: boolean; text: string };

export type NmapPullHost = { ip: string; hostname: string };

export type NmapPullResult = {
  report: ExamReport;
  /** Hosts that gained a new enumeration step on this pull. */
  pulled: number;
  /** Hosts created because no report host had that IP. */
  created: number;
  /** Hosts left as they were because this scan was already in the report. */
  already: number;
  /** Scan rows skipped because they had no IPv4 address. */
  skipped: number;
};

/** Raw normal output when it is present. Otherwise the HTML report text. */
export function chooseNmapOutput(
  raw: NmapText,
  html: NmapText,
): { source: NmapOutputSource; text: string } | null {
  if (raw.ok && raw.text.trim()) return { source: "raw", text: raw.text };
  if (html.ok && html.text.trim()) return { source: "html", text: html.text };
  return null;
}

export function nmapScanLabel(name: string, source: NmapOutputSource): string {
  const base = `nmap: ${name.trim()}`;
  return source === "html" ? `${base} (HTML fallback)` : base;
}

/**
 * A code-block label written for this scan name.
 * `nmap: quick-deep` does not count as `quick`. The HTML fallback form does.
 */
export function labelMarksNmapScan(label: string, name: string): boolean {
  const scan = name.trim();
  if (!scan) return false;
  const prefix = `nmap: ${scan}`;
  if (!label.startsWith(prefix)) return false;
  const next = label.charAt(prefix.length);
  return !next || !/[A-Za-z0-9_-]/.test(next);
}

function hostSteps(host: HostReport): WalkStep[] {
  return PHASES.flatMap((phase) => phaseSteps(host, phase));
}

function hostHasScan(host: HostReport, name: string): boolean {
  return hostSteps(host).some((step) =>
    stepBlocks(step).some(
      (block) => block.kind === "code" && labelMarksNmapScan(block.label, name),
    ),
  );
}

/** True when any code block in the report was pulled from this scan name. */
export function reportHasNmapScan(report: ExamReport | null, name: string): boolean {
  const scan = name.trim();
  if (!report || !scan) return false;
  return report.hosts.some((host) => hostHasScan(host, scan));
}

export function pullNmapSummary(result: NmapPullResult): string {
  if (result.pulled === 0) {
    if (result.already > 0 && result.skipped === 0) return "Already in the report.";
    if (result.skipped > 0 && result.already === 0) return "No host IP in that scan.";
    if (result.already > 0 && result.skipped > 0)
      return "Already in the report. Some hosts had no IP.";
    return "Nothing to pull.";
  }
  const hosts = result.pulled === 1 ? "1 host" : `${result.pulled} hosts`;
  const parts = [`Pulled into ${hosts}.`];
  if (result.created === 1) parts.push("Created 1 new host.");
  else if (result.created > 1) parts.push(`Created ${result.created} new hosts.`);
  if (result.skipped === 1) parts.push("Skipped 1 with no IP.");
  else if (result.skipped > 1) parts.push(`Skipped ${result.skipped} with no IP.`);
  if (result.already === 1) parts.push("1 already had this scan.");
  else if (result.already > 1) parts.push(`${result.already} already had this scan.`);
  return parts.join(" ");
}

function usableIp(value: string): string | null {
  const ip = value.trim();
  if (!IPV4.test(ip)) return null;
  if (ip.split(".").some((part) => Number(part) > 255)) return null;
  return ip;
}

function collectTargets(rows: readonly NmapPullHost[]): { list: NmapPullHost[]; skipped: number } {
  const list: NmapPullHost[] = [];
  const indexByIp = new Map<string, number>();
  let skipped = 0;
  for (const row of rows) {
    const ip = usableIp(row.ip);
    if (!ip) {
      skipped += 1;
      continue;
    }
    const hostname = row.hostname.trim();
    const at = indexByIp.get(ip);
    if (at === undefined) {
      indexByIp.set(ip, list.length);
      list.push({ ip, hostname });
      continue;
    }
    const prior = list[at];
    if (prior && !prior.hostname && hostname) list[at] = { ip, hostname };
  }
  return { list, skipped };
}

/** Same collision rule as report-model: keep the requested id, or suffix -2, -3, … */
function freshId(requested: string, seen: Set<string>): string {
  const base = requested.trim() || "id";
  let next = base;
  if (seen.has(next)) {
    let n = 2;
    while (seen.has(`${base}-${n}`)) n += 1;
    next = `${base}-${n}`;
  }
  seen.add(next);
  return next;
}

function collectIds(report: ExamReport): Set<string> {
  const seen = new Set<string>();
  for (const host of report.hosts) {
    if (host.id) seen.add(host.id);
    for (const shot of host.shots) seen.add(shot.id);
    for (const step of hostSteps(host)) {
      seen.add(step.id);
      for (const shot of step.shots) seen.add(shot.id);
      if (Array.isArray(step.blocks)) {
        for (const block of step.blocks) seen.add(block.id);
      }
    }
  }
  return seen;
}

function nmapCodeBlock(stepId: string, seen: Set<string>, label: string, code: string): CodeBlock {
  return {
    id: freshId(`${stepId}-code`, seen),
    kind: "code",
    label,
    language: "text",
    code,
  };
}

function appendNmapStep(host: HostReport, stepId: string, block: CodeBlock): HostReport {
  const added = addStep(phaseSteps(host, "enumeration"), stepId);
  const steps = added.map((step) => (step.id === stepId ? withStepBlocks(step, [block]) : step));
  return withPhaseSteps(host, "enumeration", steps);
}

/**
 * Append one nmap code block to each scan IP's enumeration.
 * An IP already on a report host is reused. A new IP becomes one standalone host.
 * A second pull of the same scan name does not add another copy.
 */
export function pullNmapIntoReport(
  report: ExamReport,
  name: string,
  scanHosts: readonly NmapPullHost[],
  output: string,
  source: NmapOutputSource,
  ids: () => string,
): NmapPullResult {
  const scan = name.trim();
  const unchanged = (already: number, skipped: number): NmapPullResult => ({
    report,
    pulled: 0,
    created: 0,
    already,
    skipped,
  });
  if (!scan || !output.trim()) return unchanged(0, 0);

  const targets = collectTargets(scanHosts);
  const seen = collectIds(report);
  const label = nmapScanLabel(scan, source);
  let hosts = report.hosts;
  let pulled = 0;
  let created = 0;
  let already = 0;

  for (const target of targets.list) {
    const index = hosts.findIndex((host) => host.ip.trim() === target.ip);
    if (index !== -1) {
      const host = hosts[index];
      if (hostHasScan(host, scan)) {
        already += 1;
        continue;
      }
      const stepId = freshId(ids().trim() || "step", seen);
      const block = nmapCodeBlock(stepId, seen, label, output);
      const next = appendNmapStep(host, stepId, block);
      hosts = hosts.map((item, itemIndex) => (itemIndex === index ? next : item));
      pulled += 1;
      continue;
    }
    const hostId = freshId(ids().trim() || "host", seen);
    const draft = hostTemplate("standalone", hostId);
    draft.ip = target.ip;
    if (target.hostname) draft.hostname = target.hostname;
    const stepId = freshId(ids().trim() || "step", seen);
    const block = nmapCodeBlock(stepId, seen, label, output);
    hosts = [...hosts, appendNmapStep(draft, stepId, block)];
    created += 1;
    pulled += 1;
  }

  if (pulled === 0) return unchanged(already, targets.skipped);
  return {
    report: { ...report, hosts },
    pulled,
    created,
    already,
    skipped: targets.skipped,
  };
}
