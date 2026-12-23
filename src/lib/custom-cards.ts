/**
 * User-authored methodology cards and extra checks inside a card.
 *
 * The live copy is in localStorage (`CUSTOM_CARDS_KEY`).
 * `exportCustomCards`, `importCustomCards`, and `resetCustomCards` are the
 * JSON a later full-desk backup can store and restore without knowing the
 * rest of the shape. A missing `checks` map, or a document with no version,
 * still loads so an older save is not dropped.
 */

import { normalizeCardHex } from "./card-color.ts";

export const CUSTOM_CARDS_KEY = "oscp-custom-cards-v1";
export const CUSTOM_CARDS_VERSION = 1;

/** Methodology sections a custom card may sit in, plus Scripts. Keep in step with `SECTIONS`. */
export const CUSTOM_CARD_SECTIONS = [
  "Exam",
  "Recon",
  "Services",
  "Web",
  "API",
  "Shells",
  "Commands",
  "Linux",
  "Windows",
  "Active Directory",
  "Passwords",
  "Tunneling",
  "Compile",
  "Report",
  "Scripts",
] as const;

export type CustomCardSection = (typeof CUSTOM_CARD_SECTIONS)[number];

export type CustomCard = {
  id: string;
  section: CustomCardSection;
  title: string;
  look: string;
  cmd: string;
  why: string;
  alive: string;
  dead: string;
  next: string;
  color?: string;
};

export type InCardCheck = {
  id: string;
  title: string;
  cmd: string;
  notes: string;
};

export type CustomCardsDocument = {
  version: 1;
  cards: CustomCard[];
  checks: Record<string, InCardCheck[]>;
};

export type CustomCardInput = {
  section: string;
  title: string;
  look: string;
  cmd: string;
  why: string;
  alive: string;
  dead: string;
  next: string;
  color?: string;
};

export type InCardCheckInput = {
  title: string;
  cmd: string;
  notes: string;
};

export type CustomCardsResult =
  | { ok: true; doc: CustomCardsDocument }
  | { ok: false; error: string };

const MAX_CARDS = 200;
const MAX_CHECKS_PER_CARD = 40;
const MAX_PARENTS = 2_000;
const MAX_TITLE = 300;
const MAX_FIELD = 20_000;
const MAX_IMPORT_CHARS = 8_000_000;
const CARD_ID_RE = /^ucard-[a-z0-9]{4,32}$/;
const CHECK_ID_RE = /^ucheck-[a-z0-9]{4,32}$/;
const PARENT_ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const SECTION_SET = new Set<string>(CUSTOM_CARD_SECTIONS);

const EMPTY_DOC: CustomCardsDocument = {
  version: CUSTOM_CARDS_VERSION,
  cards: [],
  checks: {},
};

let current: CustomCardsDocument = EMPTY_DOC;
let loaded = false;
const listeners = new Set<() => void>();

type MemoryStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

let backing: MemoryStorage | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function emptyDoc(): CustomCardsDocument {
  return { version: CUSTOM_CARDS_VERSION, cards: [], checks: {} };
}

export function emptyCustomCards(): CustomCardsDocument {
  return emptyDoc();
}

function clean(value: string, max: number): string {
  let out = "";
  for (const ch of value) {
    if (ch === "\u0000") continue;
    out += ch;
    if (out.length >= max) break;
  }
  return out;
}

function trimEdges(value: string): string {
  return value.replace(/^\s+|\s+$/g, "");
}

function field(value: unknown, max: number): string {
  return typeof value === "string" ? clean(value, max) : "";
}

export function isCustomCardSection(value: string): value is CustomCardSection {
  return SECTION_SET.has(value);
}

export function isCustomCardId(id: string): boolean {
  return CARD_ID_RE.test(id);
}

export function isInCardCheckId(id: string): boolean {
  return CHECK_ID_RE.test(id);
}

export function isCheckParentId(id: string): boolean {
  return PARENT_ID_RE.test(id);
}

function makeId(prefix: "ucard" | "ucheck", now: number, salt: number): string {
  const head = Math.max(0, Math.floor(now)).toString(36);
  const tail = Math.floor(Math.abs(salt) * 36 ** 4)
    .toString(36)
    .padStart(4, "0");
  return `${prefix}-${head}${tail}`.slice(0, 40);
}

export function createCustomCardId(now = Date.now(), salt = Math.random()): string {
  return makeId("ucard", now, salt);
}

export function createInCardCheckId(now = Date.now(), salt = Math.random()): string {
  return makeId("ucheck", now, salt);
}

function asSection(value: unknown): CustomCardSection | null {
  return typeof value === "string" && isCustomCardSection(value) ? value : null;
}

function asCustomCard(value: unknown): CustomCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !isCustomCardId(row.id)) return null;
  const section = asSection(row.section);
  if (!section) return null;
  const title = trimEdges(field(row.title, MAX_TITLE));
  if (!title) return null;
  const card: CustomCard = {
    id: row.id,
    section,
    title,
    look: field(row.look, MAX_FIELD),
    cmd: field(row.cmd, MAX_FIELD),
    why: field(row.why, MAX_FIELD),
    alive: field(row.alive, MAX_FIELD),
    dead: field(row.dead, MAX_FIELD),
    next: field(row.next, MAX_FIELD),
  };
  const color = normalizeCardHex(row.color);
  if (color) card.color = color;
  return card;
}

function asInCardCheck(value: unknown): InCardCheck | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !isInCardCheckId(row.id)) return null;
  const title = trimEdges(field(row.title, MAX_TITLE));
  if (!title) return null;
  return {
    id: row.id,
    title,
    cmd: field(row.cmd, MAX_FIELD),
    notes: field(row.notes, MAX_FIELD),
  };
}

function asDocument(value: unknown): CustomCardsDocument | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as { version?: unknown; cards?: unknown; checks?: unknown };
  if (row.version !== undefined && row.version !== CUSTOM_CARDS_VERSION) {
    if (typeof row.version !== "number" || row.version < CUSTOM_CARDS_VERSION) return null;
  }
  const cards: CustomCard[] = [];
  const seenCards = new Set<string>();
  if (Array.isArray(row.cards)) {
    for (const item of row.cards) {
      const card = asCustomCard(item);
      if (!card || seenCards.has(card.id)) continue;
      seenCards.add(card.id);
      cards.push(card);
      if (cards.length >= MAX_CARDS) break;
    }
  } else if (row.cards !== undefined) {
    return null;
  }
  const checks: Record<string, InCardCheck[]> = {};
  if (row.checks && typeof row.checks === "object" && !Array.isArray(row.checks)) {
    let parents = 0;
    for (const [parent, list] of Object.entries(row.checks as Record<string, unknown>)) {
      if (!isCheckParentId(parent) || !Array.isArray(list)) continue;
      const kept: InCardCheck[] = [];
      const seen = new Set<string>();
      for (const item of list) {
        const check = asInCardCheck(item);
        if (!check || seen.has(check.id)) continue;
        seen.add(check.id);
        kept.push(check);
        if (kept.length >= MAX_CHECKS_PER_CARD) break;
      }
      if (kept.length === 0) continue;
      checks[parent] = kept;
      parents += 1;
      if (parents >= MAX_PARENTS) break;
    }
  } else if (row.checks !== undefined) {
    return null;
  }
  return { version: CUSTOM_CARDS_VERSION, cards, checks };
}

/** Lenient read. A bad row is skipped so one corrupt card does not wipe the rest. */
export function parseCustomCards(raw: string | null): CustomCardsDocument {
  if (!raw) return emptyDoc();
  try {
    return asDocument(JSON.parse(raw) as unknown) ?? emptyDoc();
  } catch {
    return emptyDoc();
  }
}

export function serialiseCustomCards(doc: CustomCardsDocument): string {
  const checks: Record<string, InCardCheck[]> = {};
  for (const key of Object.keys(doc.checks).sort()) checks[key] = doc.checks[key];
  return JSON.stringify({
    version: CUSTOM_CARDS_VERSION,
    cards: doc.cards,
    checks,
  });
}

function cardFromInput(
  input: CustomCardInput,
  id: string,
  previous?: CustomCard,
): { card: CustomCard | null; error: string | null } {
  const title = trimEdges(clean(input.title, MAX_TITLE));
  if (!title) return { card: null, error: "The title cannot be empty." };
  if (!isCustomCardSection(input.section)) return { card: null, error: "Pick a section for this card." };
  const card: CustomCard = {
    id,
    section: input.section,
    title,
    look: clean(input.look, MAX_FIELD),
    cmd: clean(input.cmd, MAX_FIELD),
    why: clean(input.why, MAX_FIELD),
    alive: clean(input.alive, MAX_FIELD),
    dead: clean(input.dead, MAX_FIELD),
    next: clean(input.next, MAX_FIELD),
  };
  if (input.color !== undefined) {
    const trimmed = input.color.trim();
    if (trimmed) {
      const color = normalizeCardHex(trimmed);
      if (!color) return { card: null, error: "Use a 6-digit hex color such as #38bdf8." };
      card.color = color;
    }
  } else if (previous?.color) {
    card.color = previous.color;
  }
  return { card, error: null };
}

function checkFromInput(input: InCardCheckInput, id: string): { check: InCardCheck | null; error: string | null } {
  const title = trimEdges(clean(input.title, MAX_TITLE));
  if (!title) return { check: null, error: "The title cannot be empty." };
  return {
    check: {
      id,
      title,
      cmd: clean(input.cmd, MAX_FIELD),
      notes: clean(input.notes, MAX_FIELD),
    },
    error: null,
  };
}

export function addCustomCard(
  doc: CustomCardsDocument,
  input: CustomCardInput,
  id: string,
): { doc: CustomCardsDocument; error: string | null } {
  if (!isCustomCardId(id)) return { doc, error: "That card cannot be saved." };
  if (doc.cards.some((card) => card.id === id)) return { doc, error: "That card is already saved." };
  if (doc.cards.length >= MAX_CARDS) return { doc, error: "The desk already has 200 custom cards." };
  const built = cardFromInput(input, id);
  if (!built.card) return { doc, error: built.error };
  return { doc: { ...doc, cards: [...doc.cards, built.card] }, error: null };
}

export function updateCustomCard(
  doc: CustomCardsDocument,
  id: string,
  input: CustomCardInput,
): { doc: CustomCardsDocument; error: string | null } {
  const index = doc.cards.findIndex((card) => card.id === id);
  if (index < 0) return { doc, error: "That card is not on this desk." };
  const built = cardFromInput(input, id, doc.cards[index]);
  if (!built.card) return { doc, error: built.error };
  const cards = doc.cards.slice();
  cards[index] = built.card;
  return { doc: { ...doc, cards }, error: null };
}

export function removeCustomCard(doc: CustomCardsDocument, id: string): CustomCardsDocument {
  if (!doc.cards.some((card) => card.id === id) && !doc.checks[id]) return doc;
  const cards = doc.cards.filter((card) => card.id !== id);
  const checks = { ...doc.checks };
  delete checks[id];
  return { ...doc, cards, checks };
}

export function addInCardCheck(
  doc: CustomCardsDocument,
  parentId: string,
  input: InCardCheckInput,
  id: string,
): { doc: CustomCardsDocument; error: string | null } {
  if (!isCheckParentId(parentId)) return { doc, error: "That check cannot be saved." };
  if (!isInCardCheckId(id)) return { doc, error: "That check cannot be saved." };
  const existing = doc.checks[parentId] ?? [];
  if (existing.some((check) => check.id === id)) return { doc, error: "That check is already saved." };
  if (existing.length >= MAX_CHECKS_PER_CARD) {
    return { doc, error: "This card already has 40 extra checks." };
  }
  const built = checkFromInput(input, id);
  if (!built.check) return { doc, error: built.error };
  return {
    doc: { ...doc, checks: { ...doc.checks, [parentId]: [...existing, built.check] } },
    error: null,
  };
}

export function updateInCardCheck(
  doc: CustomCardsDocument,
  parentId: string,
  id: string,
  input: InCardCheckInput,
): { doc: CustomCardsDocument; error: string | null } {
  const existing = doc.checks[parentId];
  if (!existing) return { doc, error: "That check is not on this card." };
  const index = existing.findIndex((check) => check.id === id);
  if (index < 0) return { doc, error: "That check is not on this card." };
  const built = checkFromInput(input, id);
  if (!built.check) return { doc, error: built.error };
  const next = existing.slice();
  next[index] = built.check;
  return { doc: { ...doc, checks: { ...doc.checks, [parentId]: next } }, error: null };
}

export function removeInCardCheck(doc: CustomCardsDocument, parentId: string, id: string): CustomCardsDocument {
  const existing = doc.checks[parentId];
  if (!existing) return doc;
  const next = existing.filter((check) => check.id !== id);
  if (next.length === existing.length) return doc;
  const checks = { ...doc.checks };
  if (next.length === 0) delete checks[parentId];
  else checks[parentId] = next;
  return { ...doc, checks };
}

export function checksFor(doc: CustomCardsDocument, parentId: string): InCardCheck[] {
  return doc.checks[parentId] ?? [];
}

export function customCardsInSection(doc: CustomCardsDocument, section: string): CustomCard[] {
  return doc.cards.filter((card) => card.section === section);
}

export function queryWords(value: string): string[] {
  return value.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

/** Every word must match. Another word narrows the list. */
export function matchesDeskQuery(blob: string, value: string): boolean {
  const words = queryWords(value);
  if (words.length === 0) return false;
  const hay = blob.toLowerCase();
  return words.every((word) => hay.includes(word));
}

export function inCardChecksSearchText(checks: InCardCheck[]): string {
  return checks.map((check) => `${check.title} ${check.cmd} ${check.notes}`).join(" ");
}

export function customCardSearchText(card: CustomCard, checks: InCardCheck[] = []): string {
  return `${card.section} ${card.title} ${card.look} ${card.cmd} ${card.why} ${card.alive} ${card.dead} ${card.next} ${inCardChecksSearchText(checks)}`;
}

export function emptyCustomCardInput(section: string): CustomCardInput {
  return {
    section: isCustomCardSection(section) ? section : "Exam",
    title: "",
    look: "",
    cmd: "",
    why: "",
    alive: "",
    dead: "",
    next: "",
    color: "",
  };
}

export function customCardToInput(card: CustomCard): CustomCardInput {
  return {
    section: card.section,
    title: card.title,
    look: card.look,
    cmd: card.cmd,
    why: card.why,
    alive: card.alive,
    dead: card.dead,
    next: card.next,
    color: card.color ?? "",
  };
}

export function setCustomCardColor(id: string, color: string | null) {
  ensure();
  const index = current.cards.findIndex((card) => card.id === id);
  if (index < 0) return;
  const card = current.cards[index]!;
  const nextColor = color === null ? undefined : (normalizeCardHex(color) ?? undefined);
  if (color !== null && !nextColor) return;
  if ((card.color ?? undefined) === nextColor) return;
  const cards = current.cards.slice();
  const next = { ...card };
  if (nextColor) next.color = nextColor;
  else delete next.color;
  cards[index] = next;
  commit({ ...current, cards });
}

function readRaw(): string | null {
  if (backing) return backing.getItem(CUSTOM_CARDS_KEY);
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(CUSTOM_CARDS_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string | null) {
  if (backing) {
    if (value === null) {
      if (backing.removeItem) backing.removeItem(CUSTOM_CARDS_KEY);
      else backing.setItem(CUSTOM_CARDS_KEY, serialiseCustomCards(emptyDoc()));
    } else {
      backing.setItem(CUSTOM_CARDS_KEY, value);
    }
    return;
  }
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(CUSTOM_CARDS_KEY);
    else window.localStorage.setItem(CUSTOM_CARDS_KEY, value);
  } catch {
    /* The card still lives in memory for this page. */
  }
}

function ensure() {
  if (loaded) return;
  loaded = true;
  if (!backing && typeof window === "undefined") return;
  current = parseCustomCards(readRaw());
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key !== null && event.key !== CUSTOM_CARDS_KEY) return;
      current = parseCustomCards(readRaw());
      emit();
    });
  }
}

function isEmpty(doc: CustomCardsDocument): boolean {
  return doc.cards.length === 0 && Object.keys(doc.checks).length === 0;
}

function commit(next: CustomCardsDocument) {
  current = isEmpty(next) ? EMPTY_DOC : next;
  writeRaw(isEmpty(current) ? null : serialiseCustomCards(current));
  emit();
}

/** Test hook. Pass a memory store, or null to use localStorage again. */
export function installCustomCardStorage(storage: MemoryStorage | null) {
  backing = storage;
  loaded = false;
  current = EMPTY_DOC;
}

/** Forget the in-memory copy so the next read comes from storage. */
export function reloadCustomCards() {
  loaded = false;
  current = EMPTY_DOC;
}

export function subscribeCustomCards(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCustomCards(): CustomCardsDocument {
  ensure();
  return current;
}

export function getCustomCardsServer(): CustomCardsDocument {
  return EMPTY_DOC;
}

function uniqueCardId(doc: CustomCardsDocument): string {
  let id = createCustomCardId();
  if (doc.cards.some((card) => card.id === id)) id = createCustomCardId(Date.now() + 1, Math.random());
  return id;
}

function uniqueCheckId(doc: CustomCardsDocument, parentId: string): string {
  const existing = doc.checks[parentId] ?? [];
  let id = createInCardCheckId();
  if (existing.some((check) => check.id === id)) id = createInCardCheckId(Date.now() + 1, Math.random());
  return id;
}

export function saveNewCustomCard(input: CustomCardInput): { id: string | null; error: string | null } {
  ensure();
  const id = uniqueCardId(current);
  const result = addCustomCard(current, input, id);
  if (result.error) return { id: null, error: result.error };
  commit(result.doc);
  return { id, error: null };
}

export function saveCustomCard(id: string, input: CustomCardInput): string | null {
  ensure();
  const result = updateCustomCard(current, id, input);
  if (result.error) return result.error;
  if (result.doc !== current) commit(result.doc);
  return null;
}

/**
 * Insert or update a custom card, keeping `id` when it is a valid custom id.
 * Used when a colleague's card pack is merged into this desk.
 */
export function upsertCustomCard(
  id: string,
  input: CustomCardInput,
): { id: string | null; created: boolean; error: string | null } {
  ensure();
  if (isCustomCardId(id) && current.cards.some((card) => card.id === id)) {
    const result = updateCustomCard(current, id, input);
    if (result.error) return { id: null, created: false, error: result.error };
    if (result.doc !== current) commit(result.doc);
    return { id, created: false, error: null };
  }
  const nextId = isCustomCardId(id) && !current.cards.some((card) => card.id === id) ? id : uniqueCardId(current);
  const result = addCustomCard(current, input, nextId);
  if (result.error) return { id: null, created: false, error: result.error };
  commit(result.doc);
  return { id: nextId, created: true, error: null };
}

/** Merge extra checks onto a card. Matching ids are updated; new checks are added. */
export function mergeInCardChecks(
  parentId: string,
  incoming: { id?: string; title: string; cmd: string; notes: string }[],
): { added: number; updated: number; error: string | null } {
  ensure();
  if (!isCheckParentId(parentId)) return { added: 0, updated: 0, error: "That check cannot be saved." };
  let added = 0;
  let updated = 0;
  let doc = current;
  for (const item of incoming) {
    const input = { title: item.title, cmd: item.cmd, notes: item.notes };
    if (item.id && isInCardCheckId(item.id) && (doc.checks[parentId] ?? []).some((check) => check.id === item.id)) {
      const result = updateInCardCheck(doc, parentId, item.id, input);
      if (result.error) return { added, updated, error: result.error };
      doc = result.doc;
      updated += 1;
      continue;
    }
    const id =
      item.id && isInCardCheckId(item.id) && !(doc.checks[parentId] ?? []).some((check) => check.id === item.id)
        ? item.id
        : uniqueCheckId(doc, parentId);
    const result = addInCardCheck(doc, parentId, input, id);
    if (result.error) return { added, updated, error: result.error };
    doc = result.doc;
    added += 1;
  }
  if (doc !== current) commit(doc);
  return { added, updated, error: null };
}

export function deleteCustomCard(id: string) {
  ensure();
  const next = removeCustomCard(current, id);
  if (next !== current) commit(next);
}

export function saveNewInCardCheck(
  parentId: string,
  input: InCardCheckInput,
): { id: string | null; error: string | null } {
  ensure();
  const id = uniqueCheckId(current, parentId);
  const result = addInCardCheck(current, parentId, input, id);
  if (result.error) return { id: null, error: result.error };
  commit(result.doc);
  return { id, error: null };
}

export function saveInCardCheck(parentId: string, id: string, input: InCardCheckInput): string | null {
  ensure();
  const result = updateInCardCheck(current, parentId, id, input);
  if (result.error) return result.error;
  if (result.doc !== current) commit(result.doc);
  return null;
}

export function deleteInCardCheck(parentId: string, id: string) {
  ensure();
  const next = removeInCardCheck(current, parentId, id);
  if (next !== current) commit(next);
}

/** JSON a later desk backup can store. Always writes version 1. */
export function exportCustomCards(): string {
  return serialiseCustomCards(getCustomCards());
}

/**
 * Replace the saved custom cards and in-card checks.
 * `data` may be a JSON string or an already-parsed object.
 * A document with no `checks` map, or no version, still restores.
 */
export function importCustomCards(data: unknown): CustomCardsResult {
  let value: unknown = data;
  if (typeof data === "string") {
    if (data.length > MAX_IMPORT_CHARS) return { ok: false, error: "That custom-card backup is too large." };
    try {
      value = JSON.parse(data) as unknown;
    } catch {
      return { ok: false, error: "That custom-card backup is not JSON." };
    }
  }
  const parsed = asDocument(value);
  if (!parsed) return { ok: false, error: "That custom-card backup is not valid." };
  ensure();
  commit(parsed);
  return { ok: true, doc: parsed };
}

/** Drops every custom card and every extra in-card check. */
export function resetCustomCards(): void {
  ensure();
  current = emptyDoc();
  writeRaw(null);
  emit();
}
