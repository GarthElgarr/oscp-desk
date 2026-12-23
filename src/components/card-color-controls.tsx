import { useState } from "react";
import {
  CARD_COLOR_PRESETS,
  cardColorPaint,
  normalizeCardHex,
} from "@/lib/card-color";
import { applyDeskCardColor } from "@/lib/desk-card-color";

const HEX_ERROR = "Use a 6-digit hex color such as #38bdf8.";

export function ColorCardButton({
  title,
  color,
  open,
  onClick,
}: {
  title: string;
  color?: string;
  open: boolean;
  onClick: () => void;
}) {
  const paint = cardColorPaint(color);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={`Color ${title}`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg px-3 text-sm text-muted"
    >
      {paint ? (
        <span
          className="size-2.5 shrink-0 rounded-full border border-border"
          style={{ background: paint.accent }}
          aria-hidden="true"
        />
      ) : null}
      Color
    </button>
  );
}

export function CardColorBar({
  cardId,
  color,
}: {
  cardId: string;
  color?: string;
}) {
  return <CardColorFields cardId={cardId} color={color ?? ""} live />;
}

export function CardColorFields({
  cardId,
  color,
  onColor,
  live = false,
}: {
  cardId?: string;
  color: string;
  onColor?: (value: string) => void;
  live?: boolean;
}) {
  const [draft, setDraft] = useState(color);
  const [error, setError] = useState("");
  const paint = cardColorPaint(normalizeCardHex(draft) ?? color);

  function commit(next: string) {
    setDraft(next);
    if (onColor) onColor(next);
    if (!live || !cardId) {
      setError("");
      return;
    }
    if (!next.trim()) {
      applyDeskCardColor(cardId, null);
      setError("");
      return;
    }
    const hex = normalizeCardHex(next);
    if (!hex) {
      setError(HEX_ERROR);
      return;
    }
    applyDeskCardColor(cardId, hex);
    setDraft(hex);
    setError("");
  }

  function applyHexInput(value: string) {
    setDraft(value);
    if (onColor) onColor(value);
    if (!value.trim()) {
      setError("");
      if (live && cardId) applyDeskCardColor(cardId, null);
      return;
    }
    const hex = normalizeCardHex(value);
    if (!hex) {
      setError(HEX_ERROR);
      return;
    }
    setError("");
    if (live && cardId) {
      applyDeskCardColor(cardId, hex);
      setDraft(hex);
      if (onColor) onColor(hex);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-bg px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-muted">
          <span className="font-mono text-xs tracking-wide">COLOR</span>
          <input
            type="color"
            aria-label="Pick a card color"
            value={paint?.accent ?? "#38bdf8"}
            onChange={(event) => commit(event.target.value)}
            className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <label className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-2">
          <span className="sr-only">RGB hex color</span>
          <input
            value={draft}
            onChange={(event) => applyHexInput(event.target.value)}
            onBlur={() => {
              const hex = normalizeCardHex(draft);
              if (hex) {
                setDraft(hex);
                if (onColor) onColor(hex);
              }
            }}
            placeholder="#38bdf8"
            spellCheck={false}
            maxLength={16}
            className="w-28 rounded-lg border border-border bg-surface px-2 py-1.5 font-mono text-xs text-fg outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => commit("")}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
        >
          Clear
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {CARD_COLOR_PRESETS.map((preset) => (
          <button
            key={preset.hex}
            type="button"
            title={preset.name}
            aria-label={`${preset.name} ${preset.hex}`}
            onClick={() => commit(preset.hex)}
            className="size-7 rounded-full border border-border"
            style={{ background: preset.hex }}
          />
        ))}
      </div>
      {error ? <p className="text-sm text-dead">{error}</p> : null}
    </div>
  );
}

export function CardColorDot({ color }: { color?: string }) {
  const paint = cardColorPaint(color);
  if (!paint) return null;
  return (
    <span
      className="inline-block size-2 shrink-0 rounded-full"
      style={{ background: paint.accent }}
      aria-hidden="true"
    />
  );
}
