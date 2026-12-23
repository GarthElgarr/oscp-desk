import {
  COMMAND_EDITS_KEY,
  exportCommandEdits,
  importCommandEdits,
  parseCommandEdits,
  resetAllCommandEdits,
  serialiseCommandEdits,
} from "./command-edits.ts";
import { REPORT_EXTERNAL_EVENT, REPORT_STORE_KEY } from "./report-model.ts";

/** Browser key for every customized methodology, cover, satellite, and AI card. */
export const CARD_EDITS_KEY = "oscp-desk-card-edits-v1";

export const BACKUP_KIND = "oscp-desk-card-backup";
export const BACKUP_FORMAT = 1;

/**
 * Other user-authored localStorage values a backup may carry.
 * The exam report holds custom steps and is included when it exists.
 * Builder and tunnel command edits, including custom tunnel steps, are always
 * written into a new backup. Older files omit that key and still restore.
 */
export const COMPANION_KEYS = [REPORT_STORE_KEY, COMMAND_EDITS_KEY] as const;

export type CompanionKey = (typeof COMPANION_KEYS)[number];

export const CARD_FIELDS = ["title", "look", "cmd", "why", "alive", "dead", "next"] as const;

export type CardField = (typeof CARD_FIELDS)[number];

export type CardText = Record<CardField, string>;

export type CardOverride = Partial<CardText>;

export type CardEdits = Record<string, CardOverride>;

export type CardDesk = "method" | "ai" | "sat";

export type CardBackup = {
  kind: typeof BACKUP_KIND;
  format: typeof BACKUP_FORMAT;
  savedAt: string;
  cards: CardEdits;
  storage?: Partial<Record<CompanionKey, string>>;
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const MAX_FIELD = 20_000;
const MAX_CARDS = 2_000;
const MAX_COMPANION = 1_500_000;
/** 200 saved commands and 40 custom tunnel steps can be several megabytes. */
const MAX_COMMAND_COMPANION = 12_000_000;
const MAX_BACKUP_CHARS = 16_000_000;
const KEY_RE = /^(method|ai|sat):[a-z0-9][a-z0-9-]{0,80}$/;

const EMPTY: CardEdits = {};
let edits: CardEdits = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

export function cardKey(desk: CardDesk, id: string): string {
  return `${desk}:${id}`;
}

export function techniqueFields(
  item: { title: string; look: string; cmd: string; alive: string; dead: string; next: string },
  why: string,
): CardText {
  return {
    title: item.title,
    look: item.look,
    cmd: item.cmd,
    why,
    alive: item.alive,
    dead: item.dead,
    next: item.next,
  };
}

export function isCardKey(key: string): boolean {
  return KEY_RE.test(key);
}

function clipField(value: string): string {
  return value.length > MAX_FIELD ? value.slice(0, MAX_FIELD) : value;
}

export function isCardEdited(override: CardOverride | undefined): boolean {
  if (!override) return false;
  return CARD_FIELDS.some((field) => typeof override[field] === "string");
}

/** Keep only fields that differ from the factory card. Null means the card is factory again. */
export function overrideFromDraft(factory: CardText, draft: CardText): CardOverride | null {
  const override: CardOverride = {};
  let changed = false;
  for (const field of CARD_FIELDS) {
    const value = clipField(typeof draft[field] === "string" ? draft[field] : "");
    if (value !== factory[field]) {
      override[field] = value;
      changed = true;
    }
  }
  return changed ? override : null;
}

export function mergeCard(factory: CardText, override: CardOverride | undefined): CardText {
  if (!override) return factory;
  const merged: CardText = { ...factory };
  for (const field of CARD_FIELDS) {
    const value = override[field];
    if (typeof value === "string") merged[field] = value;
  }
  return merged;
}

export function cardSearchText(section: string, card: CardText): string {
  return `${section} ${card.title} ${card.look} ${card.cmd} ${card.why} ${card.alive} ${card.dead} ${card.next}`;
}

/** Drop one card. The same object comes back when that card was already factory. */
export function withoutCard(edits: CardEdits, key: string): CardEdits {
  if (!edits[key]) return edits;
  const next = { ...edits };
  delete next[key];
  return next;
}

export function sanitizeEdits(value: CardEdits): CardEdits {
  const next: CardEdits = {};
  for (const [key, override] of Object.entries(value)) {
    const clean = cleanOverride(key, override);
    if (clean) next[key] = clean;
  }
  return next;
}

function cleanOverride(key: string, override: CardOverride | undefined): CardOverride | null {
  if (!isCardKey(key) || !override) return null;
  const next: CardOverride = {};
  let kept = false;
  for (const field of CARD_FIELDS) {
    const value = override[field];
    if (typeof value !== "string") continue;
    next[field] = clipField(value);
    kept = true;
  }
  return kept ? next : null;
}

/** Lenient read. A bad row is skipped so one corrupt card does not wipe the rest. */
export function parseStoredEdits(raw: string | null): CardEdits {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return sanitizeEdits(parsed as CardEdits);
  } catch {
    return {};
  }
}

/** Null means the key should be removed so an all-factory desk leaves no leftover entry. */
export function serializeEdits(edits: CardEdits): string | null {
  const clean = sanitizeEdits(edits);
  if (Object.keys(clean).length === 0) return null;
  return JSON.stringify(clean);
}

export function loadEdits(storage: StorageLike): CardEdits {
  return parseStoredEdits(storage.getItem(CARD_EDITS_KEY));
}

export function persistEdits(storage: StorageLike, next: CardEdits): void {
  const raw = serializeEdits(next);
  if (raw === null) storage.removeItem(CARD_EDITS_KEY);
  else storage.setItem(CARD_EDITS_KEY, raw);
}

export function backupFilename(when: Date): string {
  const month = String(when.getMonth() + 1).padStart(2, "0");
  const day = String(when.getDate()).padStart(2, "0");
  return `oscp-desk-backup-${when.getFullYear()}-${month}-${day}.json`;
}

export function readCompanions(storage: StorageLike): Partial<Record<CompanionKey, string>> {
  const out: Partial<Record<CompanionKey, string>> = {};
  for (const key of COMPANION_KEYS) {
    const value = storage.getItem(key);
    if (value) out[key] = value;
  }
  return out;
}

function companionMax(key: CompanionKey): number {
  return key === COMMAND_EDITS_KEY ? MAX_COMMAND_COMPANION : MAX_COMPANION;
}

export function buildBackup(
  cards: CardEdits,
  companions: Partial<Record<CompanionKey, string>>,
  when: Date,
): { filename: string; json: string; backup: CardBackup } {
  const backup: CardBackup = {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    savedAt: when.toISOString(),
    cards: sanitizeEdits(cards),
  };
  const storage: Partial<Record<CompanionKey, string>> = {};
  for (const key of COMPANION_KEYS) {
    const value = companions[key];
    if (typeof value === "string" && value.length > 0 && value.length <= companionMax(key)) {
      storage[key] = value;
    }
  }
  if (Object.keys(storage).length > 0) backup.storage = storage;
  return { filename: backupFilename(when), json: JSON.stringify(backup, null, 2), backup };
}

export type BackupResult = { ok: true; backup: CardBackup } | { ok: false; error: string };

export function parseBackup(raw: string): BackupResult {
  if (raw.length > MAX_BACKUP_CHARS) return { ok: false, error: "That backup is too large." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file is not JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "That file is not a desk backup." };
  }
  const row = parsed as Partial<CardBackup> & { storage?: unknown; cards?: unknown };
  if (row.kind !== BACKUP_KIND) return { ok: false, error: "That file is not a desk backup." };
  if (row.format !== BACKUP_FORMAT) {
    return { ok: false, error: "That backup is from a different version." };
  }
  const savedAt = row.savedAt;
  if (typeof savedAt !== "string" || savedAt.length > 40 || Number.isNaN(Date.parse(savedAt))) {
    return { ok: false, error: "That backup has no save time." };
  }
  if (!row.cards || typeof row.cards !== "object" || Array.isArray(row.cards)) {
    return { ok: false, error: "That backup has no card edits." };
  }
  const entries = Object.entries(row.cards as Record<string, unknown>);
  if (entries.length > MAX_CARDS) return { ok: false, error: "That backup has too many cards." };
  const cards: CardEdits = {};
  for (const [key, value] of entries) {
    if (!isCardKey(key)) return { ok: false, error: "A card edit in that file is not valid." };
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "A card edit in that file is not valid." };
    }
    const override: CardOverride = {};
    let kept = false;
    for (const field of Object.keys(value as object)) {
      if (!CARD_FIELDS.includes(field as CardField)) {
        return { ok: false, error: "A card edit in that file is not valid." };
      }
    }
    for (const field of CARD_FIELDS) {
      const text = (value as Partial<CardText>)[field];
      if (text === undefined) continue;
      if (typeof text !== "string" || text.length > MAX_FIELD) {
        return { ok: false, error: "A card edit in that file is not valid." };
      }
      override[field] = text;
      kept = true;
    }
    if (!kept) return { ok: false, error: "A card edit in that file is not valid." };
    cards[key] = override;
  }
  const backup: CardBackup = {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    savedAt,
    cards,
  };
  if (row.storage !== undefined) {
    if (!row.storage || typeof row.storage !== "object" || Array.isArray(row.storage)) {
      return { ok: false, error: "That backup has storage that is not valid." };
    }
    const storage: Partial<Record<CompanionKey, string>> = {};
    for (const [key, value] of Object.entries(row.storage as Record<string, unknown>)) {
      if (!COMPANION_KEYS.includes(key as CompanionKey)) {
        return { ok: false, error: "That backup has storage that is not valid." };
      }
      const companion = key as CompanionKey;
      if (typeof value !== "string" || value.length > companionMax(companion)) {
        return {
          ok: false,
          error:
            companion === COMMAND_EDITS_KEY
              ? "That backup has command edits that are not valid."
              : "That backup has storage that is not valid.",
        };
      }
      if (companion === COMMAND_EDITS_KEY) {
        const commands = parseCommandEdits(value);
        if (!commands)
          return { ok: false, error: "That backup has command edits that are not valid." };
        storage[companion] = serialiseCommandEdits(commands);
        continue;
      }
      storage[companion] = value;
    }
    if (Object.keys(storage).length > 0) backup.storage = storage;
  }
  return { ok: true, backup };
}

export function applyBackup(
  storage: StorageLike | null,
  raw: string,
):
  | {
      ok: true;
      cards: CardEdits;
      restoredReport: boolean;
      restoredCommands: boolean;
      commandEdits?: string;
    }
  | { ok: false; error: string } {
  const parsed = parseBackup(raw);
  if (!parsed.ok) return parsed;
  const commandEdits = parsed.backup.storage?.[COMMAND_EDITS_KEY];
  if (storage) {
    persistEdits(storage, parsed.backup.cards);
    const stored = parsed.backup.storage;
    if (stored) {
      for (const key of COMPANION_KEYS) {
        const value = stored[key];
        if (typeof value === "string") storage.setItem(key, value);
      }
    }
  }
  return {
    ok: true,
    cards: parsed.backup.cards,
    restoredReport: typeof parsed.backup.storage?.[REPORT_STORE_KEY] === "string",
    restoredCommands: typeof commandEdits === "string",
    commandEdits: typeof commandEdits === "string" ? commandEdits : undefined,
  };
}

function emit() {
  for (const listener of listeners) listener();
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  edits = storage ? loadEdits(storage) : EMPTY;
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== CARD_EDITS_KEY) return;
    const live = browserStorage();
    edits = live ? loadEdits(live) : EMPTY;
    emit();
  });
}

function commit(next: CardEdits) {
  edits = Object.keys(next).length === 0 ? EMPTY : next;
  const storage = browserStorage();
  if (storage) persistEdits(storage, edits);
  emit();
}

export function subscribeCardEdits(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCardEdits(): CardEdits {
  ensure();
  return edits;
}

export function getCardEditsServer(): CardEdits {
  return EMPTY;
}

export function saveCard(key: string, factory: CardText, draft: CardText): void {
  ensure();
  if (!isCardKey(key)) return;
  const override = overrideFromDraft(factory, draft);
  const next = { ...edits };
  if (override) next[key] = override;
  else delete next[key];
  commit(next);
}

export function resetCard(key: string): void {
  ensure();
  if (!edits[key]) return;
  commit(withoutCard(edits, key));
}

export function resetAllCards(): void {
  ensure();
  commit(EMPTY);
}

/** Replace every methodology, cover, satellite, and AI card edit. */
export function replaceCardEdits(next: CardEdits): CardEdits {
  ensure();
  const clean = sanitizeEdits(next);
  commit(clean);
  return clean;
}

/** Re-read card edits from storage and tell open desks. */
export function reloadCardEdits(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  const storage = browserStorage();
  edits = storage ? loadEdits(storage) : EMPTY;
  emit();
}

/** Clears methodology card edits and every builder and tunnel command edit. */
export function resetAllEdits(): void {
  resetAllCards();
  resetAllCommandEdits();
}

export function exportCardBackup(when = new Date()): {
  filename: string;
  json: string;
  includesReport: boolean;
  includesCommands: boolean;
} {
  ensure();
  const storage = browserStorage();
  const companions = storage ? readCompanions(storage) : {};
  const commandRaw = exportCommandEdits();
  companions[COMMAND_EDITS_KEY] = commandRaw;
  const built = buildBackup(edits, companions, when);
  return {
    filename: built.filename,
    json: built.json,
    includesReport:
      typeof companions[REPORT_STORE_KEY] === "string" && companions[REPORT_STORE_KEY].length > 0,
    includesCommands: typeof built.backup.storage?.[COMMAND_EDITS_KEY] === "string",
  };
}

export function importCardBackup(
  raw: string,
): { ok: true; restoredReport: boolean; restoredCommands: boolean } | { ok: false; error: string } {
  ensure();
  const applied = applyBackup(browserStorage(), raw);
  if (!applied.ok) return applied;
  edits = Object.keys(applied.cards).length === 0 ? EMPTY : applied.cards;
  emit();
  if (applied.restoredReport && typeof window !== "undefined") {
    window.dispatchEvent(new Event(REPORT_EXTERNAL_EVENT));
  }
  if (applied.restoredCommands && applied.commandEdits) importCommandEdits(applied.commandEdits);
  return {
    ok: true,
    restoredReport: applied.restoredReport,
    restoredCommands: applied.restoredCommands,
  };
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function backupParts(includeReport: boolean, includeCommands: boolean): string[] {
  const parts = ["methodology card edits"];
  if (includeReport) parts.push("exam-report steps");
  if (includeCommands) {
    parts.push("builder and tunnel command edits");
    parts.push("custom tunnel steps");
  }
  return parts;
}

export function backupSavedNote(includesReport: boolean, includesCommands: boolean): string {
  const note = `Backup downloaded. It includes ${joinAnd(backupParts(includesReport, includesCommands))}.`;
  if (includesCommands) return note;
  return `${note} Builder and tunnel command edits were too large to include.`;
}

export function backupRestoredNote(restoredReport: boolean, restoredCommands: boolean): string {
  const parts = backupParts(restoredReport, restoredCommands);
  parts[0] = "Methodology card edits";
  const note = `Backup restored. ${joinAnd(parts)} are back.`;
  if (restoredCommands) return note;
  return `${note} That file had no command edits, so builder and tunnel commands were left unchanged.`;
}

export function resetAllNote(): string {
  return "Methodology card edits and builder and tunnel command edits are back to factory settings. Custom tunnel steps were removed. Notes, loot, the report, custom cards, and ticks were left unchanged.";
}
