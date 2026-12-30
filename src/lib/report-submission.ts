/**
 * Report polish helpers: the live flag checklist, report word and screenshot
 * counts, and the manifest for the submission ZIP. Pure functions only.
 */

import {
  AD_FLAG_MAX,
  AD_MACHINES,
  EXAM_FLAG_MAX,
  STANDALONE_FLAG_MAX,
  countExamFlags,
  examFlagBadge,
  type ExamFlagTracker,
} from "./exam-flags.ts";
import {
  hostShotList,
  reportFigures,
  stepBlocks,
  type ExamReport,
  type HostReport,
  type WalkStep,
} from "./report-model.ts";

export type FlagChecklistItem = {
  id: string;
  group: "standalone" | "ad";
  /** e.g. "Standalone 1" or "AD · DC". */
  host: string;
  /** "local.txt" or "proof.txt". */
  flag: "local.txt" | "proof.txt";
  /** Hostname or IP typed in the tracker, if any. */
  note: string;
  captured: boolean;
};

export type FlagChecklist = {
  items: FlagChecklistItem[];
  captured: number;
  required: number;
  standaloneCaptured: number;
  standaloneRequired: number;
  adCaptured: number;
  adRequired: number;
  /** Same text as the Exam Flag Tracker badge, e.g. "3 / 9 flags". */
  badge: string;
  complete: boolean;
};

/** The nine required exam flags, each marked captured or not, from the Exam Flag Tracker. */
export function flagChecklist(tracker: ExamFlagTracker): FlagChecklist {
  const items: FlagChecklistItem[] = [];
  tracker.standalones.forEach((row, index) => {
    const host = `Standalone ${index + 1}`;
    items.push({
      id: `standalone-${index + 1}-local`,
      group: "standalone",
      host,
      flag: "local.txt",
      note: row.note,
      captured: row.local,
    });
    items.push({
      id: `standalone-${index + 1}-proof`,
      group: "standalone",
      host,
      flag: "proof.txt",
      note: row.note,
      captured: row.proof,
    });
  });
  for (const machine of AD_MACHINES) {
    const row = tracker.ad.find((item) => item.id === machine.id);
    items.push({
      id: `ad-${machine.id}-proof`,
      group: "ad",
      host: `AD · ${machine.label}`,
      flag: "proof.txt",
      note: row?.note ?? "",
      captured: row?.proof ?? false,
    });
  }
  const counts = countExamFlags(tracker);
  return {
    items,
    captured: counts.total,
    required: EXAM_FLAG_MAX,
    standaloneCaptured: counts.standalone,
    standaloneRequired: STANDALONE_FLAG_MAX,
    adCaptured: counts.ad,
    adRequired: AD_FLAG_MAX,
    badge: examFlagBadge(tracker),
    complete: counts.total >= EXAM_FLAG_MAX,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function stepTexts(steps: WalkStep[]): string[] {
  const out: string[] = [];
  for (const step of steps) {
    for (const block of stepBlocks(step)) {
      if (block.kind === "text") out.push(block.text);
      else if (block.kind === "code") out.push(block.label, block.code);
      else if (block.kind === "shot") out.push(block.caption);
      else out.push(block.title);
    }
  }
  return out;
}

function hostTexts(host: HostReport): string[] {
  return [
    host.hostname,
    host.ip,
    host.os,
    host.localFlag,
    host.proofFlag,
    host.enumeration,
    host.foothold,
    host.privesc,
    host.fix,
    host.vulnName,
    host.vulnExplanation,
    host.severity,
    host.exploitUrl,
    host.exploitCode,
    host.exploitChanges,
    ...stepTexts(host.enumerationSteps),
    ...stepTexts(host.footholdSteps),
    ...stepTexts(host.privescSteps),
    ...host.shots.map((shot) => shot.caption),
  ];
}

export type ReportCounts = {
  words: number;
  /** Unique screenshots attached to the hosts. */
  screenshots: number;
  /** Screenshots whose image is stored in this browser. Null until screenshots have loaded. */
  screenshotsLoaded: number | null;
};

/** Word count of everything typed into the report, and the screenshot count. */
export function reportCounts(
  report: ExamReport,
  loadedShotIds?: ReadonlySet<string>,
): ReportCounts {
  const texts = [
    report.name,
    report.osid,
    report.email,
    report.intro,
    report.summary,
    report.recommendations,
    report.domain,
    report.adUser,
    report.adNarrative,
    report.methodologies,
    report.pocAppendix,
    ...report.hosts.flatMap(hostTexts),
  ];
  let words = 0;
  for (const text of texts) words += countWords(text);
  const ids = new Set<string>();
  for (const host of report.hosts) {
    for (const shot of hostShotList(host)) if (shot.id) ids.add(shot.id);
  }
  let screenshotsLoaded: number | null = null;
  if (loadedShotIds) {
    screenshotsLoaded = 0;
    for (const id of ids) if (loadedShotIds.has(id)) screenshotsLoaded += 1;
  }
  return { words, screenshots: ids.size, screenshotsLoaded };
}

export type SubmissionShot = {
  id: string;
  /** Figure number in the exported report, or 0 when the shot is not exported. */
  figure: number;
  caption: string;
  /** File name inside the ZIP. */
  path: string;
  present: boolean;
};

export type SubmissionManifest = {
  base: string;
  zipName: string;
  reportFiles: string[];
  shots: SubmissionShot[];
  includedShots: number;
  missingShots: number;
  /** True when the report has no screenshots at all. */
  empty: boolean;
  note: string;
};

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/**
 * Plan the submission ZIP: the PDF, HTML and Markdown exports plus each proof
 * screenshot as screenshots/figure-NN[-caption].jpg. loadedShotIds is the set of
 * screenshot ids whose image is available; a listed shot without an image is
 * reported as missing and left out.
 */
export function submissionManifest(
  report: ExamReport,
  base: string,
  loadedShotIds: ReadonlySet<string>,
): SubmissionManifest {
  const safeBase = base.replace(/[^A-Za-z0-9._-]/g, "") || "OSCP-OS-XXXXX-Exam-Report";
  const figures = new Map(reportFigures(report).map((shot) => [shot.id, shot.figure]));
  const ordered: { id: string; caption: string }[] = [];
  const seen = new Set<string>();
  for (const shot of reportFigures(report)) {
    seen.add(shot.id);
    ordered.push({ id: shot.id, caption: shot.caption });
  }
  // Screenshots on hosts that are not exported still belong to the report.
  for (const host of report.hosts) {
    for (const shot of hostShotList(host)) {
      if (!shot.id || seen.has(shot.id)) continue;
      seen.add(shot.id);
      ordered.push({ id: shot.id, caption: shot.caption });
    }
  }
  const used = new Set<string>();
  const shots: SubmissionShot[] = ordered.map((shot, index) => {
    const figure = figures.get(shot.id) ?? 0;
    const number = String(figure || index + 1).padStart(2, "0");
    const caption = slug(shot.caption);
    let path = `screenshots/${figure ? "figure" : "screenshot"}-${number}${caption ? `-${caption}` : ""}.jpg`;
    let n = 2;
    while (used.has(path)) {
      path = `screenshots/${figure ? "figure" : "screenshot"}-${number}${caption ? `-${caption}` : ""}-${n}.jpg`;
      n += 1;
    }
    used.add(path);
    return {
      id: shot.id,
      figure,
      caption: shot.caption,
      path,
      present: loadedShotIds.has(shot.id),
    };
  });
  const includedShots = shots.filter((shot) => shot.present).length;
  const missingShots = shots.length - includedShots;
  const empty = shots.length === 0;
  let note: string;
  if (empty) {
    note = "No screenshots yet. The ZIP will hold the PDF, HTML and Markdown report only.";
  } else if (missingShots > 0) {
    note = `${includedShots} of ${shots.length} screenshots will be included. ${missingShots} listed screenshot${missingShots === 1 ? " has" : "s have"} no saved image.`;
  } else {
    note = `All ${includedShots} screenshot${includedShots === 1 ? "" : "s"} will be included with the report.`;
  }
  return {
    base: safeBase,
    zipName: `${safeBase}-submission.zip`,
    reportFiles: [`${safeBase}.pdf`, `${safeBase}.html`, `${safeBase}.md`],
    shots,
    includedShots,
    missingShots,
    empty,
    note,
  };
}

/** Text of the README.txt placed in the ZIP, listing what is inside. */
export function submissionReadme(manifest: SubmissionManifest): string {
  const lines = [
    "OSCP exam report submission bundle",
    "",
    "Report files:",
    ...manifest.reportFiles.map((name) => `  ${name}`),
    "",
  ];
  if (manifest.empty) {
    lines.push("Screenshots: none yet. No screenshots were attached to the report.");
  } else {
    lines.push(`Screenshots (${manifest.includedShots}):`);
    for (const shot of manifest.shots) {
      if (shot.present) lines.push(`  ${shot.path}`);
    }
    if (manifest.missingShots > 0) {
      lines.push(
        `  (${manifest.missingShots} listed screenshot(s) had no saved image and are not included)`,
      );
    }
  }
  lines.push(
    "",
    "OffSec asks for the PDF inside a .7z archive with no password. Use the PDF in this ZIP for that.",
    "",
  );
  return lines.join("\n");
}
