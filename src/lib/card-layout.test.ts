import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_LAYOUT_KEY,
  emptyCardLayout,
  exportCardLayout,
  getCardLayout,
  hideBuiltInCard,
  hideCard,
  importCardLayout,
  installBuiltinCards,
  installCardLayoutStorage,
  layoutHasAny,
  moveCard,
  moveCardInSection,
  moveSection,
  moveSidebarSection,
  orderedCardIds,
  orderedSections,
  parseCardLayout,
  reloadCardLayout,
  resetCardLayout,
  resetSectionOrder,
  restoreAllHidden,
  restoreBuiltInCard,
  restoreCard,
  saveCardColor,
  serialiseCardLayout,
  setCardLayoutColor,
  visibleCardIds,
} from "./card-layout.ts";

const BUILTIN = [
  { id: "exam-order", section: "Exam", title: "Order of work" },
  { id: "exam-set", section: "Exam", title: "A set, not one host" },
  { id: "lin-kernel", section: "Linux", title: "Kernel" },
  { id: "lin-sudo", section: "Linux", title: "sudo" },
];

installBuiltinCards(BUILTIN);

test("factory layout keeps methodology section order and built-in card order", () => {
  const doc = emptyCardLayout();
  assert.equal(orderedSections(doc)[0], "Exam");
  assert.equal(orderedSections(doc).includes("Linux"), true);
  const exam = orderedCardIds(doc, "Exam", []);
  assert.equal(exam[0], "exam-order");
  assert.equal(layoutHasAny(doc), false);
});

test("hiding a built-in card drops it from the visible list and restore brings it back", () => {
  let doc = hideBuiltInCard(emptyCardLayout(), "exam-order");
  assert.deepEqual(doc.hidden, ["exam-order"]);
  assert.equal(visibleCardIds(doc, "Exam", []).includes("exam-order"), false);
  assert.equal(hideBuiltInCard(doc, "ucard-notbuiltin").hidden.length, 1);
  doc = restoreBuiltInCard(doc, "exam-order");
  assert.deepEqual(doc.hidden, []);
  doc = hideBuiltInCard(hideBuiltInCard(emptyCardLayout(), "exam-order"), "exam-set");
  doc = restoreAllHidden(doc);
  assert.deepEqual(doc.hidden, []);
});

test("cards can move up and down inside a section, including a custom card", () => {
  const custom = ["ucard-linux01"];
  let doc = emptyCardLayout();
  const before = visibleCardIds(doc, "Linux", custom);
  assert.equal(before.includes("ucard-linux01"), true);
  const first = before[0]!;
  const second = before[1]!;
  doc = moveCard(doc, "Linux", custom, second, -1);
  const after = visibleCardIds(doc, "Linux", custom);
  assert.equal(after[0], second);
  assert.equal(after[1], first);
  doc = moveCard(doc, "Linux", custom, "ucard-linux01", -1);
  const movedCustom = visibleCardIds(doc, "Linux", custom);
  assert.equal(movedCustom[movedCustom.length - 2], "ucard-linux01");
  assert.equal(moveCard(doc, "Linux", custom, movedCustom[0]!, -1), doc);
});

test("methodology sections can move in the sidebar and reset to factory order", () => {
  let doc = moveSection(emptyCardLayout(), "Linux", -1);
  const order = orderedSections(doc);
  assert.equal(order.indexOf("Linux") < order.indexOf("Windows"), true);
  assert.equal(order.indexOf("Linux") < order.indexOf("Commands"), true);
  doc = resetSectionOrder(doc);
  assert.deepEqual(orderedSections(doc).slice(0, 3), ["Exam", "Recon", "Services"]);
});

test("layout JSON skips unknown ids and still loads a missing order", () => {
  const parsed = parseCardLayout(
    JSON.stringify({
      hidden: ["exam-order", "nope id", "exam-order"],
      cardOrder: { Linux: ["lin-kernel", "lin-kernel"], Loot: ["nope"] },
      sectionOrder: ["Linux", "Nope", "Linux"],
    }),
  );
  assert.deepEqual(parsed.hidden, ["exam-order"]);
  assert.deepEqual(parsed.cardOrder.Linux, ["lin-kernel"]);
  assert.equal(parsed.cardOrder.Loot, undefined);
  assert.deepEqual(parsed.sectionOrder, ["Linux"]);
  assert.deepEqual(parseCardLayout("not json"), emptyCardLayout());
  assert.equal(serialiseCardLayout(parsed).includes("exam-order"), true);
  assert.deepEqual(parsed.colors, {});
});

test("card colors persist as lowercase hex and reject invalid values", () => {
  let doc = setCardLayoutColor(emptyCardLayout(), "exam-order", "38BDF8");
  assert.equal(doc.colors["exam-order"], "#38bdf8");
  doc = setCardLayoutColor(doc, "exam-order", "#38bdf8; background:red");
  assert.equal(doc.colors["exam-order"], "#38bdf8");
  doc = setCardLayoutColor(doc, "lin-kernel", "#34d399");
  const parsed = parseCardLayout(
    JSON.stringify({
      hidden: [],
      cardOrder: {},
      sectionOrder: [],
      colors: {
        "exam-order": "#38BDF8",
        "lin-kernel": "url(javascript:alert(1))",
        "nope id": "#fb7185",
        "exam-set": "34d399",
      },
    }),
  );
  assert.equal(parsed.colors["exam-order"], "#38bdf8");
  assert.equal(parsed.colors["exam-set"], "#34d399");
  assert.equal(parsed.colors["lin-kernel"], undefined);
  assert.equal(parsed.colors["nope id"], undefined);
  doc = setCardLayoutColor(doc, "exam-order", null);
  assert.equal(doc.colors["exam-order"], undefined);
  assert.equal(layoutHasAny(doc), true);
});

test("saved layout persists, exports, imports, and resets", () => {
  const data = new Map<string, string>();
  installCardLayoutStorage({
    getItem(key) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  });
  try {
    hideCard("exam-order");
    moveCardInSection("Exam", [], "exam-set", -1);
    moveSidebarSection("Report", -1);
    saveCardColor("lin-kernel", "#fbbf24");
    assert.equal(data.has(CARD_LAYOUT_KEY), true);
    reloadCardLayout();
    assert.equal(getCardLayout().hidden.includes("exam-order"), true);
    assert.equal(getCardLayout().colors["lin-kernel"], "#fbbf24");
    const exported = exportCardLayout();
    restoreCard("exam-order");
    resetCardLayout();
    const imported = importCardLayout(exported);
    assert.equal(imported.ok, true);
    assert.equal(getCardLayout().hidden.includes("exam-order"), true);
    assert.equal(getCardLayout().colors["lin-kernel"], "#fbbf24");
    const bad = importCardLayout("[]");
    assert.equal(bad.ok, false);
    resetCardLayout();
    assert.equal(data.has(CARD_LAYOUT_KEY), false);
  } finally {
    installCardLayoutStorage(null);
  }
});
