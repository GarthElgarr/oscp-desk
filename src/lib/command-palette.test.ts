import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BUILDER_TABS } from "./builder-tabs.ts";
import {
  buildPaletteIndex,
  filterPaletteItems,
  isPaletteShortcut,
  movePaletteSelection,
  scoreWord,
  type PaletteItem,
} from "./command-palette.ts";
import { DESK_PLACES } from "./desk-places.ts";
const SECTIONS: string[] = (() => {
  const source = readFileSync(new URL("../data/methodology.ts", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("export const SECTIONS = ["), source.indexOf("] as const", source.indexOf("export const SECTIONS = [")));
  return [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1] ?? "");
})();

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

function index(cards: Parameters<typeof buildPaletteIndex>[0]["cards"] = []) {
  return buildPaletteIndex({ sections: SECTIONS, places: DESK_PLACES, cards });
}

test("builder tab registry matches the Builders tab strip", () => {
  const builders = read("../components/tool-builders.tsx");
  const union = builders.match(/export type ToolId = ([^;]+);/)?.[1] ?? "";
  const ids = [...union.matchAll(/"([a-z0-9]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 30);
  assert.deepEqual(
    BUILDER_TABS.map((tab) => tab.id),
    ids,
  );
  const labelsBlock = builders.slice(builders.indexOf("const LABELS"), builders.indexOf("};", builders.indexOf("const LABELS")));
  for (const tab of BUILDER_TABS) {
    const escaped = tab.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(labelsBlock, new RegExp(`\\b${tab.id}: "${escaped}"`), `${tab.id} label`);
  }
});

test("index covers every sidebar category, panel and all 30 builder tabs", () => {
  const items = index();
  const ids = items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const name of ["All", ...SECTIONS]) {
    assert.ok(items.some((item) => item.kind === "category" && item.section === name), `category ${name}`);
  }
  for (const name of ["Notes", "Loot", "Uploads", "Runs", "Nmap", "Scripts", "Builders"]) {
    assert.ok(items.some((item) => item.kind === "panel" && item.section === name), `panel ${name}`);
  }
  assert.ok(items.some((item) => item.section === "Report" && item.anchor === "panel-report"));
  assert.ok(items.some((item) => item.section === "Tunneling"));
  assert.ok(items.some((item) => item.section === "Active Directory"));
  const tools = new Set(items.filter((item) => item.tool).map((item) => item.tool));
  for (const tab of BUILDER_TABS) assert.ok(tools.has(tab.id), `builder ${tab.id}`);
  assert.equal(tools.size, 30);
  for (const id of ["ffuf", "dirs", "sqli", "bof", "client", "adhour"]) {
    const item = items.find((entry) => entry.id === `builder:${id}`);
    assert.ok(item, `${id} added from the builder registry`);
    assert.equal(item?.anchor, `builder-${id}`);
    assert.equal(item?.section, "Builders");
  }
  for (const label of ["curl / HTTP request builder", "JWT decoder", "Google Dorks", "SQL Query"]) {
    assert.ok(items.some((item) => item.label === label), label);
  }
});

test("index keeps the sidebar order and includes cards", () => {
  const items = buildPaletteIndex({
    sections: ["Web", "Exam"],
    places: [],
    cards: [{ id: "x1", title: "My card", section: "Web", anchor: "card-x1", blob: "web my card" }],
  });
  const categories = items.filter((item) => item.kind === "category").map((item) => item.label);
  assert.deepEqual(categories, ["All", "Web", "Exam"]);
  const card = items.find((item) => item.kind === "card");
  assert.equal(card?.cardId, "x1");
  assert.equal(card?.kindLabel, "Web · card");
});

test("empty query lists categories, panels and builders but not cards", () => {
  const items = index([{ id: "c", title: "Card", section: "Web", anchor: "card-c", blob: "" }]);
  const shown = filterPaletteItems(items, "");
  assert.ok(shown.length > 30);
  assert.equal(shown.some((item) => item.kind === "card"), false);
  assert.equal(shown[0]?.label, "All");
  assert.equal(filterPaletteItems(items, "   ").length, shown.length);
});

test("fuzzy matching ranks exact and prefix hits first", () => {
  const items = index([
    { id: "r1", title: "Reporting notes", section: "Report", anchor: "card-r1", blob: "" },
  ]);
  const report = filterPaletteItems(items, "report");
  assert.equal(report[0]?.label, "Report");
  const nmap = filterPaletteItems(items, "nmap");
  assert.ok(nmap.length >= 2);
  assert.ok(nmap[0]?.label.toLowerCase().startsWith("nmap"));

  // Subsequence match: "gdrks" finds Google Dorks.
  const fuzzy = filterPaletteItems(items, "gdrks");
  assert.ok(fuzzy.some((item) => item.label === "Google Dorks"));
  // Every word must match.
  const both = filterPaletteItems(items, "jwt decoder");
  assert.equal(both[0]?.label, "JWT decoder");
  assert.equal(filterPaletteItems(items, "jwt zzzzzqqq").length, 0);
  assert.equal(filterPaletteItems(items, "qqqqxxxxzzzz").length, 0);
});

test("builder keywords find tabs by tool name", () => {
  const items = index();
  assert.ok(filterPaletteItems(items, "gobuster").some((item) => item.tool === "dirs"));
  assert.ok(filterPaletteItems(items, "buffer").some((item) => item.tool === "bof"));
  assert.ok(filterPaletteItems(items, "encode").some((item) => item.tool === "codec"));
  assert.ok(filterPaletteItems(items, "hash modes").some((item) => item.tool === "hashmode"));
});

test("scoreWord orders match quality", () => {
  assert.equal(scoreWord("report", "report"), 120);
  assert.ok((scoreWord("reports", "rep") ?? 0) > (scoreWord("my report", "rep") ?? 0));
  assert.ok((scoreWord("my report", "rep") ?? 0) > (scoreWord("prep", "rep") ?? 0));
  assert.equal(scoreWord("report", "xyz"), null);
  assert.equal(scoreWord("", "a"), null);
});

test("limit caps the result list", () => {
  const items = index();
  assert.equal(filterPaletteItems(items, "", 5).length, 5);
  assert.ok(filterPaletteItems(items, "e", 3).length <= 3);
});

test("arrow keys wrap the selection", () => {
  assert.equal(movePaletteSelection(0, 1, 3), 1);
  assert.equal(movePaletteSelection(2, 1, 3), 0);
  assert.equal(movePaletteSelection(0, -1, 3), 2);
  assert.equal(movePaletteSelection(0, 1, 0), 0);
});

test("Ctrl-K and Cmd-K are the shortcut", () => {
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false }), true);
  assert.equal(isPaletteShortcut({ key: "K", ctrlKey: false, metaKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: false, metaKey: false }), false);
  assert.equal(isPaletteShortcut({ key: "j", ctrlKey: true, metaKey: false }), false);
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: true }), false);
});

test("palette component is keyboard-first, accessible, and adds no animations or innerHTML", () => {
  const component = read("../components/command-palette.tsx");
  for (const needle of [
    'role="dialog"',
    'aria-modal="true"',
    'role="combobox"',
    'role="listbox"',
    'role="option"',
    "aria-activedescendant",
    '"Escape"',
    '"ArrowDown"',
    '"ArrowUp"',
    '"Enter"',
    '"Tab"',
    "isPaletteShortcut",
  ]) {
    assert.ok(component.includes(needle), needle);
  }
  assert.equal(component.includes("innerHTML"), false);
  assert.equal(/animate-|@keyframes|transition/.test(component), false);
  const desk = read("../components/method-desk.tsx");
  assert.match(desk, /<CommandPalette items=\{paletteItems\} onNavigate=\{openPaletteItem\} \/>/);
  assert.match(desk, /buildPaletteIndex\(\{ sections: sidebarSections, places: DESK_PLACES, cards \}\)/);
  const item: PaletteItem | null = null;
  assert.equal(item, null);
});
