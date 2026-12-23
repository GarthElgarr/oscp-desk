import assert from "node:assert/strict";
import test from "node:test";
import {
  getCardLayout,
  installBuiltinCards,
  installCardLayoutStorage,
  reloadCardLayout,
  resetCardLayout,
} from "./card-layout.ts";
import {
  getCustomCards,
  installCustomCardStorage,
  reloadCustomCards,
  resetCustomCards,
  saveNewCustomCard,
} from "./custom-cards.ts";
import { applyDeskCardColor, resolvedCardColor } from "./desk-card-color.ts";

installBuiltinCards([
  { id: "exam-order", section: "Exam", title: "Order of work" },
  { id: "lin-kernel", section: "Linux", title: "Kernel" },
]);

const layoutBag = new Map<string, string>();
const customBag = new Map<string, string>();

function memory(bag: Map<string, string>) {
  return {
    getItem(key: string) {
      return bag.has(key) ? (bag.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      bag.set(key, value);
    },
    removeItem(key: string) {
      bag.delete(key);
    },
  };
}

function resetLive() {
  layoutBag.clear();
  customBag.clear();
  installCardLayoutStorage(memory(layoutBag));
  installCustomCardStorage(memory(customBag));
  reloadCardLayout();
  reloadCustomCards();
  resetCardLayout();
  resetCustomCards();
}

test("a built-in card color can be set, normalized, and cleared", () => {
  resetLive();
  try {
    assert.equal(applyDeskCardColor("exam-order", "38BDF8"), null);
    assert.equal(getCardLayout().colors["exam-order"], "#38bdf8");
    assert.equal(resolvedCardColor("exam-order"), "#38bdf8");
    assert.equal(applyDeskCardColor("exam-order", "not-a-color"), "Use a 6-digit hex color such as #38bdf8.");
    assert.equal(getCardLayout().colors["exam-order"], "#38bdf8");
    assert.equal(applyDeskCardColor("exam-order", null), null);
    assert.equal(getCardLayout().colors["exam-order"], undefined);
    assert.equal(resolvedCardColor("exam-order"), undefined);
  } finally {
    installCardLayoutStorage(null);
    installCustomCardStorage(null);
  }
});

test("a custom card color is stored on the card and in the layout map", () => {
  resetLive();
  try {
    const created = saveNewCustomCard({
      section: "Linux",
      title: "Writable service binary",
      look: "A service runs from a path the current user can write.",
      cmd: "ls -l <writable-binary>",
      why: "Placeholder only.",
      alive: "Writable.",
      dead: "Not writable.",
      next: "Read the unit file.",
      color: "#34d399",
    });
    assert.equal(created.error, null);
    assert.equal(getCustomCards().cards[0]?.color, "#34d399");
    assert.equal(applyDeskCardColor(created.id!, "fb7185"), null);
    assert.equal(getCustomCards().cards[0]?.color, "#fb7185");
    assert.equal(getCardLayout().colors[created.id!], "#fb7185");
    assert.equal(resolvedCardColor(created.id!), "#fb7185");
    assert.equal(applyDeskCardColor(created.id!, ""), null);
    assert.equal(getCustomCards().cards[0]?.color, undefined);
    assert.equal(getCardLayout().colors[created.id!], undefined);
  } finally {
    installCardLayoutStorage(null);
    installCustomCardStorage(null);
  }
});
