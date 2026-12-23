import { passRule, POINTS } from "./exam-rules.ts";
import { DEFAULT_REPORT_THEME, isReportTheme } from "./report-theme.ts";

export type Access = "none" | "local" | "full";

export type ShotMeta = { id: string; caption: string };

export type TextBlock = { id: string; kind: "text"; text: string };
export type CodeBlock = { id: string; kind: "code"; label: string; language: string; code: string };
export type ShotBlock = { id: string; kind: "shot"; shotId: string; caption: string };
export type LinkBlock = { id: string; kind: "link"; title: string; url: string };
export type StepBlock = TextBlock | CodeBlock | ShotBlock | LinkBlock;

/** One action in a phase. Blocks are the reading order: text, code, screenshot, link. */
export type WalkStep = {
  id: string;
  text: string;
  shots: ShotMeta[];
  blocks?: StepBlock[];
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
  /** Editor mark. Empty on reports saved before the flag existed. */
  complete: boolean;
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
  /** Exported report presentation. Older saves load as Kerberos Default. */
  theme: string;
  /** IndexedDB id of an optional cover logo. Empty uses the wordmark. */
  logoId: string;
};

export type Gap = { level: "miss" | "warn"; text: string };

const STORE = "oscp-exam-report-v1";
/** localStorage key, so another tab can tell when the report changed. */
export const REPORT_STORE_KEY = STORE;
/** Same-tab signal. storage events do not fire in the tab that wrote the report. */
export const REPORT_EXTERNAL_EVENT = "oscp-report-external";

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
    complete: false,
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
    theme: DEFAULT_REPORT_THEME,
    logoId: "",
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

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function uniqueId(id: string, seen: Set<string>): string {
  let next = id;
  if (seen.has(next)) {
    let n = 2;
    while (seen.has(`${id}-${n}`)) n += 1;
    next = `${id}-${n}`;
  }
  seen.add(next);
  return next;
}

function asBlock(value: unknown, seen: Set<string>): StepBlock | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StepBlock> & { kind?: string };
  if (typeof row.id !== "string" || row.id.length === 0 || typeof row.kind !== "string")
    return null;
  const id = uniqueId(row.id, seen);
  if (row.kind === "text")
    return { id, kind: "text", text: textOf((row as Partial<TextBlock>).text) };
  if (row.kind === "code") {
    const code = row as Partial<CodeBlock>;
    return {
      id,
      kind: "code",
      label: textOf(code.label),
      language: textOf(code.language),
      code: textOf(code.code),
    };
  }
  if (row.kind === "shot") {
    const shot = row as Partial<ShotBlock>;
    if (typeof shot.shotId !== "string" || shot.shotId.length === 0) return null;
    return { id, kind: "shot", shotId: shot.shotId, caption: textOf(shot.caption) };
  }
  if (row.kind === "link") {
    const link = row as Partial<LinkBlock>;
    return { id, kind: "link", title: textOf(link.title), url: textOf(link.url) };
  }
  return null;
}

function parseBlocks(value: unknown): StepBlock[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const blocks: StepBlock[] = [];
  for (const item of value) {
    const block = asBlock(item, seen);
    if (block) blocks.push(block);
  }
  return blocks;
}

/** Older steps stored a description and a shot list. Those become blocks, description first. */
export function legacyBlocks(stepId: string, text: string, shots: ShotMeta[]): StepBlock[] {
  return [
    { id: `${stepId}-text`, kind: "text", text },
    ...shots.map((shot): ShotBlock => ({
      id: `${stepId}-shot-${shot.id}`,
      kind: "shot",
      shotId: shot.id,
      caption: shot.caption,
    })),
  ];
}

export function stepBlocks(step: WalkStep): StepBlock[] {
  return Array.isArray(step.blocks) ? step.blocks : legacyBlocks(step.id, step.text, step.shots);
}

function mirrorBlocks(blocks: StepBlock[]): { text: string; shots: ShotMeta[] } {
  return {
    text: blocks
      .filter((block): block is TextBlock => block.kind === "text")
      .map((block) => block.text)
      .join("\n\n"),
    shots: blocks
      .filter((block): block is ShotBlock => block.kind === "shot")
      .map((block) => ({ id: block.shotId, caption: block.caption })),
  };
}

export function withStepBlocks(step: WalkStep, blocks: StepBlock[]): WalkStep {
  return { ...step, blocks, ...mirrorBlocks(blocks) };
}

function blockExports(block: StepBlock): boolean {
  if (block.kind === "text") return Boolean(block.text.trim());
  if (block.kind === "code") return Boolean(block.code.trim() || block.label.trim());
  if (block.kind === "shot") return Boolean(block.shotId);
  return Boolean(block.title.trim() || block.url.trim());
}

/** Blocks a reader should see, in the order they were written. */
export function exportBlocks(step: WalkStep): StepBlock[] {
  return stepBlocks(step).filter(blockExports);
}

export function stepShotMetas(step: WalkStep): ShotMeta[] {
  if (Array.isArray(step.blocks)) return mirrorBlocks(step.blocks).shots;
  return step.shots;
}

/** An http or https URL, or null. Anything else is not turned into a link. */
export function httpUrl(value: string): string | null {
  const text = value.trim();
  if (!text || text.length > 2000 || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  return url.href;
}

/** Swap a block with its neighbour. Text, code, a reference, and a screenshot all move the same way. */
export function moveBlock(blocks: StepBlock[], id: string, dir: -1 | 1): StepBlock[] {
  const index = blocks.findIndex((block) => block.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= blocks.length) return blocks;
  const copy = [...blocks];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

function asSteps(value: unknown): WalkStep[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const steps: WalkStep[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<WalkStep>;
    if (typeof row.id !== "string" || row.id.length === 0) continue;
    const id = uniqueId(row.id, seen);
    const text = textOf(row.text);
    const shots = asShots(row.shots);
    const blocks = Array.isArray(row.blocks)
      ? parseBlocks(row.blocks)
      : legacyBlocks(id, text, shots);
    steps.push({ id, ...mirrorBlocks(blocks), blocks });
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
    complete: row.complete === true,
  };
}

function asTheme(value: unknown): string {
  return typeof value === "string" && isReportTheme(value) ? value : DEFAULT_REPORT_THEME;
}

function asLogoId(value: unknown): string {
  if (typeof value !== "string") return "";
  const id = value.trim();
  if (!id || id.length > 80) return "";
  return id;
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
    theme: asTheme(row.theme),
    logoId: asLogoId(row.logoId),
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

/** Save, then tell a report writer open in this tab to reload. */
export function publishReport(report: ExamReport) {
  saveReport(report);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REPORT_EXTERNAL_EVENT));
}

/** What Send to report copies. Ticks stay on the ledger; these strings are the flag values. */
export type ReportHostSend = {
  ip: string;
  hostname: string;
  localFlagText: string;
  proofFlagText: string;
  /** Used only when a new host is appended. Ledger sends leave this unset. */
  kind?: HostReport["kind"];
};

export type SendHostResult = {
  report: ExamReport;
  /** skipped: no IP and no hostname, so the report is unchanged. */
  outcome: "added" | "updated" | "skipped";
  hostId: string;
};

function hostMatchIndex(hosts: readonly HostReport[], ip: string, hostname: string): number {
  if (ip) {
    const byIp = hosts.findIndex((host) => host.ip.trim() === ip);
    if (byIp !== -1) return byIp;
  }
  if (!hostname) return -1;
  const needle = hostname.toLowerCase();
  return hosts.findIndex((host) => {
    if (host.hostname.trim().toLowerCase() !== needle) return false;
    const hostIp = host.ip.trim();
    return !ip || !hostIp || hostIp === ip;
  });
}

function unusedHostId(hosts: readonly { id: string }[], requested: string): string {
  const seen = new Set(hosts.map((host) => host.id));
  const base = requested.trim() || "ledger-host";
  if (!seen.has(base)) return base;
  let n = 2;
  while (seen.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/**
 * Copy one ledger or tracker host into the exam report, matched by IP or hostname.
 *
 * Ledger ticks (flagLocal / flagProof) are not stored on the report and do not
 * clear a flag. localFlag and proofFlag receive localFlagText and proofFlagText.
 * A non-empty hostname, IP, or flag string replaces that field. An empty one does
 * not, so a send cannot blank a value already written. Steps, screenshots,
 * enumeration, foothold, privesc, vulnerability text, OS, REACHED, Complete, and
 * kind stay as they are. A host with no matching IP or hostname is appended.
 */
export function sendHostToReport(
  report: ExamReport,
  source: ReportHostSend,
  id: string,
): SendHostResult {
  const ip = source.ip.trim();
  const hostname = source.hostname.trim();
  if (!ip && !hostname) return { report, outcome: "skipped", hostId: "" };
  const localFlag = source.localFlagText.trim();
  const proofFlag = source.proofFlagText.trim();
  const index = hostMatchIndex(report.hosts, ip, hostname);
  if (index === -1) {
    const hostId = unusedHostId(report.hosts, id);
    const host = hostTemplate(source.kind === "ad" ? "ad" : "standalone", hostId);
    host.ip = ip;
    host.hostname = hostname;
    host.localFlag = localFlag;
    host.proofFlag = proofFlag;
    return { report: { ...report, hosts: [...report.hosts, host] }, outcome: "added", hostId };
  }
  const current = report.hosts[index];
  const next: HostReport = {
    ...current,
    ip: ip || current.ip,
    hostname: hostname || current.hostname,
    localFlag: localFlag || current.localFlag,
    proofFlag: proofFlag || current.proofFlag,
  };
  const hosts = report.hosts.map((host, item) => (item === index ? next : host));
  return { report: { ...report, hosts }, outcome: "updated", hostId: current.id };
}

function stepWriteup(step: WalkStep): boolean {
  return exportBlocks(step).some(
    (block) =>
      (block.kind === "text" && Boolean(block.text.trim())) ||
      (block.kind === "code" && Boolean(block.code.trim() || block.label.trim())),
  );
}

function phaseWritten(intro: string, steps: WalkStep[]): boolean {
  return Boolean(intro.trim() || steps.some(stepWriteup));
}

/** Summary text or any step a reader would see, including a screenshot or a link. */
export function phaseHasContent(intro: string, steps: WalkStep[]): boolean {
  return Boolean(intro.trim() || steps.some((step) => exportBlocks(step).length > 0));
}

export function privescPlaceholder(host: HostReport): string {
  if (phaseHasContent(host.privesc, host.privescSteps)) return "";
  return effectiveAccess(host) === "full"
    ? "Not recorded."
    : "Privilege escalation was not reached.";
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
  return [
    ...steps,
    withStepBlocks({ id, text: "", shots: [] }, [{ id: `${id}-text`, kind: "text", text: "" }]),
  ];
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

export function isPhaseKey(value: string): value is PhaseKey {
  return value === "enumeration" || value === "foothold" || value === "privesc";
}

/** A block lands on an existing step, or on a new step when `create` is set. */
export type BlockDestination = {
  phase: PhaseKey;
  stepId: string;
  create?: boolean;
};

function withUniqueBlockId(blocks: readonly StepBlock[], block: StepBlock): StepBlock {
  const id = uniqueId(block.id, new Set(blocks.map((item) => item.id)));
  return id === block.id ? block : { ...block, id };
}

function withUniqueStepId(steps: readonly WalkStep[], step: WalkStep): WalkStep {
  const id = uniqueId(step.id, new Set(steps.map((item) => item.id)));
  return id === step.id ? step : { ...step, id };
}

/** Append `block` to `stepId`, or add a step when `create` is set. Null when that step is missing. */
function placeBlock(
  steps: readonly WalkStep[],
  stepId: string,
  block: StepBlock,
  create: boolean,
): WalkStep[] | null {
  const index = steps.findIndex((step) => step.id === stepId);
  if (index < 0 || create) {
    if (index < 0 && !create) return null;
    const id = uniqueId(stepId, new Set(steps.map((step) => step.id)));
    const placed = withUniqueBlockId([], block);
    return [...steps, withStepBlocks({ id, text: "", shots: [] }, [placed])];
  }
  const step = steps[index];
  const blocks = stepBlocks(step);
  const placed = withUniqueBlockId(blocks, block);
  return steps.map((item, itemIndex) =>
    itemIndex === index ? withStepBlocks(step, [...blocks, placed]) : item,
  );
}

/**
 * Move one block onto another step in this host, appended at the end of that step.
 * The same host comes back when the block is missing, the destination step is missing,
 * or the block is already in that step. A new step is added only when `create` is set.
 * Text, code, the reference, and the screenshot are kept. A colliding block id is suffixed.
 */
export function moveBlockToStep(
  host: HostReport,
  from: { phase: PhaseKey; stepId: string },
  blockId: string,
  to: BlockDestination,
): HostReport {
  if (from.phase === to.phase && from.stepId === to.stepId && !to.create) return host;
  const sourceSteps = phaseSteps(host, from.phase);
  const sourceIndex = sourceSteps.findIndex((step) => step.id === from.stepId);
  if (sourceIndex < 0) return host;
  const sourceBlocks = stepBlocks(sourceSteps[sourceIndex]);
  const block = sourceBlocks.find((item) => item.id === blockId);
  if (!block) return host;
  const sourceUpdated = withStepBlocks(
    sourceSteps[sourceIndex],
    sourceBlocks.filter((item) => item.id !== blockId),
  );
  if (from.phase === to.phase) {
    const edited = sourceSteps.map((step, index) => (index === sourceIndex ? sourceUpdated : step));
    const placed = placeBlock(edited, to.stepId, block, Boolean(to.create));
    if (!placed) return host;
    return withPhaseSteps(host, from.phase, placed);
  }
  const placed = placeBlock(phaseSteps(host, to.phase), to.stepId, block, Boolean(to.create));
  if (!placed) return host;
  const nextSource = sourceSteps.map((step, index) =>
    index === sourceIndex ? sourceUpdated : step,
  );
  return withPhaseSteps(withPhaseSteps(host, from.phase, nextSource), to.phase, placed);
}

/**
 * Move one whole step onto the end of another phase.
 * The same host comes back when the step is missing or already in that phase.
 * Blocks stay in order. A colliding step id is suffixed.
 */
export function moveStepToPhase(
  host: HostReport,
  fromPhase: PhaseKey,
  stepId: string,
  toPhase: PhaseKey,
): HostReport {
  if (fromPhase === toPhase) return host;
  const source = phaseSteps(host, fromPhase);
  const index = source.findIndex((step) => step.id === stepId);
  if (index < 0) return host;
  const dest = phaseSteps(host, toPhase);
  const moved = withUniqueStepId(dest, source[index]);
  return withPhaseSteps(
    withPhaseSteps(
      host,
      fromPhase,
      source.filter((step) => step.id !== stepId),
    ),
    toPhase,
    [...dest, moved],
  );
}

/** Swap a screenshot with its neighbour. The same array comes back at either end. */
export function moveShots(shots: ShotMeta[], id: string, dir: -1 | 1): ShotMeta[] {
  const index = shots.findIndex((shot) => shot.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= shots.length) return shots;
  const copy = [...shots];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

/** Move a step screenshot among the other screenshots in that step. Text and code stay put. */
export function moveShotBlock(blocks: StepBlock[], shotId: string, dir: -1 | 1): StepBlock[] {
  const indexes: number[] = [];
  blocks.forEach((block, index) => {
    if (block.kind === "shot") indexes.push(index);
  });
  const pos = blocks.findIndex((block) => block.kind === "shot" && block.shotId === shotId);
  const at = indexes.indexOf(pos);
  const nextAt = at + dir;
  if (at < 0 || nextAt < 0 || nextAt >= indexes.length) return blocks;
  const copy = [...blocks];
  const from = indexes[at];
  const to = indexes[nextAt];
  [copy[from], copy[to]] = [copy[to], copy[from]];
  return copy;
}

/** Steps that have something to read. Blank rows stay in the editor only. */
export function stepsForExport(steps: WalkStep[]): WalkStep[] {
  return steps.filter((step) => exportBlocks(step).length > 0);
}

export type NumberedShot = { id: string; caption: string; figure: number };

/** Figure label, separate from the caption the user typed. */
export function figureCaption(figure: number, caption: string, missing = false): string {
  const text = caption.trim() || "Proof screenshot.";
  const note = missing ? " File missing." : "";
  return `Figure ${figure} \u2014 ${text}${note}`;
}

/**
 * Every screenshot in export order: started standalones, then started AD hosts.
 * Inside a host: enumeration, initial access, privilege escalation, then proof shots.
 * The number is derived. It is not stored on the shot.
 */
export function reportFigures(report: ExamReport): NumberedShot[] {
  const list: NumberedShot[] = [];
  const seen = new Set<string>();
  const started = report.hosts.filter(hostStarted);
  const ordered = [
    ...started.filter((host) => host.kind === "standalone"),
    ...started.filter((host) => host.kind === "ad"),
  ];
  function push(id: string, caption: string) {
    if (!id || seen.has(id)) return;
    seen.add(id);
    list.push({ id, caption, figure: list.length + 1 });
  }
  for (const host of ordered) {
    const phases = [host.enumerationSteps, host.footholdSteps, host.privescSteps];
    for (const steps of phases) {
      for (const step of stepsForExport(steps)) {
        for (const block of exportBlocks(step)) {
          if (block.kind === "shot") push(block.shotId, block.caption);
        }
      }
    }
    for (const shot of host.shots) push(shot.id, shot.caption);
  }
  return list;
}

export function figureMap(report: ExamReport): Map<string, number> {
  return new Map(reportFigures(report).map((shot) => [shot.id, shot.figure]));
}

/** Step screenshots in reading order, then the host-level proof list. */
export function hostShotList(host: HostReport): ShotMeta[] {
  return [
    ...host.enumerationSteps.flatMap(stepShotMetas),
    ...host.footholdSteps.flatMap(stepShotMetas),
    ...host.privescSteps.flatMap(stepShotMetas),
    ...host.shots,
  ];
}

export type FlagRow = {
  host: string;
  ip: string;
  type: string;
  local: string;
  proof: string;
};

/** Started hosts, in report order. Empty flags stay visible as Not obtained. */
export function flagRows(report: ExamReport): FlagRow[] {
  return report.hosts.filter(hostStarted).map((host) => ({
    host: hostLabel(host, hostKindIndex(report.hosts, host)),
    ip: host.ip.trim() || "—",
    type: host.kind === "ad" ? "Active Directory" : "Standalone",
    local: host.localFlag.trim() || "Not obtained",
    proof: host.proofFlag.trim() || "Not obtained",
  }));
}

export type ReportReference = { host: string; title: string; url: string };

/** http(s) links from steps, in the order the report is read. */
export function reportReferences(report: ExamReport): ReportReference[] {
  const refs: ReportReference[] = [];
  for (const host of report.hosts.filter(hostStarted)) {
    const name = hostLabel(host, hostKindIndex(report.hosts, host));
    const steps = [...host.enumerationSteps, ...host.footholdSteps, ...host.privescSteps];
    for (const step of steps) {
      for (const block of exportBlocks(step)) {
        if (block.kind !== "link") continue;
        const url = httpUrl(block.url);
        if (!url) continue;
        refs.push({ host: name, title: block.title.trim() || url, url });
      }
    }
  }
  return refs;
}

function mapShotCaption(shots: ShotMeta[], shotId: string, caption: string): ShotMeta[] {
  return shots.map((shot) => (shot.id === shotId ? { ...shot, caption } : shot));
}

function withoutShot(shots: ShotMeta[], shotId: string): ShotMeta[] {
  return shots.filter((shot) => shot.id !== shotId);
}

function mapStepShots(steps: WalkStep[], shotId: string, caption: string): WalkStep[] {
  return steps.map((step) => {
    const blocks = Array.isArray(step.blocks)
      ? step.blocks.map((block) =>
          block.kind === "shot" && block.shotId === shotId ? { ...block, caption } : block,
        )
      : step.blocks;
    return {
      ...step,
      shots: mapShotCaption(step.shots, shotId, caption),
      blocks,
    };
  });
}

function stripStepShots(steps: WalkStep[], shotId: string): WalkStep[] {
  return steps.map((step) => {
    const blocks = Array.isArray(step.blocks)
      ? step.blocks.filter((block) => block.kind !== "shot" || block.shotId !== shotId)
      : step.blocks;
    const next = { ...step, shots: withoutShot(step.shots, shotId), blocks };
    return Array.isArray(blocks) ? withStepBlocks(next, blocks) : next;
  });
}

/** Attach a screenshot. If the step is already gone, it stays on the host proof list. */
export function addShotMeta(host: HostReport, target: ShotTarget, shot: ShotMeta): HostReport {
  if (target.where === "step") {
    const steps = phaseSteps(host, target.phase);
    if (steps.some((step) => step.id === target.stepId)) {
      return withPhaseSteps(
        host,
        target.phase,
        steps.map((step) => {
          if (step.id !== target.stepId) return step;
          const block: ShotBlock = {
            id: shot.id,
            kind: "shot",
            shotId: shot.id,
            caption: shot.caption,
          };
          if (!Array.isArray(step.blocks)) return { ...step, shots: [...step.shots, shot] };
          return withStepBlocks(step, [...step.blocks, block]);
        }),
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

export function removeHost(hosts: HostReport[], id: string): HostReport[] {
  if (!hosts.some((host) => host.id === id)) return hosts;
  return hosts.filter((host) => host.id !== id);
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
