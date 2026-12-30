import { BUILDER_TABS } from "./builder-tabs.ts";
import type { DeskSearchHit } from "./desk-places.ts";

export type PaletteKind = "category" | "panel" | "builder" | "card";

export type PaletteItem = {
  /** Unique within the index. */
  id: string;
  label: string;
  kind: PaletteKind;
  /** Small label shown on the right of the row, e.g. "Category" or "Builders · builder". */
  kindLabel: string;
  /** Sidebar section to switch to. */
  section: string;
  /** Element id to scroll to after switching. */
  anchor?: string;
  /** Builders sub-tab to select. */
  tool?: string;
  /** Card to open. */
  cardId?: string;
  /** Extra words that match but are not shown. */
  keywords: string;
};

export type PaletteCard = {
  id: string;
  title: string;
  section: string;
  /** DOM id of the card (card-<id> or script-<id>). */
  anchor: string;
  blob: string;
};

/** Sidebar entries that are not methodology categories. */
export const DESK_PANEL_SECTIONS = ["Notes", "Loot", "Uploads", "Runs", "Nmap", "Scripts", "Builders"] as const;

const PANEL_ANCHORS: Record<string, string> = {
  Notes: "panel-notes",
  Loot: "panel-loot",
  Uploads: "panel-uploads",
  Runs: "panel-runs",
  Nmap: "panel-nmap",
};

/**
 * Build the palette index from the desk registries:
 * sidebar categories (in their current order), sidebar panels, the shared search places,
 * any Builders sub-tab the places do not already cover, and the visible cards.
 */
export function buildPaletteIndex(input: {
  sections: readonly string[];
  places: readonly DeskSearchHit[];
  cards?: readonly PaletteCard[];
  builderTabs?: readonly { id: string; label: string; keywords: string }[];
}): PaletteItem[] {
  const items: PaletteItem[] = [];
  const seen = new Set<string>();
  const push = (item: PaletteItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  push({
    id: "category:All",
    label: "All",
    kind: "category",
    kindLabel: "Category",
    section: "All",
    anchor: "desk-results",
    keywords: "all cards every section",
  });
  for (const name of input.sections) {
    push({
      id: `category:${name}`,
      label: name,
      kind: "category",
      kindLabel: "Category",
      section: name,
      anchor: "desk-results",
      keywords: `${name} category section`,
    });
  }
  for (const name of DESK_PANEL_SECTIONS) {
    push({
      id: `category:${name}`,
      label: name,
      kind: "panel",
      kindLabel: "Panel",
      section: name,
      anchor: PANEL_ANCHORS[name] ?? "desk-results",
      keywords: `${name} panel sidebar`,
    });
  }

  const coveredTools = new Set<string>();
  for (const place of input.places) {
    if (place.tool) coveredTools.add(place.tool);
    const kind: PaletteKind = place.tool ? "builder" : "panel";
    push({
      id: `place:${place.section}:${place.key}:${place.anchor}`,
      label: place.label,
      kind,
      kindLabel:
        kind === "builder"
          ? `Builders · ${place.section === "Builders" ? "builder" : place.section}`
          : `${place.section} · panel`,
      section: place.section,
      anchor: place.anchor,
      tool: place.tool,
      cardId: place.cardId,
      keywords: place.blob,
    });
  }

  for (const tab of input.builderTabs ?? BUILDER_TABS) {
    if (coveredTools.has(tab.id)) continue;
    push({
      id: `builder:${tab.id}`,
      label: `${tab.label} builder`,
      kind: "builder",
      kindLabel: "Builders · builder",
      section: "Builders",
      anchor: `builder-${tab.id}`,
      tool: tab.id,
      keywords: `${tab.label} ${tab.keywords}`,
    });
  }

  for (const card of input.cards ?? []) {
    push({
      id: `card:${card.anchor}`,
      label: card.title,
      kind: "card",
      kindLabel: `${card.section} · card`,
      section: card.section,
      anchor: card.anchor,
      cardId: card.id,
      keywords: card.blob,
    });
  }
  return items;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function paletteQueryWords(value: string): string[] {
  return normalize(value).split(/\s+/).filter(Boolean);
}

function isBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  return /[\s\-_/·—:.,()[\]]/.test(text[index - 1] ?? "");
}

/**
 * Score one query word against one text. Higher is better; null means no match.
 * Exact > prefix > word start > substring > fuzzy subsequence.
 */
export function scoreWord(text: string, word: string): number | null {
  if (!word) return 0;
  if (!text) return null;
  if (text === word) return 120;
  if (text.startsWith(word)) return 90;
  const at = text.indexOf(word);
  if (at >= 0) return isBoundary(text, at) ? 70 : 50;

  // Subsequence: every character of the word appears in order.
  let cursor = 0;
  let first = -1;
  let gaps = 0;
  let boundaryHits = 0;
  let previous = -2;
  for (const ch of word) {
    const found = text.indexOf(ch, cursor);
    if (found < 0) return null;
    if (first < 0) first = found;
    if (previous >= 0 && found !== previous + 1) gaps += 1;
    if (isBoundary(text, found)) boundaryHits += 1;
    previous = found;
    cursor = found + 1;
  }
  // Very loose matches on long text are noise; keep the letters reasonably close.
  const span = previous - first + 1;
  if (span > word.length * 3) return null;
  return Math.max(1, 30 - gaps * 4 + boundaryHits * 2 - Math.min(10, first));
}

/** Score an item for a query. Null when any query word fails to match. */
export function scorePaletteItem(item: PaletteItem, query: string): number | null {
  const words = paletteQueryWords(query);
  if (words.length === 0) return 0;
  const label = normalize(item.label);
  const extra = normalize(`${item.kindLabel} ${item.section} ${item.keywords}`);
  let total = 0;
  for (const word of words) {
    const onLabel = scoreWord(label, word);
    const onExtra = scoreWord(extra, word);
    if (onLabel === null && onExtra === null) return null;
    const labelScore = onLabel ?? -1;
    const extraScore = onExtra === null ? -1 : Math.round(onExtra * 0.45);
    total += Math.max(labelScore, extraScore);
  }
  return total;
}

const KIND_ORDER: Record<PaletteKind, number> = { category: 0, panel: 1, builder: 2, card: 3 };

/**
 * Filter and rank. With an empty query, show categories, panels and builders (not every card).
 * Ties keep the registry order, with categories and panels ahead of cards.
 */
export function filterPaletteItems(items: readonly PaletteItem[], query: string, limit = 50): PaletteItem[] {
  if (paletteQueryWords(query).length === 0) {
    return items.filter((item) => item.kind !== "card").slice(0, limit);
  }
  const scored: { item: PaletteItem; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    const score = scorePaletteItem(item, query);
    if (score !== null) scored.push({ item, score, index });
  });
  scored.sort(
    (a, b) => b.score - a.score || KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] || a.index - b.index,
  );
  return scored.slice(0, limit).map((entry) => entry.item);
}

/** Next highlighted index for ArrowUp / ArrowDown, wrapping around. */
export function movePaletteSelection(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}

/** True for the Ctrl-K / Cmd-K shortcut. */
export function isPaletteShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): boolean {
  if (event.altKey || event.shiftKey) return false;
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
}
