import { CARD_FIELDS, type CardField, type CardText } from "@/lib/card-edits";

const LABELS: Record<CardField, string> = {
  title: "Title",
  look: "What this check is",
  cmd: "Command",
  why: "What it does",
  alive: "Pursue",
  dead: "Stop",
  next: "Next",
};

export function EditedPill() {
  return (
    <span className="inline-flex items-center rounded-full border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
      Edited
    </span>
  );
}

export function CustomPill() {
  return (
    <span className="inline-flex items-center rounded-full border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
      Custom
    </span>
  );
}

export function EditCardButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
    >
      Edit card
    </button>
  );
}

export function CardEditForm({
  draft,
  onChange,
  onSave,
  onCancel,
  onReset,
  hideReset = false,
}: {
  draft: CardText;
  onChange: (field: CardField, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onReset: () => void;
  hideReset?: boolean;
}) {
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      {CARD_FIELDS.map((field) => (
        <label key={field} className="block">
          <span className="font-mono text-xs tracking-wide text-muted">{LABELS[field].toUpperCase()}</span>
          {field === "title" ? (
            <input
              value={draft.title}
              maxLength={20000}
              onChange={(event) => onChange("title", event.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none"
            />
          ) : (
            <textarea
              value={draft[field]}
              maxLength={20000}
              rows={field === "cmd" || field === "look" || field === "why" ? 6 : 3}
              onChange={(event) => onChange(field, event.target.value)}
              spellCheck={field !== "cmd"}
              className={
                "mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg outline-none " +
                (field === "cmd" ? "font-mono text-xs leading-relaxed" : "")
              }
            />
          )}
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
        >
          Cancel
        </button>
        {hideReset ? null : (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
          >
            Reset to factory
          </button>
        )}
      </div>
    </form>
  );
}
