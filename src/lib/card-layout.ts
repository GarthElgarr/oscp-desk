/**
 * Desk card layout: hidden built-in cards, card order inside a section,
 * and methodology section order in the sidebar.
 *
 * The live copy is in localStorage (`CARD_LAYOUT_KEY`). A missing document
 * means the factory order and no hidden cards.
 */

export const CARD_LAYOUT_KEY = "oscp-card-layout-v1";
export const CARD_LAYOUT_VERSION = 1;

/** Methodology sections a card may sit in, plus Scripts. Keep in step with `SECTIONS`. */
export const METHOD_SECTIONS = [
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
] as const;

export const LAYOUT_SECTIONS = [...METHOD_SECTIONS, "Scripts"] as const;

export type LayoutSection = (typeof LAYOUT_SECTIONS)[number];

export type CardLayoutDocument = {
  version: 1;
  hidden: string[];
  cardOrder: Record<string, string[]>;
  sectionOrder: string[];
};

export type CardLayoutResult =
  | { ok: true; doc: CardLayoutDocument }
  | { ok: false; error: string };

const MAX_HIDDEN = 2_000;
const MAX_ORDER = 2_000;
const MAX_IMPORT_CHARS = 2_000_000;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const SECTION_SET = new Set<string>(LAYOUT_SECTIONS);
const METHOD_SECTION_SET = new Set<string>(METHOD_SECTIONS);

export type BuiltInCardRef = { id: string; section: string; title: string };

let builtinCards: BuiltInCardRef[] = [];
let builtinIds = new Set<string>();
let builtinBySection = new Map<string, string[]>();

/** UI and tests register the factory cards so layout can hide and order them. */
export function installBuiltinCards(cards: BuiltInCardRef[]) {
  builtinCards = cards.filter((card) => ID_RE.test(card.id) && isLayoutSection(card.section));
  builtinIds = new Set(builtinCards.map((card) => card.id));
  builtinBySection = new Map();
  for (const card of builtinCards) {
    const list = builtinBySection.get(card.section) ?? [];
    list.push(card.id);
    builtinBySection.set(card.section, list);
  }
}

const EMPTY_DOC: CardLayoutDocument = {
  version: CARD_LAYOUT_VERSION,
  hidden: [],
  cardOrder: {},
  sectionOrder: [],
};

let current: CardLayoutDocument = EMPTY_DOC;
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

export function emptyCardLayout(): CardLayoutDocument {
  return { version: CARD_LAYOUT_VERSION, hidden: [], cardOrder: {}, sectionOrder: [] };
}

export function isLayoutSection(value: string): value is LayoutSection {
  return SECTION_SET.has(value);
}

export function isBuiltInCardId(id: string): boolean {
  if (builtinIds.size > 0) return builtinIds.has(id);
  return ID_RE.test(id) && !id.startsWith("ucard-");
}

export function builtInIdsInSection(section: string): string[] {
  return builtinBySection.get(section) ?? [];
}

export function defaultCardIds(section: string, customIds: string[]): string[] {
  return [...builtInIdsInSection(section), ...customIds];
}

function cleanId(value: unknown): string | null {
  return typeof value === "string" && ID_RE.test(value) ? value : null;
}

function uniqueIds(values: unknown, max: number): string[] {
  if (!Array.isArray(values)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of values) {
    const id = cleanId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

function asDocument(value: unknown): CardLayoutDocument | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as {
    version?: unknown;
    hidden?: unknown;
    cardOrder?: unknown;
    sectionOrder?: unknown;
  };
  if (row.version !== undefined && row.version !== CARD_LAYOUT_VERSION) {
    if (typeof row.version !== "number" || row.version < CARD_LAYOUT_VERSION) return null;
  }
  const hidden = uniqueIds(row.hidden, MAX_HIDDEN).filter((id) => isBuiltInCardId(id));
  const cardOrder: Record<string, string[]> = {};
  if (row.cardOrder && typeof row.cardOrder === "object" && !Array.isArray(row.cardOrder)) {
    for (const [section, list] of Object.entries(row.cardOrder as Record<string, unknown>)) {
      if (!isLayoutSection(section)) continue;
      const ids = uniqueIds(list, MAX_ORDER);
      if (ids.length > 0) cardOrder[section] = ids;
    }
  } else if (row.cardOrder !== undefined) {
    return null;
  }
  const sectionOrder: string[] = [];
  const seenSections = new Set<string>();
  if (Array.isArray(row.sectionOrder)) {
    for (const item of row.sectionOrder) {
      if (typeof item !== "string" || !METHOD_SECTION_SET.has(item) || seenSections.has(item)) continue;
      seenSections.add(item);
      sectionOrder.push(item);
    }
  } else if (row.sectionOrder !== undefined) {
    return null;
  }
  return { version: CARD_LAYOUT_VERSION, hidden, cardOrder, sectionOrder };
}

/** Lenient read. A bad document falls back to the factory layout. */
export function parseCardLayout(raw: string | null): CardLayoutDocument {
  if (!raw) return emptyCardLayout();
  try {
    return asDocument(JSON.parse(raw) as unknown) ?? emptyCardLayout();
  } catch {
    return emptyCardLayout();
  }
}

export function serialiseCardLayout(doc: CardLayoutDocument): string {
  const cardOrder: Record<string, string[]> = {};
  for (const key of Object.keys(doc.cardOrder).sort()) cardOrder[key] = doc.cardOrder[key]!;
  return JSON.stringify({
    version: CARD_LAYOUT_VERSION,
    hidden: doc.hidden,
    cardOrder,
    sectionOrder: doc.sectionOrder,
  });
}

export function layoutHasAny(doc: CardLayoutDocument): boolean {
  return doc.hidden.length > 0 || Object.keys(doc.cardOrder).length > 0 || doc.sectionOrder.length > 0;
}

export function orderedSections(doc: CardLayoutDocument): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of doc.sectionOrder) {
    if (!METHOD_SECTION_SET.has(name) || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  for (const name of METHOD_SECTIONS) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

export function orderedCardIds(doc: CardLayoutDocument, section: string, customIds: string[]): string[] {
  const defaults = defaultCardIds(section, customIds);
  const known = new Set(defaults);
  const stored = doc.cardOrder[section] ?? [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of stored) {
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  for (const id of defaults) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function visibleCardIds(
  doc: CardLayoutDocument,
  section: string,
  customIds: string[],
): string[] {
  const hidden = new Set(doc.hidden);
  return orderedCardIds(doc, section, customIds).filter((id) => !hidden.has(id));
}

export function hiddenBuiltInCards(doc: CardLayoutDocument): BuiltInCardRef[] {
  const hidden = new Set(doc.hidden);
  return builtinCards.filter((card) => hidden.has(card.id));
}

export function hideBuiltInCard(doc: CardLayoutDocument, id: string): CardLayoutDocument {
  if (!isBuiltInCardId(id) || doc.hidden.includes(id)) return doc;
  return { ...doc, hidden: [...doc.hidden, id] };
}

export function restoreBuiltInCard(doc: CardLayoutDocument, id: string): CardLayoutDocument {
  if (!doc.hidden.includes(id)) return doc;
  return { ...doc, hidden: doc.hidden.filter((item) => item !== id) };
}

export function restoreAllHidden(doc: CardLayoutDocument): CardLayoutDocument {
  if (doc.hidden.length === 0) return doc;
  return { ...doc, hidden: [] };
}

function moveInList(ids: string[], id: string, direction: -1 | 1): string[] | null {
  const index = ids.indexOf(id);
  if (index < 0) return null;
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= ids.length) return null;
  const next = ids.slice();
  const swap = next[nextIndex]!;
  next[nextIndex] = next[index]!;
  next[index] = swap;
  return next;
}

export function moveCard(
  doc: CardLayoutDocument,
  section: string,
  customIds: string[],
  id: string,
  direction: -1 | 1,
): CardLayoutDocument {
  if (!isLayoutSection(section)) return doc;
  const visible = visibleCardIds(doc, section, customIds);
  const movedVisible = moveInList(visible, id, direction);
  if (!movedVisible) return doc;
  const hidden = new Set(doc.hidden);
  const full = orderedCardIds(doc, section, customIds);
  const hiddenKept = full.filter((item) => hidden.has(item));
  const nextOrder: string[] = [];
  let visibleIndex = 0;
  for (const item of full) {
    if (hidden.has(item)) nextOrder.push(item);
    else {
      nextOrder.push(movedVisible[visibleIndex]!);
      visibleIndex += 1;
    }
  }
  for (const item of hiddenKept) {
    if (!nextOrder.includes(item)) nextOrder.push(item);
  }
  return { ...doc, cardOrder: { ...doc.cardOrder, [section]: nextOrder } };
}

export function moveSection(doc: CardLayoutDocument, section: string, direction: -1 | 1): CardLayoutDocument {
  if (!METHOD_SECTION_SET.has(section)) return doc;
  const order = orderedSections(doc);
  const moved = moveInList(order, section, direction);
  if (!moved) return doc;
  return { ...doc, sectionOrder: moved };
}

export function resetSectionOrder(doc: CardLayoutDocument): CardLayoutDocument {
  if (doc.sectionOrder.length === 0) return doc;
  return { ...doc, sectionOrder: [] };
}

export function dropCardFromOrder(doc: CardLayoutDocument, id: string): CardLayoutDocument {
  let changed = false;
  const cardOrder: Record<string, string[]> = {};
  for (const [section, list] of Object.entries(doc.cardOrder)) {
    const next = list.filter((item) => item !== id);
    if (next.length !== list.length) changed = true;
    if (next.length > 0) cardOrder[section] = next;
  }
  return changed ? { ...doc, cardOrder } : doc;
}

function readRaw(): string | null {
  if (backing) return backing.getItem(CARD_LAYOUT_KEY);
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(CARD_LAYOUT_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string | null) {
  if (backing) {
    if (value === null) {
      if (backing.removeItem) backing.removeItem(CARD_LAYOUT_KEY);
      else backing.setItem(CARD_LAYOUT_KEY, serialiseCardLayout(emptyCardLayout()));
    } else {
      backing.setItem(CARD_LAYOUT_KEY, value);
    }
    return;
  }
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(CARD_LAYOUT_KEY);
    else window.localStorage.setItem(CARD_LAYOUT_KEY, value);
  } catch {
    /* The layout still lives in memory for this page. */
  }
}

function ensure() {
  if (loaded) return;
  loaded = true;
  if (!backing && typeof window === "undefined") return;
  current = parseCardLayout(readRaw());
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key !== null && event.key !== CARD_LAYOUT_KEY) return;
      current = parseCardLayout(readRaw());
      emit();
    });
  }
}

function isEmpty(doc: CardLayoutDocument): boolean {
  return !layoutHasAny(doc);
}

function commit(next: CardLayoutDocument) {
  current = isEmpty(next) ? EMPTY_DOC : next;
  writeRaw(isEmpty(current) ? null : serialiseCardLayout(current));
  emit();
}

/** Test hook. Pass a memory store, or null to use localStorage again. */
export function installCardLayoutStorage(storage: MemoryStorage | null) {
  backing = storage;
  loaded = false;
  current = EMPTY_DOC;
}

export function reloadCardLayout() {
  loaded = false;
  current = EMPTY_DOC;
  ensure();
  emit();
}

export function subscribeCardLayout(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCardLayout(): CardLayoutDocument {
  ensure();
  return current;
}

export function getCardLayoutServer(): CardLayoutDocument {
  return EMPTY_DOC;
}

export function saveCardLayout(doc: CardLayoutDocument) {
  ensure();
  const parsed = asDocument(doc) ?? emptyCardLayout();
  commit(parsed);
}

export function hideCard(id: string) {
  ensure();
  const next = hideBuiltInCard(current, id);
  if (next !== current) commit(next);
}

export function restoreCard(id: string) {
  ensure();
  const next = restoreBuiltInCard(current, id);
  if (next !== current) commit(next);
}

export function restoreHiddenCards() {
  ensure();
  const next = restoreAllHidden(current);
  if (next !== current) commit(next);
}

export function moveCardInSection(section: string, customIds: string[], id: string, direction: -1 | 1) {
  ensure();
  const next = moveCard(current, section, customIds, id, direction);
  if (next !== current) commit(next);
}

export function moveSidebarSection(section: string, direction: -1 | 1) {
  ensure();
  const next = moveSection(current, section, direction);
  if (next !== current) commit(next);
}

export function resetSidebarSectionOrder() {
  ensure();
  const next = resetSectionOrder(current);
  if (next !== current) commit(next);
}

export function forgetCardOrder(id: string) {
  ensure();
  const next = dropCardFromOrder(current, id);
  if (next !== current) commit(next);
}

/** JSON a desk backup can store. Always writes version 1. */
export function exportCardLayout(): string {
  return serialiseCardLayout(getCardLayout());
}

export function importCardLayout(data: unknown): CardLayoutResult {
  let value: unknown = data;
  if (typeof data === "string") {
    if (data.length > MAX_IMPORT_CHARS) return { ok: false, error: "That card layout is too large." };
    try {
      value = JSON.parse(data) as unknown;
    } catch {
      return { ok: false, error: "That card layout is not JSON." };
    }
  }
  const parsed = asDocument(value);
  if (!parsed) return { ok: false, error: "That card layout is not valid." };
  ensure();
  commit(parsed);
  return { ok: true, doc: parsed };
}

export function resetCardLayout(): void {
  ensure();
  current = emptyCardLayout();
  writeRaw(null);
  emit();
}
