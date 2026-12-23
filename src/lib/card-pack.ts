/**
 * Portable methodology cards: a downloadable JSON template, and a versioned
 * card pack a colleague can upload without replacing the rest of the desk.
 */

import {
  cardKey,
  getCardEdits,
  mergeCard,
  resetCard,
  saveCard,
  type CardText,
} from "./card-edits.ts";
import { normalizeCardHex } from "./card-color.ts";
import { applyDeskCardColor } from "./desk-card-color.ts";
import { getCardLayout, isBuiltInCardId } from "./card-layout.ts";
import {
  checksFor,
  getCustomCards,
  isCustomCardId,
  isCustomCardSection,
  mergeInCardChecks,
  upsertCustomCard,
  type CustomCardInput,
  type InCardCheck,
} from "./custom-cards.ts";

export const CARD_TEMPLATE_KIND = "oscp-card-template";
export const CARD_PACK_KIND = "oscp-card-pack";
export const CARD_PACK_SCHEMA = 1;
export const CARD_TEMPLATE_FILENAME = "oscp-card-template.json";

const MAX_PACK_CHARS = 8_000_000;
const MAX_PACK_CARDS = 200;
const MAX_CHECKS = 40;
const MAX_TITLE = 300;
const MAX_FIELD = 20_000;

export type PackCheck = {
  id?: string;
  title: string;
  cmd: string;
  notes: string;
};

export type PackCard = {
  id?: string;
  section: string;
  title: string;
  look: string;
  cmd: string;
  why: string;
  alive: string;
  dead: string;
  next: string;
  color?: string;
  checks: PackCheck[];
};

export type CardPack = {
  kind: typeof CARD_PACK_KIND;
  schemaVersion: typeof CARD_PACK_SCHEMA;
  exportedAt: string;
  cards: PackCard[];
};

export type CardTemplate = {
  kind: typeof CARD_TEMPLATE_KIND;
  schemaVersion: typeof CARD_PACK_SCHEMA;
  about: string;
  card: Omit<PackCard, "id">;
};

export type CardPackExport = {
  filename: string;
  json: string;
  pack: CardPack;
};

export type CardPackImport =
  | { ok: true; imported: number; updated: number; added: number }
  | { ok: false; error: string };

export type BuiltInPackCard = {
  id: string;
  section: string;
  factory: CardText;
};

let builtinPackCards = new Map<string, BuiltInPackCard>();

/** UI and tests register factory text so a pack can export and update built-in cards. */
export function installBuiltinPackCards(cards: BuiltInPackCard[]) {
  builtinPackCards = new Map(cards.map((card) => [card.id, card]));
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

function asCheck(value: unknown): PackCheck | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const title = trimEdges(field(row.title, MAX_TITLE));
  if (!title) return null;
  const check: PackCheck = {
    title,
    cmd: field(row.cmd, MAX_FIELD),
    notes: field(row.notes, MAX_FIELD),
  };
  if (typeof row.id === "string" && row.id.length > 0 && row.id.length <= 40) check.id = row.id;
  return check;
}

function asPackCard(value: unknown, index: number): { card: PackCard | null; error: string | null } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { card: null, error: `Card ${index + 1} is not an object.` };
  }
  const row = value as Record<string, unknown>;
  const title = trimEdges(field(row.title, MAX_TITLE));
  if (!title) return { card: null, error: `Card ${index + 1} needs a title.` };
  const section = typeof row.section === "string" ? row.section : "";
  if (!isCustomCardSection(section)) {
    return { card: null, error: `Card ${index + 1} needs a known section, such as Linux or Scripts.` };
  }
  const checks: PackCheck[] = [];
  if (row.checks !== undefined) {
    if (!Array.isArray(row.checks)) {
      return { card: null, error: `Card ${index + 1} has a checks value that is not a list.` };
    }
    for (const item of row.checks) {
      const check = asCheck(item);
      if (!check) continue;
      checks.push(check);
      if (checks.length >= MAX_CHECKS) break;
    }
  }
  const card: PackCard = {
    section,
    title,
    look: field(row.look, MAX_FIELD),
    cmd: field(row.cmd, MAX_FIELD),
    why: field(row.why, MAX_FIELD),
    alive: field(row.alive, MAX_FIELD),
    dead: field(row.dead, MAX_FIELD),
    next: field(row.next, MAX_FIELD),
    checks,
  };
  if (typeof row.id === "string" && row.id.length > 0 && row.id.length <= 80) card.id = row.id;
  const color = normalizeCardHex(row.color);
  if (color) card.color = color;
  return { card, error: null };
}

function cardsFromUnknown(value: unknown): { cards: PackCard[] | null; error: string | null } {
  if (Array.isArray(value)) {
    if (value.length === 0) return { cards: null, error: "That file has no cards." };
    if (value.length > MAX_PACK_CARDS) return { cards: null, error: "That file has too many cards." };
    const cards: PackCard[] = [];
    for (let i = 0; i < value.length; i += 1) {
      const parsed = asPackCard(value[i], i);
      if (!parsed.card) return { cards: null, error: parsed.error };
      cards.push(parsed.card);
    }
    return { cards, error: null };
  }
  if (!value || typeof value !== "object") {
    return { cards: null, error: "That file is not a card pack or a card template." };
  }
  const row = value as Record<string, unknown>;
  if (row.kind === CARD_PACK_KIND || Array.isArray(row.cards)) {
    if (row.schemaVersion !== undefined && row.schemaVersion !== CARD_PACK_SCHEMA) {
      if (typeof row.schemaVersion !== "number" || row.schemaVersion < CARD_PACK_SCHEMA) {
        return { cards: null, error: "That card pack is from a different version." };
      }
    }
    return cardsFromUnknown(row.cards);
  }
  if (row.kind === CARD_TEMPLATE_KIND || (row.card && typeof row.card === "object")) {
    const parsed = asPackCard(row.card, 0);
    if (!parsed.card) return { cards: null, error: parsed.error ?? "That template has no card." };
    return { cards: [parsed.card], error: null };
  }
  if (typeof row.title === "string" || typeof row.section === "string") {
    const parsed = asPackCard(row, 0);
    if (!parsed.card) return { cards: null, error: parsed.error };
    return { cards: [parsed.card], error: null };
  }
  return { cards: null, error: "That file is not a card pack or a card template." };
}

export function parseCardUpload(raw: string): { ok: true; cards: PackCard[] } | { ok: false; error: string } {
  if (raw.length > MAX_PACK_CHARS) return { ok: false, error: "That card file is too large." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, error: "That file is not JSON." };
  }
  const cards = cardsFromUnknown(parsed);
  if (!cards.cards) return { ok: false, error: cards.error ?? "That file is not a card pack or a card template." };
  return { ok: true, cards: cards.cards };
}

export function cardTemplate(): CardTemplate {
  return {
    kind: CARD_TEMPLATE_KIND,
    schemaVersion: CARD_PACK_SCHEMA,
    about:
      "Edit the card below, then upload this file on the desk. Keep placeholders such as <ip>, <user>, and 192.0.2.10. why, checks, and color are optional. color is a 6-digit RGB hex such as #38bdf8. You can add more cards by changing this file into a pack with a cards list.",
    card: {
      section: "Linux",
      title: "Example: writable path for <user>",
      look: "Describe what this check is looking for on <ip>.",
      cmd: "ls -l <path>",
      why: "Optional. What the command does. <ip> and <user> are placeholders.",
      alive: "A result that means stay on this check.",
      dead: "A result that means stop and move on.",
      next: "The next single check.",
      color: "#38bdf8",
      checks: [
        {
          title: "Optional extra check",
          cmd: "id <user>",
          notes: "Optional notes for this extra check.",
        },
      ],
    },
  };
}

export function exportCardTemplate(): { filename: string; json: string } {
  return {
    filename: CARD_TEMPLATE_FILENAME,
    json: JSON.stringify(cardTemplate(), null, 2),
  };
}

export function cardPackFilename(when: Date): string {
  const month = String(when.getMonth() + 1).padStart(2, "0");
  const day = String(when.getDate()).padStart(2, "0");
  return `oscp-card-pack-${when.getFullYear()}-${month}-${day}.json`;
}

function packChecks(checks: InCardCheck[]): PackCheck[] {
  return checks.map((check) => ({
    id: check.id,
    title: check.title,
    cmd: check.cmd,
    notes: check.notes,
  }));
}

function packColor(id: string, fallback?: string): string | undefined {
  return getCardLayout().colors[id] ?? fallback;
}

function builtinPackCard(id: string): PackCard | null {
  const item = builtinPackCards.get(id);
  if (!item) return null;
  const view = mergeCard(item.factory, getCardEdits()[cardKey("method", id)]);
  const card: PackCard = {
    id,
    section: item.section,
    title: view.title,
    look: view.look,
    cmd: view.cmd,
    why: view.why,
    alive: view.alive,
    dead: view.dead,
    next: view.next,
    checks: packChecks(checksFor(getCustomCards(), id)),
  };
  const color = packColor(id);
  if (color) card.color = color;
  return card;
}

function customPackCard(id: string): PackCard | null {
  const card = getCustomCards().cards.find((item) => item.id === id);
  if (!card) return null;
  const packed: PackCard = {
    id: card.id,
    section: card.section,
    title: card.title,
    look: card.look,
    cmd: card.cmd,
    why: card.why,
    alive: card.alive,
    dead: card.dead,
    next: card.next,
    checks: packChecks(checksFor(getCustomCards(), card.id)),
  };
  const color = packColor(card.id, card.color);
  if (color) packed.color = color;
  return packed;
}

export function packCardById(id: string): PackCard | null {
  return customPackCard(id) ?? builtinPackCard(id);
}

export function exportCardPack(ids: string[], when = new Date()): CardPackExport | { error: string } {
  const cards: PackCard[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const card = packCardById(id);
    if (!card) continue;
    seen.add(id);
    cards.push(card);
  }
  if (cards.length === 0) return { error: "Select at least one card to export." };
  const pack: CardPack = {
    kind: CARD_PACK_KIND,
    schemaVersion: CARD_PACK_SCHEMA,
    exportedAt: when.toISOString(),
    cards,
  };
  return { filename: cardPackFilename(when), json: JSON.stringify(pack, null, 2), pack };
}

function asInput(card: PackCard): CustomCardInput {
  const input: CustomCardInput = {
    section: card.section,
    title: card.title,
    look: card.look,
    cmd: card.cmd,
    why: card.why,
    alive: card.alive,
    dead: card.dead,
    next: card.next,
  };
  if (card.color) input.color = card.color;
  return input;
}

function applyBuiltIn(card: PackCard): boolean {
  if (!card.id || !isBuiltInCardId(card.id)) return false;
  const item = builtinPackCards.get(card.id);
  if (!item) return false;
  const draft: CardText = {
    title: card.title,
    look: card.look,
    cmd: card.cmd,
    why: card.why,
    alive: card.alive,
    dead: card.dead,
    next: card.next,
  };
  saveCard(cardKey("method", card.id), item.factory, draft);
  if (card.checks.length > 0) mergeInCardChecks(card.id, card.checks);
  if (card.color) applyDeskCardColor(card.id, card.color);
  return true;
}

export function importCardPack(raw: string): CardPackImport {
  const parsed = parseCardUpload(raw);
  if (!parsed.ok) return parsed;
  let added = 0;
  let updated = 0;
  for (const card of parsed.cards) {
    if (card.id && isBuiltInCardId(card.id) && applyBuiltIn(card)) {
      updated += 1;
      continue;
    }
    const customId = card.id && isCustomCardId(card.id) ? card.id : "";
    const existed = customId ? getCustomCards().cards.some((item) => item.id === customId) : false;
    const result = upsertCustomCard(customId, asInput(card));
    if (result.error || !result.id) return { ok: false, error: result.error ?? "That card could not be saved." };
    if (card.color) applyDeskCardColor(result.id, card.color);
    if (card.checks.length > 0) {
      const checks = mergeInCardChecks(result.id, card.checks);
      if (checks.error) return { ok: false, error: checks.error };
    }
    if (existed || !result.created) updated += 1;
    else added += 1;
  }
  return { ok: true, imported: added + updated, updated, added };
}

export function importCardPackNote(result: Extract<CardPackImport, { ok: true }>): string {
  const cardWord = result.imported === 1 ? "card" : "cards";
  return `Imported ${result.imported} ${cardWord} (${result.updated} updated, ${result.added} added).`;
}

/** Drop a built-in card back to factory text after a pack overwrite, if needed by tests. */
export function resetImportedBuiltIn(id: string) {
  if (!isBuiltInCardId(id)) return;
  resetCard(cardKey("method", id));
}
