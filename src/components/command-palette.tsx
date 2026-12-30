import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Search } from "lucide-react";
import {
  filterPaletteItems,
  isPaletteShortcut,
  movePaletteSelection,
  type PaletteItem,
} from "@/lib/command-palette";

/**
 * Global Ctrl-K / Cmd-K command palette. Keyboard-first: type to filter, arrows to move,
 * Enter to jump, Esc or a click outside to close.
 */
export function CommandPalette({
  items,
  onNavigate,
}: {
  items: readonly PaletteItem[];
  onNavigate: (item: PaletteItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [isMac, setIsMac] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const titleId = `${baseId}-title`;

  const results = useMemo(() => filterPaletteItems(items, query), [items, query]);
  const activeIndex = results.length === 0 ? -1 : Math.min(active, results.length - 1);

  useEffect(() => {
    setIsMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent));
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      setOpen((value) => {
        if (!value) {
          returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setQuery("");
          setActive(0);
        }
        return !value;
      });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-palette-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function close() {
    setOpen(false);
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target && document.contains(target)) target.focus();
  }

  function choose(item: PaletteItem | undefined) {
    if (!item) return;
    setOpen(false);
    returnFocus.current = null;
    onNavigate(item);
  }

  function onDialogKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(movePaletteSelection(activeIndex < 0 ? -1 : activeIndex, 1, results.length));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(movePaletteSelection(activeIndex < 0 ? 0 : activeIndex, -1, results.length));
      return;
    }
    if (event.key === "Home" && results.length > 0 && query === "") {
      event.preventDefault();
      setActive(0);
      return;
    }
    if (event.key === "End" && results.length > 0 && query === "") {
      event.preventDefault();
      setActive(results.length - 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(activeIndex >= 0 ? results[activeIndex] : undefined);
      return;
    }
    if (event.key === "Tab") {
      // Focus trap: the search box is the only tab stop while the palette is open.
      event.preventDefault();
      inputRef.current?.focus();
    }
  }

  const shortcut = isMac ? "⌘K" : "Ctrl K";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setQuery("");
          setActive(0);
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg px-3 text-sm text-muted hover:text-fg"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+K Meta+K"
        data-command-palette-trigger
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        Jump to…
        <kbd className="rounded border border-border bg-raised px-1.5 py-0.5 font-mono text-xs text-primary">{shortcut}</kbd>
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-bg/80 px-4 pt-[12vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          data-command-palette-backdrop
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={onDialogKeyDown}
            className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-primary bg-surface text-fg shadow-xl"
            data-command-palette
          >
            <h2 id={titleId} className="sr-only">
              Command palette
            </h2>
            <div className="flex items-center gap-2 border-b border-border px-3 py-2">
              <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                placeholder="Jump to a category, builder, panel or card…"
                className="w-full min-w-0 bg-transparent py-1 text-sm text-fg outline-none placeholder:text-muted"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={activeIndex >= 0 ? `${baseId}-opt-${activeIndex}` : undefined}
                aria-label="Search the desk"
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className="shrink-0 rounded border border-border bg-raised px-1.5 py-0.5 font-mono text-xs text-muted">Esc</kbd>
            </div>
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Results"
              className="desk-scroll min-h-0 flex-1 overflow-y-auto"
            >
              {results.length === 0 ? (
                <p className="px-3 py-4 text-sm text-muted" role="status">
                  Nothing matches. Try another word.
                </p>
              ) : (
                results.map((item, index) => {
                  const selected = index === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={`${baseId}-opt-${index}`}
                      role="option"
                      aria-selected={selected}
                      data-palette-index={index}
                      onMouseMove={() => {
                        if (!selected) setActive(index);
                      }}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(item)}
                      className={
                        "flex w-full min-w-0 cursor-pointer items-baseline gap-3 border-b border-border px-3 py-2 last:border-b-0 " +
                        (selected ? "bg-raised text-fg" : "text-fg")
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={"w-1 shrink-0 self-stretch rounded " + (selected ? "bg-primary" : "bg-transparent")}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                      <span className="shrink-0 font-mono text-xs text-primary">{item.kindLabel}</span>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-3 py-2 font-mono text-xs text-muted">
              <span>↑↓ move</span>
              <span>Enter jump</span>
              <span>Esc close</span>
              <span className="ml-auto">
                {results.length} {results.length === 1 ? "result" : "results"}
              </span>
            </div>
            <p className="sr-only" aria-live="polite">
              {results.length} {results.length === 1 ? "result" : "results"}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
