import { exportCardTemplate } from "@/lib/card-pack";
import { downloadJson } from "@/lib/card-files";
import {
  hiddenBuiltInCards,
  restoreCard,
  restoreHiddenCards,
  type CardLayoutDocument,
} from "@/lib/card-layout";

const button = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted";
const buttonOn = "inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg";

export function CardManageBar({
  hiddenCount,
  selectMode,
  adding,
  note,
  bad,
  onAdd,
  onUpload,
  onSelectMode,
  onShowHidden,
}: {
  hiddenCount: number;
  selectMode: boolean;
  adding: boolean;
  note: string;
  bad: boolean;
  onAdd: () => void;
  onUpload: (file: File) => void;
  onSelectMode: () => void;
  onShowHidden: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onAdd} className={adding ? buttonOn : button}>
          Add card
        </button>
        <label className={button + " cursor-pointer"}>
          Import cards
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onUpload(file);
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const file = exportCardTemplate();
            downloadJson(file.filename, file.json);
          }}
          className={button}
        >
          Download JSON template
        </button>
        <button type="button" aria-pressed={selectMode} onClick={onSelectMode} className={selectMode ? buttonOn : button}>
          {selectMode ? "Exporting cards" : "Export cards"}
        </button>
        {hiddenCount > 0 ? (
          <button type="button" onClick={onShowHidden} className={button}>
            Hidden cards ({hiddenCount}) / Restore
          </button>
        ) : null}
      </div>
      {note ? <p className={"text-sm " + (bad ? "text-dead" : "text-muted")}>{note}</p> : null}
    </div>
  );
}

export function HiddenCardsPanel({
  layout,
  onClose,
}: {
  layout: CardLayoutDocument;
  onClose: () => void;
}) {
  const rows = hiddenBuiltInCards(layout);
  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <p className="font-mono text-xs text-primary">Hidden cards</p>
          <h2 className="text-lg font-semibold">Restore a built-in card</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {rows.length > 0 ? (
            <button
              type="button"
              onClick={() => restoreHiddenCards()}
              className={button}
            >
              Restore all
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={button}>
            Close
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-2 px-4 py-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">No built-in cards are hidden.</p>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0">
                <p className="font-mono text-xs text-primary">{row.section}</p>
                <p className="text-sm text-fg">{row.title}</p>
              </div>
              <button type="button" onClick={() => restoreCard(row.id)} className={button}>
                Restore
              </button>
            </div>
          ))
        )}
      </div>
    </article>
  );
}

export function SelectCardsBar({
  selectedCount,
  sectionLabel,
  sectionCount,
  onSelectSection,
  onClear,
  onDownload,
  onExportSection,
}: {
  selectedCount: number;
  sectionLabel: string;
  sectionCount: number;
  onSelectSection: () => void;
  onClear: () => void;
  onDownload: () => void;
  onExportSection: () => void;
}) {
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-primary bg-raised px-3 py-3">
      <p className="font-mono text-sm text-fg">{selectedCount} selected</p>
      <button type="button" onClick={onSelectSection} className={button}>
        Select all in {sectionLabel}
      </button>
      <button type="button" onClick={onClear} className={button}>
        Clear
      </button>
      <button
        type="button"
        onClick={onExportSection}
        disabled={sectionCount === 0}
        className={button + " disabled:opacity-40"}
      >
        Export {sectionLabel} ({sectionCount})
      </button>
      <button
        type="button"
        onClick={onDownload}
        disabled={selectedCount === 0}
        className={buttonOn + " disabled:opacity-40"}
      >
        Export selected ({selectedCount})
      </button>
    </div>
  );
}

export function CardMoveButtons({
  title,
  canUp,
  canDown,
  onUp,
  onDown,
}: {
  title: string;
  canUp: boolean;
  canDown: boolean;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onUp}
        disabled={!canUp}
        aria-label={`Move ${title} up`}
        className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-2 text-xs text-muted disabled:opacity-40"
      >
        Move up
      </button>
      <button
        type="button"
        onClick={onDown}
        disabled={!canDown}
        aria-label={`Move ${title} down`}
        className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-2 text-xs text-muted disabled:opacity-40"
      >
        Move down
      </button>
    </div>
  );
}

export function HideCardButton({ title, onHide }: { title: string; onHide: () => void }) {
  return (
    <button
      type="button"
      onClick={onHide}
      aria-label={`Hide ${title}`}
      className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
    >
      Hide card
    </button>
  );
}

export function CardSelectBox({
  title,
  checked,
  onChange,
}: {
  title: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-11 items-center px-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={`Select ${title}`}
        className="size-4 accent-[var(--color-primary)]"
      />
    </label>
  );
}

export function SidebarReorderBar({
  reordering,
  onToggle,
  onReset,
}: {
  reordering: boolean;
  onToggle: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-2 lg:w-full">
      <button type="button" aria-pressed={reordering} onClick={onToggle} className={reordering ? buttonOn : button}>
        {reordering ? "Done reordering" : "Reorder"}
      </button>
      {reordering ? (
        <button type="button" onClick={onReset} className={button}>
          Reset order
        </button>
      ) : null}
    </div>
  );
}

export function SidebarSectionRow({
  label,
  count,
  active,
  reordering,
  canUp,
  canDown,
  onClick,
  onUp,
  onDown,
}: {
  label: string;
  count: number;
  active: boolean;
  reordering: boolean;
  canUp: boolean;
  canDown: boolean;
  onClick: () => void;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <div className="flex shrink-0 items-stretch gap-1 lg:w-full">
      <button
        type="button"
        onClick={onClick}
        className={
          "flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm " +
          (active ? "border-primary bg-raised text-fg" : "border-border bg-surface text-muted hover:text-fg")
        }
      >
        <span>{label}</span>
        <span className="font-mono text-xs">{count}</span>
      </button>
      {reordering ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onUp}
            disabled={!canUp}
            aria-label={`Move ${label} up`}
            className="inline-flex min-h-8 items-center rounded-lg border border-border px-2 text-xs text-muted disabled:opacity-40"
          >
            Up
          </button>
          <button
            type="button"
            onClick={onDown}
            disabled={!canDown}
            aria-label={`Move ${label} down`}
            className="inline-flex min-h-8 items-center rounded-lg border border-border px-2 text-xs text-muted disabled:opacity-40"
          >
            Down
          </button>
        </div>
      ) : null}
    </div>
  );
}
