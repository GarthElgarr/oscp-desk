/**
 * Full desk backup. Version 2 writes every user-authored browser store.
 * Older card-edit files still restore, and a newer file restores every
 * section this desk still understands.
 */

import {
  BACKUP_KIND,
  CARD_EDITS_KEY,
  backupFilename,
  getCardEdits,
  parseBackup,
  parseStoredEdits,
  persistEdits,
  replaceCardEdits,
  sanitizeEdits,
  type CardEdits,
  type StorageLike,
} from "./card-edits.ts";
import {
  COMMAND_EDITS_KEY,
  getCommandEdits,
  importCommandEdits,
  parseCommandEdits,
  serialiseCommandEdits,
  type CommandEditsDocument,
} from "./command-edits.ts";
import {
  CARD_LAYOUT_KEY,
  getCardLayout,
  importCardLayout,
  layoutHasAny,
  parseCardLayout,
  reloadCardLayout,
  serialiseCardLayout,
  type CardLayoutDocument,
} from "./card-layout.ts";
import {
  CUSTOM_CARDS_KEY,
  getCustomCards,
  importCustomCards,
  parseCustomCards,
  serialiseCustomCards,
  type CustomCardsDocument,
} from "./custom-cards.ts";
import { reloadGlobals } from "./desk-globals.ts";
import {
  emptyPreferences,
  parsePreferences,
  preferenceFields,
  preferencesHaveAny,
  readPreferences,
  writePreferences,
  type DeskPreferences,
} from "./desk-prefs.ts";
import {
  emptyTicks,
  parseDeskTicks,
  readDeskTicks,
  tickFields,
  ticksHaveAny,
  writeDeskTicks,
  type DeskTicks,
} from "./desk-ticks.ts";
import {
  emptyExamFlags,
  examFlagsHaveAny,
  parseExamFlags,
  readExamFlags,
  reloadExamFlags,
  writeExamFlags,
  type ExamFlagTracker,
} from "./exam-flags.ts";
import {
  emptyExamTimeline,
  readExamTimeline,
  reloadExamTimeline,
  timelineHasAny,
  writeExamTimeline,
  parseExamTimeline,
  type ExamTimeline,
} from "./exam-timeline.ts";
import {
  coverageDismissalsHaveAny,
  emptyCoverageDismissals,
  parseCoverageDismissals,
  readCoverageDismissals,
  reloadCoverageDismissals,
  writeCoverageDismissals,
  type CoverageDismissals,
} from "./coverage-dismiss.ts";
import { reloadExam } from "./exam-lock.ts";
import {
  WORKSPACE_EVENT,
  restoreWorkspacesFromBackup,
  snapshotWorkspaces,
  workspacesHaveAny,
  type WorkspaceDoc,
} from "./workspaces.ts";
import { dropWorkspaceRuns } from "./workspace-runs.ts";
import { LOOT_STORE_KEY, getLoot, parseStoredLoot, reloadLoot, replaceLoot, type LootItem } from "./loot.ts";
import { reloadMatrixColor } from "./matrix-color.ts";
import { NOTES_STORE_KEY, getNotes, migrateNotes, reloadNotes, replaceNotes, type BoxNote } from "./notes.ts";
import {
  REPORT_EXTERNAL_EVENT,
  REPORT_STORE_KEY,
  migrateReport,
  parseReport,
  type ExamReport,
} from "./report-model.ts";

export const DESK_BACKUP_APP = "oscp-desk";
export const DESK_BACKUP_SCHEMA = 2;
export const DESK_BACKUP_EVENT = "oscp-desk-backup-restored";

const MAX_BACKUP_CHARS = 32_000_000;
const MAX_NOTES = 500;
const MAX_NOTE_CHARS = 200_000;

export type DeskBackupSection =
  | "cardEdits"
  | "customCards"
  | "cardLayout"
  | "commandEdits"
  | "notes"
  | "loot"
  | "report"
  | "ticks"
  | "preferences"
  | "examFlags"
  | "examTimeline"
  | "workspaces";
  | "coverageDismissals";

export type DeskBackupV2 = {
  schemaVersion: number;
  app: typeof DESK_BACKUP_APP;
  exportedAt: string;
  cardEdits?: CardEdits;
  customCards?: CustomCardsDocument;
  cardLayout?: CardLayoutDocument;
  commandEdits?: CommandEditsDocument;
  notes?: BoxNote[];
  loot?: LootItem[];
  report?: ExamReport | null;
  ticks?: DeskTicks;
  preferences?: DeskPreferences;
  examFlags?: ExamFlagTracker;
  examTimeline?: ExamTimeline;
  workspaces?: WorkspaceDoc;
  coverageDismissals?: CoverageDismissals;
};

export type DeskBackupExport = {
  filename: string;
  json: string;
  backup: DeskBackupV2;
  included: DeskBackupSection[];
};

export type DeskBackupImport =
  | {
      ok: true;
      restored: DeskBackupSection[];
      skipped: DeskBackupSection[];
      legacy: boolean;
    }
  | { ok: false; error: string };

const SECTION_LABEL: Record<DeskBackupSection, string> = {
  cardEdits: "card edits",
  customCards: "custom cards",
  cardLayout: "card layout",
  commandEdits: "command edits",
  notes: "notes",
  loot: "loot",
  report: "report",
  ticks: "ticks",
  preferences: "preferences",
  examFlags: "exam flags",
  examTimeline: "exam time tracker",
  workspaces: "workspaces",
  coverageDismissals: "coverage dismissals",
};

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function labels(sections: DeskBackupSection[]): string[] {
  return sections.map((section) => SECTION_LABEL[section]);
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(storage: StorageLike, key: string): unknown {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseNotesSection(value: unknown): BoxNote[] | null {
  if (!Array.isArray(value)) return null;
  const notes = migrateNotes(value);
  if (notes.length > MAX_NOTES) return notes.slice(0, MAX_NOTES);
  for (const note of notes) {
    if (note.title.length > MAX_NOTE_CHARS || note.body.length > MAX_NOTE_CHARS) return null;
  }
  return notes;
}

function parseLootSection(value: unknown): LootItem[] | null {
  if (!Array.isArray(value)) return null;
  return parseStoredLoot(value);
}

function parseReportSection(value: unknown): ExamReport | null | undefined {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value === "string") return parseReport(value);
  return migrateReport(value);
}

function parseLayoutSection(value: unknown): CardLayoutDocument | null {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const row = parsed as { hidden?: unknown; cardOrder?: unknown; sectionOrder?: unknown; colors?: unknown };
  if (row.hidden !== undefined && !Array.isArray(row.hidden)) return null;
  if (row.cardOrder !== undefined && (!row.cardOrder || typeof row.cardOrder !== "object" || Array.isArray(row.cardOrder))) {
    return null;
  }
  if (row.sectionOrder !== undefined && !Array.isArray(row.sectionOrder)) return null;
  if (row.colors !== undefined && (!row.colors || typeof row.colors !== "object" || Array.isArray(row.colors))) {
    return null;
  }
  return parseCardLayout(JSON.stringify(parsed));
}

function parseCustomSection(value: unknown): CustomCardsDocument | null {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const row = parsed as { cards?: unknown; checks?: unknown };
  if (row.cards !== undefined && !Array.isArray(row.cards)) return null;
  if (row.checks !== undefined && (!row.checks || typeof row.checks !== "object" || Array.isArray(row.checks))) {
    return null;
  }
  return parseCustomCards(JSON.stringify(parsed));
}

function parseCommandSection(value: unknown): CommandEditsDocument | null {
  if (typeof value === "string") return parseCommandEdits(value);
  if (!value || typeof value !== "object") return null;
  return parseCommandEdits(JSON.stringify(value));
}

function parseCardSection(value: unknown): CardEdits | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return sanitizeEdits(value as CardEdits);
}

function isLegacyBackup(row: Record<string, unknown>): boolean {
  if (typeof row.schemaVersion === "number" && row.schemaVersion >= 2) return false;
  if (row.kind === BACKUP_KIND) return true;
  if (row.format === 1 && row.cards && typeof row.cards === "object") return true;
  if (row.version === 1 && row.cards && typeof row.cards === "object" && row.cardEdits === undefined) return true;
  return false;
}

function currentReport(storage: StorageLike): ExamReport | null {
  return parseReport(storage.getItem(REPORT_STORE_KEY));
}

function currentNotes(storage: StorageLike): BoxNote[] {
  return migrateNotes(readJson(storage, NOTES_STORE_KEY) ?? []);
}

function currentLoot(storage: StorageLike): LootItem[] {
  return parseStoredLoot(readJson(storage, LOOT_STORE_KEY) ?? []);
}

function includedSections(backup: DeskBackupV2): DeskBackupSection[] {
  const included: DeskBackupSection[] = [];
  if (backup.cardEdits && Object.keys(backup.cardEdits).length > 0) included.push("cardEdits");
  if (backup.customCards && (backup.customCards.cards.length > 0 || Object.keys(backup.customCards.checks).length > 0)) {
    included.push("customCards");
  }
  if (backup.cardLayout && layoutHasAny(backup.cardLayout)) included.push("cardLayout");
  if (
    backup.commandEdits &&
    (Object.keys(backup.commandEdits.overrides).length > 0 || backup.commandEdits.tunnelSteps.length > 0)
  ) {
    included.push("commandEdits");
  }
  if (backup.notes && backup.notes.length > 0) included.push("notes");
  if (backup.loot && backup.loot.length > 0) included.push("loot");
  if (backup.report) included.push("report");
  if (backup.ticks && ticksHaveAny(backup.ticks)) included.push("ticks");
  if (backup.preferences && preferencesHaveAny(backup.preferences)) included.push("preferences");
  if (backup.examFlags && examFlagsHaveAny(backup.examFlags)) included.push("examFlags");
  if (backup.examTimeline && timelineHasAny(backup.examTimeline)) included.push("examTimeline");
  if (backup.workspaces && workspacesHaveAny(backup.workspaces)) included.push("workspaces");
  if (backup.coverageDismissals && coverageDismissalsHaveAny(backup.coverageDismissals)) {
    included.push("coverageDismissals");
  }
  return included;
}

export function buildDeskBackup(storage: StorageLike, when: Date): DeskBackupExport {
  const live = typeof window !== "undefined";
  const cardEdits = live ? getCardEdits() : parseStoredEdits(storage.getItem(CARD_EDITS_KEY));
  const customCards = live ? getCustomCards() : parseCustomCards(storage.getItem(CUSTOM_CARDS_KEY));
  const cardLayout = live ? getCardLayout() : parseCardLayout(storage.getItem(CARD_LAYOUT_KEY));
  const commandEdits = live
    ? getCommandEdits()
    : (parseCommandEdits(storage.getItem(COMMAND_EDITS_KEY) ?? "") ?? {
        version: 1 as const,
        overrides: {},
        tunnelSteps: [],
      });
  const notes = live ? getNotes() : currentNotes(storage);
  const loot = live ? getLoot() : currentLoot(storage);
  const report = currentReport(storage);
  const ticks = readDeskTicks(storage);
  const preferences = readPreferences(storage);
  const examFlags = readExamFlags(storage);
  const examTimeline = readExamTimeline(storage);
  const workspaces = snapshotWorkspaces(storage);
  const coverageDismissals = readCoverageDismissals(storage);
  const backup: DeskBackupV2 = {
    schemaVersion: DESK_BACKUP_SCHEMA,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardEdits,
    customCards,
    cardLayout,
    commandEdits,
    notes,
    loot,
    report,
    ticks,
    preferences,
    examFlags,
    examTimeline,
    workspaces,
    coverageDismissals,
  };
  return {
    filename: backupFilename(when),
    json: JSON.stringify(backup, null, 2),
    backup,
    included: includedSections(backup),
  };
}

function notifyLiveStores(restored: DeskBackupSection[]) {
  if (typeof window === "undefined") return;
  if (restored.includes("notes")) reloadNotes();
  if (restored.includes("loot")) reloadLoot();
  if (restored.includes("cardLayout")) reloadCardLayout();
  if (restored.includes("preferences")) {
    reloadGlobals();
    reloadMatrixColor();
    reloadExam();
  }
  if (restored.includes("examFlags")) reloadExamFlags();
  if (restored.includes("examTimeline")) reloadExamTimeline();
  if (restored.includes("coverageDismissals")) reloadCoverageDismissals();
  if (restored.includes("report")) {
    window.dispatchEvent(new Event(REPORT_EXTERNAL_EVENT));
  }
  window.dispatchEvent(new Event(DESK_BACKUP_EVENT));
  if (restored.includes("workspaces")) window.dispatchEvent(new Event(WORKSPACE_EVENT));
}

async function dropRemovedWorkspaceRuns(removed: string[]) {
  if (removed.length === 0 || typeof window === "undefined") return;
  try {
    await dropWorkspaceRuns(removed);
  } catch {
    /* saved runs for a removed workspace are hidden anyway */
  }
}

function applyLegacy(storage: StorageLike, raw: string): DeskBackupImport {
  const parsed = parseBackup(raw);
  if (!parsed.ok) return parsed;
  persistEdits(storage, parsed.backup.cards);
  replaceCardEdits(parsed.backup.cards);
  const restored: DeskBackupSection[] = ["cardEdits"];
  const stored = parsed.backup.storage;
  if (stored?.[REPORT_STORE_KEY]) {
    storage.setItem(REPORT_STORE_KEY, stored[REPORT_STORE_KEY]);
    restored.push("report");
  }
  if (stored?.[COMMAND_EDITS_KEY]) {
    storage.setItem(COMMAND_EDITS_KEY, stored[COMMAND_EDITS_KEY]);
    const imported = importCommandEdits(stored[COMMAND_EDITS_KEY]);
    if (!imported) return { ok: false, error: "That backup has command edits that are not valid." };
    restored.push("commandEdits");
  }
  notifyLiveStores(restored);
  return { ok: true, restored, skipped: [], legacy: true };
}

function applyV2(storage: StorageLike, row: Record<string, unknown>): DeskBackupImport {
  const restored: DeskBackupSection[] = [];
  const skipped: DeskBackupSection[] = [];

  if (row.cardEdits !== undefined) {
    const cards = parseCardSection(row.cardEdits);
    if (!cards) skipped.push("cardEdits");
    else {
      persistEdits(storage, cards);
      replaceCardEdits(cards);
      restored.push("cardEdits");
    }
  }

  if (row.customCards !== undefined) {
    const custom = parseCustomSection(row.customCards);
    if (!custom) skipped.push("customCards");
    else {
      storage.setItem(CUSTOM_CARDS_KEY, serialiseCustomCards(custom));
      const result = importCustomCards(custom);
      if (!result.ok) skipped.push("customCards");
      else restored.push("customCards");
    }
  }

  if (row.cardLayout !== undefined) {
    const layout = parseLayoutSection(row.cardLayout);
    if (!layout) skipped.push("cardLayout");
    else {
      storage.setItem(CARD_LAYOUT_KEY, serialiseCardLayout(layout));
      const result = importCardLayout(layout);
      if (!result.ok) skipped.push("cardLayout");
      else restored.push("cardLayout");
    }
  }

  if (row.commandEdits !== undefined) {
    const commands = parseCommandSection(row.commandEdits);
    if (!commands) skipped.push("commandEdits");
    else {
      const rawCommands = serialiseCommandEdits(commands);
      storage.setItem(COMMAND_EDITS_KEY, rawCommands);
      const imported = importCommandEdits(rawCommands);
      if (!imported) skipped.push("commandEdits");
      else restored.push("commandEdits");
    }
  }

  if (row.notes !== undefined) {
    const notes = parseNotesSection(row.notes);
    if (!notes) skipped.push("notes");
    else {
      storage.setItem(NOTES_STORE_KEY, JSON.stringify(notes));
      replaceNotes(notes);
      restored.push("notes");
    }
  }

  if (row.loot !== undefined) {
    const loot = parseLootSection(row.loot);
    if (!loot) skipped.push("loot");
    else {
      storage.setItem(LOOT_STORE_KEY, JSON.stringify(loot));
      replaceLoot(loot);
      restored.push("loot");
    }
  }

  if (row.report !== undefined) {
    const report = parseReportSection(row.report);
    if (report === undefined) skipped.push("report");
    else if (report === null) {
      storage.removeItem(REPORT_STORE_KEY);
      restored.push("report");
    } else {
      storage.setItem(REPORT_STORE_KEY, JSON.stringify(report));
      restored.push("report");
    }
  }

  if (row.ticks !== undefined) {
    const ticks = parseDeskTicks(row.ticks);
    if (!ticks) skipped.push("ticks");
    else {
      writeDeskTicks(storage, ticks, tickFields(row.ticks));
      restored.push("ticks");
    }
  }

  if (row.preferences !== undefined) {
    const prefs = parsePreferences(row.preferences);
    if (!prefs) skipped.push("preferences");
    else {
      writePreferences(storage, prefs, preferenceFields(row.preferences));
      restored.push("preferences");
    }
  }

  if (row.examFlags !== undefined) {
    const examFlags = parseExamFlags(row.examFlags);
    if (!examFlags) skipped.push("examFlags");
    else {
      writeExamFlags(storage, examFlags);
      restored.push("examFlags");
    }
  }

  if (row.examTimeline !== undefined) {
    const examTimeline = parseExamTimeline(row.examTimeline);
    if (!examTimeline) skipped.push("examTimeline");
    else {
      writeExamTimeline(storage, examTimeline);
      restored.push("examTimeline");
    }
  }

  const workspaces = restoreWorkspacesFromBackup(storage, row.workspaces);
  if (row.workspaces !== undefined && !workspaces.restored) skipped.push("workspaces");
  else restored.push("workspaces");
  void dropRemovedWorkspaceRuns(workspaces.removed);
  if (row.coverageDismissals !== undefined) {
    const coverageDismissals = parseCoverageDismissals(row.coverageDismissals);
    if (!coverageDismissals) skipped.push("coverageDismissals");
    else {
      writeCoverageDismissals(storage, coverageDismissals);
      restored.push("coverageDismissals");
    }
  }

  notifyLiveStores(restored);
  return { ok: true, restored, skipped, legacy: false };
}

export function parseDeskBackup(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw.length > MAX_BACKUP_CHARS) return { ok: false, error: "That backup is too large." };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "That file is not a desk backup." };
    }
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, error: "That file is not JSON." };
  }
}

export function importDeskBackup(raw: string, storage: StorageLike | null = browserStorage()): DeskBackupImport {
  const parsed = parseDeskBackup(raw);
  if (!parsed.ok) return parsed;
  if (!storage) return { ok: false, error: "This browser could not save the restore." };
  const row = asRecord(parsed.value);
  if (!row) return { ok: false, error: "That file is not a desk backup." };

  if (isLegacyBackup(row)) return applyLegacy(storage, raw);

  const version = row.schemaVersion;
  const looksV2 =
    (typeof version === "number" && version >= 2) ||
    row.app === DESK_BACKUP_APP ||
    row.cardEdits !== undefined ||
    row.customCards !== undefined ||
    row.cardLayout !== undefined ||
    row.notes !== undefined ||
    row.loot !== undefined ||
    row.ticks !== undefined ||
    row.examFlags !== undefined ||
    row.examTimeline !== undefined ||
    row.coverageDismissals !== undefined;
  if (!looksV2) return { ok: false, error: "That file is not a desk backup." };

  if (row.app !== undefined && row.app !== DESK_BACKUP_APP) {
    return { ok: false, error: "That file is not a desk backup." };
  }

  return applyV2(storage, row);
}

export function exportDeskBackup(when = new Date()): DeskBackupExport {
  const storage = browserStorage();
  if (!storage) {
    const empty: DeskBackupV2 = {
      schemaVersion: DESK_BACKUP_SCHEMA,
      app: DESK_BACKUP_APP,
      exportedAt: when.toISOString(),
      cardEdits: {},
      customCards: parseCustomCards(null),
      cardLayout: parseCardLayout(null),
      commandEdits: { version: 1, overrides: {}, tunnelSteps: [] },
      notes: [],
      loot: [],
      report: null,
      ticks: emptyTicks(),
      preferences: emptyPreferences(),
      examFlags: emptyExamFlags(),
      examTimeline: emptyExamTimeline(),
      coverageDismissals: emptyCoverageDismissals(),
    };
    return { filename: backupFilename(when), json: JSON.stringify(empty, null, 2), backup: empty, included: [] };
  }
  return buildDeskBackup(storage, when);
}

export function backupSavedNote(included: DeskBackupSection[]): string {
  if (included.length === 0) return "Backup downloaded. This desk had no saved edits, notes, loot, or ticks yet.";
  return `Backup downloaded. It includes ${joinAnd(labels(included))}.`;
}

export function backupRestoredNote(result: Extract<DeskBackupImport, { ok: true }>): string {
  if (result.restored.length === 0) {
    return "Backup restored. That file had no sections this desk could use, so nothing was changed.";
  }
  const restored = labels(result.restored);
  restored[0] = restored[0] ? restored[0][0]!.toUpperCase() + restored[0].slice(1) : restored[0];
  let note = `Backup restored. ${joinAnd(restored)} ${result.restored.length === 1 ? "is" : "are"} back.`;
  if (result.legacy) {
    note += " Notes, loot, custom cards, card layout, ticks, and preferences were left unchanged.";
  }
  if (result.skipped.length > 0) {
    note += ` ${joinAnd(labels(result.skipped))} could not be read and ${result.skipped.length === 1 ? "was" : "were"} left unchanged.`;
  }
  return note;
}

export function resetAllNote(): string {
  return "Methodology card edits and builder and tunnel command edits are back to factory settings. Custom tunnel steps were removed. Notes, loot, the report, custom cards, card layout, and ticks were left unchanged.";
}

export function resetConfirmNote(): string {
  return "This clears card edits and command edits. Notes, loot, the report, custom cards, card layout, and ticks stay.";
}
