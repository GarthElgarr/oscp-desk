import { useState } from "react";
import { CardColorFields } from "@/components/card-color-controls";
import { CARD_FIELDS, type CardField, type CardText } from "@/lib/card-edits";
import { normalizeCardHex } from "@/lib/card-color";
import { applyDeskCardColor } from "@/lib/desk-card-color";
import {
  CUSTOM_CARD_SECTIONS,
  emptyCustomCardInput,
  isCustomCardSection,
  saveNewCustomCard,
  type CustomCardInput,
} from "@/lib/custom-cards";

const LABELS: Record<CardField, string> = {
  title: "Title",
  look: "What this check is",
  cmd: "Command",
  why: "What it does",
  alive: "Pursue",
  dead: "Stop",
  next: "Next",
};

function toDraft(input: CustomCardInput): CardText {
  return {
    title: input.title,
    look: input.look,
    cmd: input.cmd,
    why: input.why,
    alive: input.alive,
    dead: input.dead,
    next: input.next,
  };
}

export function CustomCardForm({
  initial,
  showSection,
  saveLabel,
  onSave,
  onCancel,
}: {
  initial: CustomCardInput;
  showSection: boolean;
  saveLabel: string;
  onSave: (input: CustomCardInput) => string | null;
  onCancel: () => void;
}) {
  const [section, setSection] = useState(initial.section);
  const [draft, setDraft] = useState<CardText>(toDraft(initial));
  const [color, setColor] = useState(initial.color ?? "");
  const [error, setError] = useState("");

  function setField(field: CardField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const nextSection = isCustomCardSection(section) ? section : initial.section;
        const trimmed = color.trim();
        if (trimmed && !normalizeCardHex(trimmed)) {
          setError("Use a 6-digit hex color such as #38bdf8.");
          return;
        }
        const message = onSave({ ...draft, section: nextSection, color: trimmed ? (normalizeCardHex(trimmed) ?? "") : "" });
        if (message) setError(message);
        else setError("");
      }}
    >
      {showSection ? (
        <label className="block">
          <span className="font-mono text-xs tracking-wide text-muted">SECTION</span>
          <select
            value={section}
            onChange={(event) => setSection(event.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none"
          >
            {CUSTOM_CARD_SECTIONS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {CARD_FIELDS.map((field) => (
        <label key={field} className="block">
          <span className="font-mono text-xs tracking-wide text-muted">{LABELS[field].toUpperCase()}</span>
          {field === "title" ? (
            <input
              value={draft.title}
              maxLength={300}
              onChange={(event) => setField("title", event.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none"
            />
          ) : (
            <textarea
              value={draft[field]}
              maxLength={20000}
              rows={field === "cmd" || field === "look" || field === "why" ? 6 : 3}
              onChange={(event) => setField(field, event.target.value)}
              spellCheck={field !== "cmd"}
              className={
                "mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none " +
                (field === "cmd" ? "font-mono text-xs leading-relaxed" : "")
              }
            />
          )}
        </label>
      ))}
      <div>
        <span className="font-mono text-xs tracking-wide text-muted">COLOR</span>
        <div className="mt-1">
          <CardColorFields color={color} onColor={setColor} />
        </div>
      </div>
      {error ? <p className="text-sm text-dead">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
        >
          {saveLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddCustomCardPanel({
  section,
  onCreated,
  open: openProp,
  onOpenChange,
}: {
  section: string;
  onCreated: (id: string, cardSection: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolled, setUncontrolled] = useState(false);
  const open = openProp ?? uncontrolled;
  function setOpen(next: boolean) {
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  }
  const defaultSection = isCustomCardSection(section) ? section : "Exam";
  const showSection = section === "All" || !isCustomCardSection(section);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-14 w-full items-center justify-center rounded-lg border border-dashed border-border bg-surface px-4 text-sm text-muted hover:text-fg"
      >
        Click to add card
      </button>
    );
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Custom card</p>
        <h2 className="text-lg font-semibold">Add a card</h2>
        <p className="mt-1 text-sm text-muted">
          Title is required. The other fields match a built-in card. Use placeholders such as {"<ip>"} and {"<KALI>"}.
        </p>
      </div>
      <div className="px-4 py-4">
        <CustomCardForm
          initial={emptyCustomCardInput(defaultSection)}
          showSection={showSection}
          saveLabel="Save card"
          onCancel={() => setOpen(false)}
          onSave={(input) => {
            const result = saveNewCustomCard(input);
            if (result.error) return result.error;
            if (result.id) {
              applyDeskCardColor(result.id, input.color?.trim() ? input.color : null);
              onCreated(result.id, input.section);
            }
            setOpen(false);
            return null;
          }}
        />
      </div>
    </article>
  );
}
