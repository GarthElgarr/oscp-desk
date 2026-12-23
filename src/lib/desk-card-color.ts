/**
 * Apply a card color to the layout map, and to a custom card when the id is
 * one. Built-in cards keep color only in the layout document.
 */

import { normalizeCardHex } from "./card-color.ts";
import { getCardLayout, saveCardColor, type CardLayoutDocument } from "./card-layout.ts";
import {
  getCustomCards,
  isCustomCardId,
  setCustomCardColor,
  type CustomCardsDocument,
} from "./custom-cards.ts";

export function resolvedCardColor(
  id: string,
  layout: CardLayoutDocument = getCardLayout(),
  custom: CustomCardsDocument = getCustomCards(),
): string | undefined {
  const fromLayout = layout.colors[id];
  if (fromLayout) return fromLayout;
  return custom.cards.find((card) => card.id === id)?.color;
}

/**
 * Set or clear a card color.
 * `raw` of null or blank clears. An invalid hex returns an error and writes nothing.
 */
export function applyDeskCardColor(id: string, raw: string | null): string | null {
  if (raw === null || raw.trim() === "") {
    saveCardColor(id, null);
    if (isCustomCardId(id)) setCustomCardColor(id, null);
    return null;
  }
  const color = normalizeCardHex(raw);
  if (!color) return "Use a 6-digit hex color such as #38bdf8.";
  saveCardColor(id, color);
  if (isCustomCardId(id)) setCustomCardColor(id, color);
  return null;
}
