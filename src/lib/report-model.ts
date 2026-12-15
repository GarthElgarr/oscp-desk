import { passRule, POINTS } from "./exam-rules.ts";

export type Access = "none" | "local" | "full";

export type ShotMeta = { id: string; caption: string };

/** One action in a phase: what you did, then the screenshots that prove it. */
export type WalkStep = {
  id: string;
  text: string;
  shots: ShotMeta[];
};

export type PhaseKey = "enumeration" | "foothold" | "privesc";

export type ShotTarget = { where: "host" } | { where: "step"; phase: PhaseKey; stepId: string };

export type HostReport = {
  id: string;
  kind: "standalone" | "ad";
  hostname: string;
  ip: string;
  os: string;
  access: Access;
  localFlag: string;
  proofFlag: string;
  enumeration: string;
  enumerationSteps: WalkStep[];
  foothold: string;
  footholdSteps: WalkStep[];
  privesc: string;
  privescSteps: WalkStep[];
  fix: string;
  vulnName: string;
  vulnExplanation: string;
  severity: string;
  exploitUrl: string;
  exploitCode: string;
  exploitChanges: string;
  shots: ShotMeta[];
  /** True once the user picks REACHED. The default of none is not that choice. */
  accessSet?: boolean;
};

export type ExamReport = {
  name: string;
  osid: string;
  email: string;
  examDate: string;
  reportDate: string;
  intro: string;
  summary: string;
  recommendations: string;
  domain: string;
  adUser: string;
  adNarrative: string;
  methodologies: string;
  rawPoints: string;
  pocAppendix: string;
  hosts: HostReport[];
};

export type Gap = { level: "miss" | "warn"; text: string };

const STORE = "oscp-exam-report-v1";
/** localStorage key, so another tab can tell when the report changed. */
export const REPORT_STORE_KEY = STORE;

export function hostTemplate(kind: HostReport["kind"], id: string): HostReport {
  return {
    id,
    kind,
    hostname: "",
    ip: "",
    os: "",
    access: "none",
    localFlag: "",
    proofFlag: "",
    enumeration: "",
    enumerationSteps: [],
    foothold: "",
    footholdSteps: [],
    privesc: "",
    privescSteps: [],
    fix: "",
    vulnName: "",
    vulnExplanation: "",
    severity: "",
    exploitUrl: "",
    exploitCode: "",
    exploitChanges: "",
    shots: [],
  };
}

export function blankReport(): ExamReport {
  return {
    name: "",
    osid: "",
    email: "",
    examDate: "",
    reportDate: "",
    intro:
      "This is the penetration test report for the OSCP exam. It records the steps that obtained a shell or a privilege change. A reader who was not in the exam should be able to repeat each step from the commands and the screenshots.",
    summary: "",
    recommendations: "",
    domain: "",
    adUser: "",
    adNarrative: "",
    methodologies: "",
    rawPoints: "",
    pocAppendix: "",
    hosts: [
      hostTemplate("standalone", "standalone-1"),
      hostTemplate("standalone", "standalone-2"),
      hostTemplate("standalone", "standalone-3"),
      hostTemplate("ad", "ad-1"),
      hostTemplate("ad", "ad-2"),
      hostTemplate("ad", "ad-3"),
    ],
  };
}

function isAccess(value: unknown): value is Access {
  return value === "none" || value === "local" || value === "full";
}

function asShots(value: unknown): ShotMeta[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (shot): shot is ShotMeta =>
      Boolean(shot) && typeof shot.id === "string" && typeof shot.caption === "string",
  );
}

function asSteps(value: unknown): WalkStep[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const steps: WalkStep[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<WalkStep>;
    if (typeof row.id !== "string" || row.id.length === 0) continue;
    let id = row.id;
    if (seen.has(id)) {
      let n = 2;
      while (seen.has(`${row.id}-${n}`)) n += 1;
      id = `${row.id}-${n}`;
    }
    seen.add(id);
    steps.push({
      id,
      text: typeof row.text === "string" ? row.text : "",
      shots: asShots(row.shots),
    });
  }
  return steps;
}

function asHost(value: unknown): HostReport | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<HostReport>;
  if (typeof row.id !== "string" || (row.kind !== "standalone" && row.kind !== "ad")) return null;
  return {
    id: row.id,
    kind: row.kind,
    hostname: typeof row.hostname === "string" ? row.hostname : "",
    ip: typeof row.ip === "string" ? row.ip : "",
    os: typeof row.os === "string" ? row.os : "",
    access: isAccess(row.access) ? row.access : "none",
    localFlag: typeof row.localFlag === "string" ? row.localFlag : "",
    proofFlag: typeof row.proofFlag === "string" ? row.proofFlag : "",
    enumeration: typeof row.enumeration === "string" ? row.enumeration : "",
    enumerationSteps: asSteps(row.enumerationSteps),
    foothold: typeof row.foothold === "string" ? row.foothold : "",
    footholdSteps: asSteps(row.footholdSteps),
    privesc: typeof row.privesc === "string" ? row.privesc : "",
    privescSteps: asSteps(row.privescSteps),
    fix: typeof row.fix === "string" ? row.fix : "",
    vulnName: typeof row.vulnName === "string" ? row.vulnName : "",
    vulnExplanation: typeof row.vulnExplanation === "string" ? row.vulnExplanation : "",
    severity: typeof row.severity === "string" ? row.severity : "",
    exploitUrl: typeof row.exploitUrl === "string" ? row.exploitUrl : "",
    exploitCode: typeof row.exploitCode === "string" ? row.exploitCode : "",
    exploitChanges: typeof row.exploitChanges === "string" ? row.exploitChanges : "",
    shots: asShots(row.shots),
    accessSet: row.accessSet === true,
  };
}

/** Read a saved report. Older hosts have no steps; their text and host screenshots stay. */
export function migrateReport(value: unknown): ExamReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Partial<ExamReport>;
  if (!Array.isArray(row.hosts)) return null;
  const seen = new Set<string>();
  const hosts: HostReport[] = [];
  for (const item of row.hosts) {
    const host = asHost(item);
    if (!host) continue;
    let id = host.id;
    if (seen.has(id)) {
      let n = 2;
      while (seen.has(`${host.id}-${n}`)) n += 1;
      id = `${host.id}-${n}`;
    }
    seen.add(id);
    hosts.push(id === host.id ? host : { ...host, id });
  }
  const base = blankReport();
  return {
    ...base,
    name: typeof row.name === "string" ? row.name : "",
    osid: typeof row.osid === "string" ? row.osid : "",
    email: typeof row.email === "string" ? row.email : "",
    examDate: typeof row.examDate === "string" ? row.examDate : "",
    reportDate: typeof row.reportDate === "string" ? row.reportDate : "",
    intro: typeof row.intro === "string" ? row.intro : base.intro,
    summary: typeof row.summary === "string" ? row.summary : "",
    recommendations: typeof row.recommendations === "string" ? row.recommendations : "",
    domain: typeof row.domain === "string" ? row.domain : "",
    adUser: typeof row.adUser === "string" ? row.adUser : "",
    adNarrative: typeof row.adNarrative === "string" ? row.adNarrative : "",
    methodologies: typeof row.methodologies === "string" ? row.methodologies : "",
    rawPoints: typeof row.rawPoints === "string" ? row.rawPoints : "",
    pocAppendix: typeof row.pocAppendix === "string" ? row.pocAppendix : "",
    hosts,
  };
}

export function parseReport(raw: string | null): ExamReport | null {
  if (!raw) return null;
  try {
    return migrateReport(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadReport(): ExamReport | null {
  if (typeof window === "undefined") return null;
  try {
    return parseReport(localStorage.getItem(STORE));
  } catch {
    return null;
  }
}

export function saveReport(report: ExamReport) {
  localStorage.setItem(STORE, JSON.stringify(report));
}

function phaseWritten(intro: string, steps: WalkStep[]): boolean {
  return Boolean(intro.trim() || steps.some((step) => step.text.trim()));
}

export function hostStarted(host: HostReport): boolean {
  return (
    effectiveAccess(host) !== "none" ||
    hostShotList(host).length > 0 ||
    phaseWritten(host.enumeration, host.enumerationSteps) ||
    phaseWritten(host.foothold, host.footholdSteps) ||
    phaseWritten(host.privesc, host.privescSteps) ||
    [
      host.hostname,
      host.ip,
      host.os,
      host.localFlag,
      host.proofFlag,
      host.fix,
      host.vulnName,
      host.vulnExplanation,
      host.severity,
      host.exploitUrl,
      host.exploitCode,
      host.exploitChanges,
    ].some((value) => value.trim())
  );
}

export function hostLabel(host: HostReport, index: number): string {
  if (host.hostname.trim()) return host.hostname.trim();
  if (host.ip.trim()) return host.ip.trim();
  return host.kind === "ad" ? `AD host ${index + 1}` : `Standalone ${index + 1}`;
}

export function accessLabel(access: Access): string {
  if (access === "full") return "local.txt and proof.txt";
  if (access === "local") return "local.txt only";
  return "not compromised";
}

export function proofsPresent(host: HostReport): boolean {
  return Boolean(host.localFlag.trim() || host.proofFlag.trim());
}

/** The access the export should treat as true. An explicit REACHED wins. Otherwise both proofs, or proof.txt alone, are full, and local.txt alone is local. */
export function effectiveAccess(host: HostReport): Access {
  if (host.accessSet === true || host.access !== "none") return host.access;
  if (host.proofFlag.trim()) return "full";
  if (host.localFlag.trim()) return "local";
  return "none";
}

export const REACHED_DEFAULT_WARNING =
  "local.txt or proof.txt is filled, but REACHED is still the default. The export uses the filled proofs until you set REACHED.";

/** The export line. Filled proofs do not stay "not compromised" unless the user picked that. */
export function reachedLabel(host: HostReport): string {
  if (host.access === "none" && host.accessSet !== true && proofsPresent(host)) {
    if (host.localFlag.trim() && host.proofFlag.trim()) return "local.txt and proof.txt";
    if (host.proofFlag.trim()) return "proof.txt only";
    return "local.txt only";
  }
  return accessLabel(host.access);
}

export function reachedWarning(host: HostReport): string | null {
  if (host.access === "none" && host.accessSet !== true && proofsPresent(host))
    return REACHED_DEFAULT_WARNING;
  return null;
}

const PHASE_STEPS = {
  enumeration: "enumerationSteps",
  foothold: "footholdSteps",
  privesc: "privescSteps",
} as const;

export function phaseSteps(host: HostReport, phase: PhaseKey): WalkStep[] {
  return host[PHASE_STEPS[phase]];
}

export function withPhaseSteps(host: HostReport, phase: PhaseKey, steps: WalkStep[]): HostReport {
  return { ...host, [PHASE_STEPS[phase]]: steps };
}

export function addStep(steps: WalkStep[], id: string): WalkStep[] {
  return [...steps, { id, text: "", shots: [] }];
}

export function removeStep(steps: WalkStep[], id: string): WalkStep[] {
  if (!steps.some((step) => step.id === id)) return steps;
  return steps.filter((step) => step.id !== id);
}

export function moveStep(steps: WalkStep[], id: string, dir: -1 | 1): WalkStep[] {
  const index = steps.findIndex((step) => step.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= steps.length) return steps;
  const copy = [...steps];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

/** Steps that have a description or a screenshot. Blank rows stay in the editor only. */
export function stepsForExport(steps: WalkStep[]): WalkStep[] {
  return steps.filter((step) => step.text.trim() || step.shots.length > 0);
}

/** Step screenshots in reading order, then the host-level proof list. */
export function hostShotList(host: HostReport): ShotMeta[] {
  return [
    ...host.enumerationSteps.flatMap((step) => step.shots),
    ...host.footholdSteps.flatMap((step) => step.shots),
    ...host.privescSteps.flatMap((step) => step.shots),
    ...host.shots,
  ];
}

function mapShotCaption(shots: ShotMeta[], shotId: string, caption: string): ShotMeta[] {
  return shots.map((shot) => (shot.id === shotId ? { ...shot, caption } : shot));
}

function withoutShot(shots: ShotMeta[], shotId: string): ShotMeta[] {
  return shots.filter((shot) => shot.id !== shotId);
}

function mapStepShots(steps: WalkStep[], shotId: string, caption: string): WalkStep[] {
  return steps.map((step) => ({ ...step, shots: mapShotCaption(step.shots, shotId, caption) }));
}

function stripStepShots(steps: WalkStep[], shotId: string): WalkStep[] {
  return steps.map((step) => ({ ...step, shots: withoutShot(step.shots, shotId) }));
}

/** Attach a screenshot. If the step is already gone, it stays on the host proof list. */
export function addShotMeta(host: HostReport, target: ShotTarget, shot: ShotMeta): HostReport {
  if (target.where === "step") {
    const steps = phaseSteps(host, target.phase);
    if (steps.some((step) => step.id === target.stepId)) {
      return withPhaseSteps(
        host,
        target.phase,
        steps.map((step) =>
          step.id === target.stepId ? { ...step, shots: [...step.shots, shot] } : step,
        ),
      );
    }
  }
  return { ...host, shots: [...host.shots, shot] };
}

export function updateShotCaption(host: HostReport, shotId: string, caption: string): HostReport {
  return {
    ...host,
    shots: mapShotCaption(host.shots, shotId, caption),
    enumerationSteps: mapStepShots(host.enumerationSteps, shotId, caption),
    footholdSteps: mapStepShots(host.footholdSteps, shotId, caption),
    privescSteps: mapStepShots(host.privescSteps, shotId, caption),
  };
}

export function removeShotMeta(host: HostReport, shotId: string): HostReport {
  return {
    ...host,
    shots: withoutShot(host.shots, shotId),
    enumerationSteps: stripStepShots(host.enumerationSteps, shotId),
    footholdSteps: stripStepShots(host.footholdSteps, shotId),
    privescSteps: stripStepShots(host.privescSteps, shotId),
  };
}

export function moveHost(hosts: HostReport[], id: string, dir: -1 | 1): HostReport[] {
  const index = hosts.findIndex((host) => host.id === id);
  if (index < 0) return hosts;
  const kind = hosts[index].kind;
  let next = -1;
  for (let i = index + dir; i >= 0 && i < hosts.length; i += dir) {
    if (hosts[i].kind === kind) {
      next = i;
      break;
    }
  }
  if (next < 0) return hosts;
  const copy = [...hosts];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

export function hostKindIndex(hosts: HostReport[], host: HostReport): number {
  return hosts.filter((item) => item.kind === host.kind).indexOf(host);
}

export function hostTitle(host: HostReport, index: number): string {
  const label = hostLabel(host, index);
  const ip = host.ip.trim();
  const os = host.os.trim() ? ` (${host.os.trim()})` : "";
  if (!ip) return `${label} - IP not recorded${os}`;
  if (label === ip) return `${label}${os}`;
  return `${label} - ${ip}${os}`;
}

export function normaliseOsid(osid: string): string {
  const raw = osid.trim().replace(/[^A-Za-z0-9-]/g, "");
  const body = /^os-/i.test(raw) ? raw.slice(3) : /^os\d/i.test(raw) ? raw.slice(2) : raw;
  return body ? `OS-${body}` : "OS-XXXXX";
}

export function examWhen(examDate: string): number {
  const text = examDate.trim();
  if (!text) return Date.now();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return Date.parse(`${text}T00:00:00Z`);
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

export function scoreCaveat(examDate: string): string {
  if (examDate.trim() === "2026-12-01") {
    return `Exam date is 1 Dec 2026 with no start time. Before 08:00 GMT the pass mark is ${POINTS.passRawBeforeScale} raw points. From 08:00 GMT it is a scaled ${POINTS.scaledPass} out of ${POINTS.scaledMax}. Confirm the start time. This number is not the score on the result letter. Confirm the live exam guide on the day.`;
  }
  const rule = passRule(examWhen(examDate));
  if (rule.scaled) {
    return `The tally above is a raw point count. This sitting is a scaled score, ${POINTS.scaledPass} out of ${POINTS.scaledMax}. OffSec scales that total before it publishes a result. This number is not the score on the result letter. Confirm the live exam guide on the day.`;
  }
  return `The tally above is the raw point count. This sitting starts before 1 Dec 2026 08:00 GMT, so the pass mark is ${POINTS.passRawBeforeScale} raw points. OffSec scales that total only after the cutoff. This number is not the score on a later result letter. Confirm the live exam guide on the day.`;
}

export function reportFileBase(report: ExamReport): string {
  return `OSCP-${normaliseOsid(report.osid)}-Exam-Report`;
}

export function reportGaps(report: ExamReport, loadedShotIds?: ReadonlySet<string>): Gap[] {
  const gaps: Gap[] = [];
  if (!report.osid.trim())
    gaps.push({
      level: "miss",
      text: "OSID is empty. The file OffSec expects is OSCP-OS-XXXXX-Exam-Report.pdf.",
    });
  else if (!/^OS-\d{3,}$/i.test(report.osid.trim()))
    gaps.push({ level: "warn", text: "OSID usually looks like OS-12345." });
  if (report.examDate.trim() === "2026-12-01") {
    gaps.push({
      level: "warn",
      text: "Exam date is 1 Dec 2026. Confirm whether the sitting started before 08:00 GMT.",
    });
  }
  if (!report.summary.trim())
    gaps.push({
      level: "warn",
      text: "High-level summary is empty. Two or three sentences on what fell, then the table carries the hosts.",
    });
  if (!report.methodologies.trim())
    gaps.push({
      level: "warn",
      text: "Methodologies is empty. OffSec expects the process you used, not only the commands that worked.",
    });
  const started = report.hosts.filter(hostStarted);
  if (started.length === 0)
    gaps.push({ level: "miss", text: "No host has an IP or a write-up yet." });
  const fixes = report.recommendations.trim() || started.some((host) => host.fix.trim());
  if (!fixes)
    gaps.push({
      level: "warn",
      text: "Recommendations are empty. One sentence per host on what would have stopped the step.",
    });
  started.forEach((host) => {
    const name = hostLabel(host, hostKindIndex(report.hosts, host));
    if (!host.ip.trim()) gaps.push({ level: "miss", text: `${name}: no IP address.` });
    if (!phaseWritten(host.enumeration, host.enumerationSteps)) {
      gaps.push({
        level: "warn",
        text: `${name}: service enumeration is empty. The scan command and the ports that mattered.`,
      });
    }
    const access = effectiveAccess(host);
    if (access !== "none" && !host.vulnName.trim())
      gaps.push({ level: "warn", text: `${name}: vulnerability name is empty.` });
    if (access !== "none" && !phaseWritten(host.foothold, host.footholdSteps)) {
      gaps.push({
        level: "miss",
        text: `${name}: access is marked, but initial access has no command.`,
      });
    }
    if (access === "full" && !phaseWritten(host.privesc, host.privescSteps)) {
      gaps.push({
        level: "miss",
        text: `${name}: proof.txt is claimed, but privilege escalation is empty.`,
      });
    }
    if (access !== "none" && !host.localFlag.trim())
      gaps.push({ level: "warn", text: `${name}: local.txt value is empty.` });
    if (access === "full" && !host.proofFlag.trim())
      gaps.push({ level: "warn", text: `${name}: proof.txt value is empty.` });
    if (access !== "none" && hostShotList(host).length === 0) {
      gaps.push({
        level: "warn",
        text: `${name}: no screenshot. One frame needs the flag, id or whoami, and the IP.`,
      });
    }
    if (reachedWarning(host))
      gaps.push({ level: "warn", text: `${name}: ${REACHED_DEFAULT_WARNING}` });
    if (loadedShotIds) {
      for (const shot of hostShotList(host)) {
        if (loadedShotIds.has(shot.id)) continue;
        const caption = shot.caption.trim() || "untitled screenshot";
        gaps.push({ level: "warn", text: `${name}: screenshot file is missing (${caption}).` });
      }
    }
  });
  return gaps;
}
