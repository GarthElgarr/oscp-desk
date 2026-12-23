/**
 * RGB hex colors for methodology cards.
 *
 * Stored values are always lowercase `#rrggbb`. Input may omit the leading
 * `#`. Anything that does not become a 6-digit hex is rejected so a color
 * can never be interpolated into CSS as an untrusted string.
 */

export const CARD_HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const CARD_COLOR_PRESETS = [
  { name: "Cyan", hex: "#38bdf8" },
  { name: "Emerald", hex: "#34d399" },
  { name: "Amber", hex: "#fbbf24" },
  { name: "Rose", hex: "#fb7185" },
  { name: "Violet", hex: "#a78bfa" },
  { name: "Orange", hex: "#fb923c" },
  { name: "Slate", hex: "#94a3b8" },
  { name: "Teal", hex: "#2dd4bf" },
] as const;

export type CardColorPaint = {
  accent: string;
  border: string;
  header: string;
  badge: string;
};

/** True only for a stored `#RRGGBB` value. */
export function isCardHex(value: string): boolean {
  return CARD_HEX_RE.test(value);
}

/**
 * Accept `#RRGGBB` or `RRGGBB`, with surrounding space.
 * Returns lowercase `#rrggbb`, or null when the value is not a 6-digit hex.
 */
export function normalizeCardHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!CARD_HEX_RE.test(withHash)) return null;
  return withHash.toLowerCase();
}

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16);
}

/**
 * Dark-mode paint for a validated hex. Returns null when the value is not a
 * stored card color, so callers never put an unchecked string into a style.
 */
export function cardPaintStyle(color: string | undefined, unsure: boolean) {
  const paint = cardColorPaint(color);
  if (!paint) return undefined;
  return {
    borderLeftWidth: 3,
    borderLeftStyle: "solid" as const,
    borderLeftColor: paint.accent,
    ...(unsure
      ? {}
      : {
          borderTopColor: paint.border,
          borderRightColor: paint.border,
          borderBottomColor: paint.border,
        }),
  };
}

export function cardHeaderStyle(color: string | undefined) {
  const paint = cardColorPaint(color);
  if (!paint) return undefined;
  return { background: paint.header };
}

export function cardColorPaint(value: unknown): CardColorPaint | null {
  const hex = typeof value === "string" && CARD_HEX_RE.test(value) ? value.toLowerCase() : normalizeCardHex(value);
  if (!hex || !CARD_HEX_RE.test(hex)) return null;
  const r = channel(hex, 1);
  const g = channel(hex, 3);
  const b = channel(hex, 5);
  return {
    accent: hex,
    border: `rgba(${r}, ${g}, ${b}, 0.42)`,
    header: `rgba(${r}, ${g}, ${b}, 0.10)`,
    badge: `rgba(${r}, ${g}, ${b}, 0.18)`,
  };
}
