import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_EDITS_KEY,
  cardKey,
  getCardEdits,
  reloadCardEdits,
  saveCard,
  type CardText,
} from "./card-edits.ts";
import {
  COMMAND_EDITS_KEY,
  addCustomTunnelStep,
  getCommandEdits,
  reloadCommandEdits,
  saveCommandOverride,
} from "./command-edits.ts";
import {
  CUSTOM_CARDS_KEY,
  getCustomCards,
  reloadCustomCards,
  saveNewCustomCard,
} from "./custom-cards.ts";
import {
  CARD_LAYOUT_KEY,
  getCardLayout,
  hideCard,
  installBuiltinCards,
  reloadCardLayout,
  saveCardColor,
} from "./card-layout.ts";

installBuiltinCards([
  { id: "exam-order", section: "Exam", title: "Order of work" },
  { id: "lin-kernel", section: "Linux", title: "Kernel" },
]);

import { DESK_GLOBALS_KEY, getGlobals, reloadGlobals, setGlobals } from "./desk-globals.ts";
import { SEARCH_NOTES_KEY } from "./desk-prefs.ts";
import { AD_HOUR_KEY, METHOD_DONE_KEY, METHOD_UNSURE_KEY } from "./desk-ticks.ts";
import {
  EXAM_FLAGS_KEY,
  getExamFlags,
  reloadExamFlags,
  setStandaloneFlag,
  updateExamFlags,
} from "./exam-flags.ts";
import { EXAM_LOCK_KEY, getExam, reloadExam, setExam } from "./exam-lock.ts";
import { LOOT_STORE_KEY, getLoot, reloadLoot, replaceLoot } from "./loot.ts";
import { MATRIX_COLOR_KEY, getMatrixColor, reloadMatrixColor, setMatrixColor } from "./matrix-color.ts";
import {
  NEW_BOX_EVENT,
  newBoxConfirmNote,
  newBoxDoneNote,
  resetNewBox,
} from "./new-box.ts";
import { NOTES_STORE_KEY, getNotes, reloadNotes, replaceNotes } from "./notes.ts";
import { REPORT_STORE_KEY, blankReport } from "./report-model.ts";

const bag = new Map<string, string>();
const dispatched: string[] = [];

const localStorage = {
  getItem(key: string) {
    return bag.has(key) ? bag.get(key)! : null;
  },
  setItem(key: string, value: string) {
    bag.set(key, value);
  },
  removeItem(key: string) {
    bag.delete(key);
  },
};

globalThis.localStorage = localStorage as unknown as Storage;
globalThis.window = {
  localStorage,
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent(event: Event) {
    dispatched.push(event.type);
    return true;
  },
} as unknown as Window & typeof globalThis;

const factory: CardText = {
  title: "Order of work",
  look: "Every host starts the same way.",
  cmd: "nmap -Pn -sC -sV -oA scans/quick <ip>",
  why: "The quick scan names versions. <ip> is a placeholder.",
  alive: "You can name the next single check.",
  dead: "You skipped UDP.",
  next: "Open Services for one open port.",
};

const method = cardKey("method", "exam-order");

function resetLive() {
  bag.clear();
  dispatched.length = 0;
  reloadCardEdits();
  reloadCustomCards();
  reloadCardLayout();
  reloadCommandEdits();
  reloadNotes();
  reloadLoot();
  reloadGlobals();
  reloadMatrixColor();
  reloadExam();
  reloadExamFlags();
}

function seedDesk() {
  saveCard(method, factory, { ...factory, cmd: "nmap -Pn -p- <ip>", why: "Edited why for <ip>." });
  const created = saveNewCustomCard({
    section: "Linux",
    title: "Writable service binary",
    look: "A service runs from a path the current user can write.",
    cmd: "ls -l <writable-binary>",
    why: "A writable unit file is a path to a higher user.",
    alive: "The path is writable.",
    dead: "The path is not writable.",
    next: "Check the service user.",
  });
  assert.equal(created.error, null);
  hideCard("lin-kernel");
  saveCardColor("exam-order", "#4696ff");
  assert.equal(
    saveCommandOverride(
      "builder:udp:all",
      { command: "udp-proto-scanner -p all 192.0.2.10" },
      { command: "udp-proto-scanner -p all <ip>" },
    ),
    null,
  );
  assert.equal(
    addCustomTunnelStep({
      title: "Check the route",
      side: "Kali",
      notes: "Placeholder only.",
      command: "ip route",
      tool: "ligolo",
    }),
    null,
  );
  replaceNotes([{ id: "box-1", title: "Box", body: "Look at port 80 on <ip>.", boxIp: "192.0.2.10" }]);
  replaceLoot([
    {
      id: "loot-1",
      user: "labuser",
      secret: "NOTREAL",
      kind: "pass",
      note: "placeholder",
      boxes: [],
      pass: "",
      locked: false,
    },
  ]);
  const report = blankReport();
  report.summary = "Placeholder summary for <ip>.";
  localStorage.setItem(REPORT_STORE_KEY, JSON.stringify(report));
  localStorage.setItem(METHOD_DONE_KEY, JSON.stringify(["exam-order"]));
  localStorage.setItem(METHOD_UNSURE_KEY, JSON.stringify(["recon-nmap"]));
  localStorage.setItem(AD_HOUR_KEY, JSON.stringify(["bloodhound"]));
  localStorage.setItem(SEARCH_NOTES_KEY, "Search notes for <ip>.");
  setMatrixColor("#4696ff");
  setGlobals({ localIp: "192.0.2.20", iface: "tun0", target: "192.0.2.10" });
  setExam({ on: true, host: "192.0.2.10", startedAt: 1_700_000_000_000 });
  updateExamFlags(setStandaloneFlag(getExamFlags(), 0, "local", true));
}

async function clearedRuns() {
  return null;
}

test("New box clears per-box working state and keeps customisations", async () => {
  resetLive();
  seedDesk();
  const edits = localStorage.getItem(CARD_EDITS_KEY);
  const custom = localStorage.getItem(CUSTOM_CARDS_KEY);
  const layout = localStorage.getItem(CARD_LAYOUT_KEY);
  const commands = localStorage.getItem(COMMAND_EDITS_KEY);
  const report = localStorage.getItem(REPORT_STORE_KEY);
  const exam = localStorage.getItem(EXAM_LOCK_KEY);
  const flags = localStorage.getItem(EXAM_FLAGS_KEY);
  const search = localStorage.getItem(SEARCH_NOTES_KEY);
  const matrix = localStorage.getItem(MATRIX_COLOR_KEY);

  const result = await resetNewBox(clearedRuns);
  assert.equal(result.ok, true);
  assert.equal(getGlobals().target, "");
  assert.equal(getGlobals().localIp, "192.0.2.20");
  assert.equal(getGlobals().iface, "tun0");
  assert.equal(getLoot().length, 0);
  assert.equal(getNotes().length, 0);
  assert.equal(localStorage.getItem(LOOT_STORE_KEY), "[]");
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), "[]");
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), null);
  assert.equal(localStorage.getItem(METHOD_UNSURE_KEY), null);
  assert.equal(localStorage.getItem(AD_HOUR_KEY), null);
  assert.equal(JSON.parse(localStorage.getItem(DESK_GLOBALS_KEY) ?? "{}").target, "");
  assert.equal(JSON.parse(localStorage.getItem(DESK_GLOBALS_KEY) ?? "{}").localIp, "192.0.2.20");

  assert.equal(localStorage.getItem(CARD_EDITS_KEY), edits);
  assert.equal(localStorage.getItem(CUSTOM_CARDS_KEY), custom);
  assert.equal(localStorage.getItem(CARD_LAYOUT_KEY), layout);
  assert.equal(localStorage.getItem(COMMAND_EDITS_KEY), commands);
  assert.equal(localStorage.getItem(REPORT_STORE_KEY), report);
  assert.equal(localStorage.getItem(EXAM_LOCK_KEY), exam);
  assert.equal(localStorage.getItem(EXAM_FLAGS_KEY), flags);
  assert.equal(localStorage.getItem(SEARCH_NOTES_KEY), search);
  assert.equal(localStorage.getItem(MATRIX_COLOR_KEY), matrix);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn -p- <ip>");
  assert.equal(getCustomCards().cards[0]?.title, "Writable service binary");
  assert.equal(getCardLayout().hidden.includes("lin-kernel"), true);
  assert.equal(getCardLayout().colors["exam-order"], "#4696ff");
  assert.equal(getCommandEdits().overrides["builder:udp:all"]?.command, "udp-proto-scanner -p all 192.0.2.10");
  assert.equal(getCommandEdits().tunnelSteps.length, 1);
  assert.equal(getExam().on, true);
  assert.equal(getExam().host, "192.0.2.10");
  assert.equal(getExamFlags().standalones[0]?.local, true);
  assert.equal(getMatrixColor(), "#4696ff");
  assert.equal(dispatched.includes(NEW_BOX_EVENT), true);
});

test("New box leaves working state alone when a run is still going", async () => {
  resetLive();
  seedDesk();
  const result = await resetNewBox(async () => "A run is still going. Stop it before clearing runs and loot files.");
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.error, /still going/);
  assert.equal(getGlobals().target, "192.0.2.10");
  assert.equal(getLoot().length, 1);
  assert.equal(getNotes().length, 1);
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), JSON.stringify(["exam-order"]));
});

test("New box confirmation names what clears and what stays", () => {
  const confirm = newBoxConfirmNote();
  assert.match(confirm, /Target IP/);
  assert.match(confirm, /loot/);
  assert.match(confirm, /notes/);
  assert.match(confirm, /saved runs/);
  assert.match(confirm, /methodology ticks/);
  assert.match(confirm, /Custom cards/);
  assert.match(confirm, /layout/);
  assert.match(confirm, /colors/);
  assert.match(confirm, /Kali IP/);
  assert.match(confirm, /exam lock/);
  assert.match(confirm, /exam flag tracker/);
  assert.match(newBoxDoneNote(), /Custom cards, layout, colors, Kali IP, and settings stayed/);
});
