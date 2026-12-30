import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_EDITS_KEY,
  cardKey,
  getCardEdits,
  reloadCardEdits,
  resetAllEdits,
  saveCard,
  subscribeCardEdits,
  type CardText,
} from "./card-edits.ts";
import {
  COMMAND_EDITS_KEY,
  addCustomTunnelStep,
  getCommandEdits,
  reloadCommandEdits,
  saveCommandOverride,
  subscribeCommandEdits,
} from "./command-edits.ts";
import {
  CUSTOM_CARDS_KEY,
  getCustomCards,
  reloadCustomCards,
  saveNewCustomCard,
  saveNewInCardCheck,
  subscribeCustomCards,
} from "./custom-cards.ts";
import {
  CARD_LAYOUT_KEY,
  getCardLayout,
  hideCard,
  installBuiltinCards,
  moveSidebarSection,
  reloadCardLayout,
  saveCardColor,
} from "./card-layout.ts";

installBuiltinCards([
  { id: "exam-order", section: "Exam", title: "Order of work" },
  { id: "exam-set", section: "Exam", title: "A set, not one host" },
  { id: "lin-kernel", section: "Linux", title: "Kernel" },
]);
import {
  DESK_BACKUP_APP,
  DESK_BACKUP_EVENT,
  DESK_BACKUP_SCHEMA,
  backupRestoredNote,
  backupSavedNote,
  exportDeskBackup,
  importDeskBackup,
  resetAllNote,
} from "./desk-backup.ts";
import { getGlobals, reloadGlobals, setGlobals, subscribeGlobals } from "./desk-globals.ts";
import { SEARCH_INTEREST_KEY, SEARCH_NOTES_KEY } from "./desk-prefs.ts";
import { NET_TRAFFIC_STYLE_KEY, readNetTrafficStyle, writeNetTrafficStyle } from "./net-traffic.ts";
import {
  AD_HOUR_KEY,
  AI_DONE_KEY,
  METHOD_DONE_KEY,
  METHOD_UNSURE_KEY,
  SAT_UNSURE_KEY,
} from "./desk-ticks.ts";
import {
  EXAM_FLAGS_KEY,
  countExamFlags,
  getExamFlags,
  readExamFlags,
  reloadExamFlags,
  setAdProof,
  setAdProofValue,
  setStandaloneFlag,
  setStandaloneLocalValue,
  setStandaloneNote,
  setStandaloneProofValue,
  updateExamFlags,
} from "./exam-flags.ts";
import { getExam, reloadExam, setExam } from "./exam-lock.ts";
import { LOOT_STORE_KEY, getLoot, reloadLoot, replaceLoot, subscribeLoot } from "./loot.ts";
import { getMatrixColor, reloadMatrixColor, setMatrixColor } from "./matrix-color.ts";
import { NOTES_STORE_KEY, getNotes, reloadNotes, replaceNotes, subscribeNotes } from "./notes.ts";
import { REPORT_EXTERNAL_EVENT, REPORT_STORE_KEY, blankReport } from "./report-model.ts";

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

const when = new Date(2026, 11, 18, 12, 0, 0);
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
  assert.equal(typeof created.id, "string");
  assert.equal(
    saveNewInCardCheck("exam-order", {
      title: "Confirm the quick scan finished",
      cmd: "ls scans/quick.nmap",
      notes: "Placeholder only.",
    }).error,
    null,
  );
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
  report.hosts[0]!.enumerationSteps = [{ id: "s1", text: "nmap -Pn <ip>", shots: [] }];
  localStorage.setItem(REPORT_STORE_KEY, JSON.stringify(report));
  localStorage.setItem(METHOD_DONE_KEY, JSON.stringify(["exam-order"]));
  localStorage.setItem(METHOD_UNSURE_KEY, JSON.stringify(["recon-nmap"]));
  localStorage.setItem(AI_DONE_KEY, JSON.stringify(["ai-order"]));
  localStorage.setItem(SAT_UNSURE_KEY, JSON.stringify(["sat-order"]));
  localStorage.setItem(AD_HOUR_KEY, JSON.stringify(["bloodhound"]));
  localStorage.setItem(SEARCH_INTEREST_KEY, JSON.stringify([{ id: "50383", note: "placeholder banner" }]));
  localStorage.setItem(SEARCH_NOTES_KEY, "Search notes for <ip>.");
  setMatrixColor("#4696ff");
  setGlobals({ localIp: "192.0.2.20", iface: "tun0", target: "192.0.2.10" });
  setExam({ on: false, host: "", startedAt: 0 });
  writeNetTrafficStyle("spectrum");
}

test("a v2 backup round-trips every desk section and refreshes live stores", () => {
  resetLive();
  seedDesk();
  const file = exportDeskBackup(when);
  assert.equal(file.filename, "oscp-desk-backup-2026-12-18.json");
  assert.equal(file.backup.schemaVersion, DESK_BACKUP_SCHEMA);
  assert.equal(file.backup.app, DESK_BACKUP_APP);
  assert.deepEqual(file.included, [
    "cardEdits",
    "customCards",
    "commandEdits",
    "notes",
    "loot",
    "report",
    "ticks",
    "preferences",
  ]);
  assert.equal(file.backup.cardLayout?.version, 1);
  assert.match(file.json, /nmap -Pn -p- <ip>/);
  assert.match(file.json, /Writable service binary/);
  assert.match(file.json, /192\.0\.2\.10/);
  assert.match(backupSavedNote(file.included), /card edits, custom cards, command edits, notes, loot, report, ticks, and preferences/);

  saveCard(method, factory, { ...factory, title: "Changed after backup" });
  replaceNotes([{ id: "box-2", title: "Later", body: "changed", boxIp: "" }]);
  replaceLoot([]);
  localStorage.setItem(METHOD_DONE_KEY, JSON.stringify(["other"]));
  setMatrixColor("#5aa878");
  writeNetTrafficStyle("terminal");

  let cardTicks = 0;
  let customTicks = 0;
  let commandTicks = 0;
  let noteTicks = 0;
  let lootTicks = 0;
  let globalTicks = 0;
  const stopCards = subscribeCardEdits(() => {
    cardTicks += 1;
  });
  const stopCustom = subscribeCustomCards(() => {
    customTicks += 1;
  });
  const stopCommands = subscribeCommandEdits(() => {
    commandTicks += 1;
  });
  const stopNotes = subscribeNotes(() => {
    noteTicks += 1;
  });
  const stopLoot = subscribeLoot(() => {
    lootTicks += 1;
  });
  const stopGlobals = subscribeGlobals(() => {
    globalTicks += 1;
  });
  dispatched.length = 0;

  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.legacy, false);
  assert.deepEqual(restored.restored, [
    "cardEdits",
    "customCards",
    "cardLayout",
    "commandEdits",
    "notes",
    "loot",
    "report",
    "ticks",
    "preferences",
    "examFlags",
    "examTimeline",
    "workspaces",
    "coverageDismissals",
  ]);
  assert.equal(cardTicks > 0, true);
  assert.equal(customTicks > 0, true);
  assert.equal(commandTicks > 0, true);
  assert.equal(noteTicks > 0, true);
  assert.equal(lootTicks > 0, true);
  assert.equal(globalTicks > 0, true);
  assert.equal(dispatched.includes(REPORT_EXTERNAL_EVENT), true);
  assert.equal(dispatched.includes(DESK_BACKUP_EVENT), true);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn -p- <ip>");
  assert.equal(getCustomCards().cards[0]?.title, "Writable service binary");
  assert.equal(getCustomCards().checks["exam-order"]?.[0]?.title, "Confirm the quick scan finished");
  assert.equal(getCommandEdits().overrides["builder:udp:all"]?.command, "udp-proto-scanner -p all 192.0.2.10");
  assert.equal(getCommandEdits().tunnelSteps[0]?.command, "ip route");
  assert.equal(getNotes()[0]?.body, "Look at port 80 on <ip>.");
  assert.equal(getLoot()[0]?.secret, "NOTREAL");
  assert.match(localStorage.getItem(REPORT_STORE_KEY) ?? "", /Placeholder summary for <ip>/);
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), JSON.stringify(["exam-order"]));
  assert.equal(localStorage.getItem(AD_HOUR_KEY), JSON.stringify(["bloodhound"]));
  assert.equal(getMatrixColor(), "#4696ff");
  assert.equal(getGlobals().target, "192.0.2.10");
  assert.equal(getExam().on, false);
  assert.equal(file.backup.preferences?.netTrafficStyle, "spectrum");
  assert.equal(readNetTrafficStyle(), "spectrum");
  assert.match(backupRestoredNote(restored), /Card edits, custom cards/);

  stopCards();
  stopCustom();
  stopCommands();
  stopNotes();
  stopLoot();
  stopGlobals();
});

test("a PR 37 backup restores cards and the report without wiping notes, loot, or custom cards", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const loot = localStorage.getItem(LOOT_STORE_KEY);
  const custom = localStorage.getItem(CUSTOM_CARDS_KEY);
  const ticks = localStorage.getItem(METHOD_DONE_KEY);
  const commands = localStorage.getItem(COMMAND_EDITS_KEY);
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { cmd: "nmap -Pn <ip>" } },
    storage: {
      [REPORT_STORE_KEY]: JSON.stringify({ hosts: [], summary: "legacy step <ip>" }),
    },
  });
  const restored = importDeskBackup(legacy);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.legacy, true);
  assert.deepEqual(restored.restored, ["cardEdits", "report"]);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn <ip>");
  assert.match(localStorage.getItem(REPORT_STORE_KEY) ?? "", /legacy step <ip>/);
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  assert.equal(localStorage.getItem(LOOT_STORE_KEY), loot);
  assert.equal(localStorage.getItem(CUSTOM_CARDS_KEY), custom);
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), ticks);
  assert.equal(localStorage.getItem(COMMAND_EDITS_KEY), commands);
  assert.match(backupRestoredNote(restored), /left unchanged/);
});

test("a PR 39 backup restores command edits and still leaves notes and loot alone", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const loot = localStorage.getItem(LOOT_STORE_KEY);
  const custom = localStorage.getItem(CUSTOM_CARDS_KEY);
  const commandDoc = {
    version: 1,
    overrides: { "builder:udp:all": { command: "udp-proto-scanner -p ntp 192.0.2.10" } },
    tunnelSteps: [
      {
        id: "croute01",
        title: "Legacy route",
        side: "Kali",
        notes: "",
        command: "ip route",
        tool: "chisel",
      },
    ],
  };
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { title: "Legacy order" } },
    storage: {
      [REPORT_STORE_KEY]: JSON.stringify({ hosts: [], summary: "pr39 <ip>" }),
      [COMMAND_EDITS_KEY]: JSON.stringify(commandDoc),
    },
  });
  const restored = importDeskBackup(legacy);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.legacy, true);
  assert.equal(getCardEdits()[method]?.title, "Legacy order");
  assert.equal(getCommandEdits().overrides["builder:udp:all"]?.command, "udp-proto-scanner -p ntp 192.0.2.10");
  assert.equal(getCommandEdits().tunnelSteps[0]?.title, "Legacy route");
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  assert.equal(localStorage.getItem(LOOT_STORE_KEY), loot);
  assert.equal(localStorage.getItem(CUSTOM_CARDS_KEY), custom);
});

test("a version 1 file with no schemaVersion still restores", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const legacy = JSON.stringify({
    version: 1,
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { why: "Version field only." } },
  });
  const restored = importDeskBackup(legacy);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(getCardEdits()[method]?.why, "Version field only.");
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
});

test("a future backup ignores unknown fields and restores every known section", () => {
  resetLive();
  seedDesk();
  replaceNotes([{ id: "box-keep", title: "Keep", body: "old", boxIp: "" }]);
  const future = {
    schemaVersion: 3,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    futureStore: { anything: true },
    cardEdits: {
      [method]: { cmd: "nmap -Pn -p 80 <ip>", extra: "ignored" },
    },
    notes: [{ id: "box-3", title: "Future", body: "from v3", boxIp: "192.0.2.30", color: "blue" }],
    loot: [
      {
        id: "loot-3",
        user: "labuser",
        secret: "NOTREAL",
        kind: "pass",
        note: "",
        boxes: [],
        pass: "",
        locked: false,
        extra: true,
      },
    ],
    ticks: { methodDone: ["exam-order"], mystery: ["nope"] },
    preferences: { searchNotes: "future notes", unknownPref: 1 },
  };
  const restored = importDeskBackup(JSON.stringify(future));
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.legacy, false);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn -p 80 <ip>");
  assert.equal(getNotes()[0]?.body, "from v3");
  assert.equal(getLoot()[0]?.id, "loot-3");
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), JSON.stringify(["exam-order"]));
  assert.equal(localStorage.getItem(SEARCH_NOTES_KEY), "future notes");
  assert.equal(getCustomCards().cards[0]?.title, "Writable service binary");
  assert.equal(getCommandEdits().tunnelSteps[0]?.command, "ip route");
});

test("an invalid section is skipped and the rest of a v2 file still restores", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const file = {
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardEdits: { [method]: { title: "Partial restore" } },
    notes: "not-a-list",
    loot: [
      {
        id: "loot-4",
        user: "labuser",
        secret: "NOTREAL",
        kind: "pass",
        note: "",
        boxes: [],
        pass: "",
        locked: false,
      },
    ],
  };
  const restored = importDeskBackup(JSON.stringify(file));
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.skipped.includes("notes"), true);
  assert.equal(getCardEdits()[method]?.title, "Partial restore");
  assert.equal(getLoot()[0]?.id, "loot-4");
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  assert.match(backupRestoredNote(restored), /notes could not be read/);
});

test("malformed JSON and a file that is not a desk backup are rejected", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const cards = localStorage.getItem(CARD_EDITS_KEY);
  const badJson = importDeskBackup("{");
  assert.equal(badJson.ok, false);
  if (badJson.ok) return;
  assert.equal(badJson.error, "That file is not JSON.");
  const notBackup = importDeskBackup(JSON.stringify({ hello: "world" }));
  assert.equal(notBackup.ok, false);
  if (notBackup.ok) return;
  assert.equal(notBackup.error, "That file is not a desk backup.");
  const arrayFile = importDeskBackup("[]");
  assert.equal(arrayFile.ok, false);
  if (arrayFile.ok) return;
  assert.equal(arrayFile.error, "That file is not a desk backup.");
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  assert.equal(localStorage.getItem(CARD_EDITS_KEY), cards);
});

test("a v2 backup round-trips hidden cards and sidebar order, and a v1 file leaves layout alone", () => {
  resetLive();
  seedDesk();
  hideCard("exam-order");
  moveSidebarSection("Linux", -1);
  const file = exportDeskBackup(when);
  assert.equal(file.included.includes("cardLayout"), true);
  assert.equal(file.backup.cardLayout?.hidden.includes("exam-order"), true);
  hideCard("exam-set");
  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restored.includes("cardLayout"), true);
  assert.deepEqual(getCardLayout().hidden, ["exam-order"]);
  const layout = localStorage.getItem(CARD_LAYOUT_KEY);
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { title: "Legacy order" } },
  });
  const legacyRestored = importDeskBackup(legacy);
  assert.equal(legacyRestored.ok, true);
  assert.equal(localStorage.getItem(CARD_LAYOUT_KEY), layout);
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  const v2NoLayout = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardEdits: { [method]: { title: "Still v2" } },
  });
  const v2Restored = importDeskBackup(v2NoLayout);
  assert.equal(v2Restored.ok, true);
  assert.equal(getCardEdits()[method]?.title, "Still v2");
  assert.equal(localStorage.getItem(CARD_LAYOUT_KEY), layout);
});

test("a v2 backup round-trips card colors, and an older layout file still restores", () => {
  resetLive();
  seedDesk();
  saveCardColor("exam-order", "#38bdf8");
  const customId = getCustomCards().cards[0]?.id;
  assert.equal(typeof customId, "string");
  saveCardColor(customId!, "#fb7185");
  const file = exportDeskBackup(when);
  assert.equal(file.included.includes("cardLayout"), true);
  assert.equal(file.backup.cardLayout?.colors["exam-order"], "#38bdf8");
  assert.equal(file.backup.cardLayout?.colors[customId!], "#fb7185");
  saveCardColor("exam-order", null);
  saveCardColor(customId!, null);
  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restored.includes("cardLayout"), true);
  assert.equal(getCardLayout().colors["exam-order"], "#38bdf8");
  assert.equal(getCardLayout().colors[customId!], "#fb7185");

  const older = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardLayout: {
      version: 1,
      hidden: ["exam-set"],
      cardOrder: {},
      sectionOrder: [],
    },
  });
  const olderRestored = importDeskBackup(older);
  assert.equal(olderRestored.ok, true);
  if (!olderRestored.ok) return;
  assert.equal(olderRestored.restored.includes("cardLayout"), true);
  assert.deepEqual(getCardLayout().hidden, ["exam-set"]);
  assert.deepEqual(getCardLayout().colors, {});
});

test("a v2 backup round-trips the exam flag tracker and a v1 file leaves it alone", () => {
  resetLive();
  seedDesk();
  let tracker = setStandaloneFlag(getExamFlags(), 0, "local", true);
  tracker = setStandaloneFlag(tracker, 0, "proof", true);
  tracker = setStandaloneNote(tracker, 1, "standalone-two");
  tracker = setStandaloneLocalValue(tracker, 0, "00000000000000000000000000000001");
  tracker = setStandaloneProofValue(tracker, 0, "00000000000000000000000000000002");
  tracker = setAdProof(tracker, "dc", true);
  tracker = setAdProofValue(tracker, "dc", "00000000000000000000000000000003");
  updateExamFlags(tracker);
  const file = exportDeskBackup(when);
  assert.equal(file.backup.schemaVersion, DESK_BACKUP_SCHEMA);
  assert.equal(file.included.includes("examFlags"), true);
  assert.equal(file.backup.examFlags?.standalones[0]?.local, true);
  assert.equal(file.backup.examFlags?.standalones[0]?.proof, true);
  assert.equal(file.backup.examFlags?.standalones[0]?.localValue, "00000000000000000000000000000001");
  assert.equal(file.backup.examFlags?.standalones[0]?.proofValue, "00000000000000000000000000000002");
  assert.equal(file.backup.examFlags?.standalones[1]?.note, "standalone-two");
  assert.equal(file.backup.examFlags?.ad[2]?.proof, true);
  assert.equal(file.backup.examFlags?.ad[2]?.proofValue, "00000000000000000000000000000003");
  assert.match(backupSavedNote(file.included), /exam flags/);

  updateExamFlags(setStandaloneFlag(getExamFlags(), 2, "proof", true));
  assert.equal(getExamFlags().standalones[2]?.proof, true);

  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restored.includes("examFlags"), true);
  assert.deepEqual(countExamFlags(getExamFlags()), { standalone: 2, ad: 1, total: 3 });
  assert.equal(getExamFlags().standalones[1]?.note, "standalone-two");
  assert.equal(getExamFlags().standalones[0]?.localValue, "00000000000000000000000000000001");
  assert.equal(getExamFlags().standalones[0]?.proofValue, "00000000000000000000000000000002");
  assert.equal(getExamFlags().standalones[2]?.proof, false);
  assert.equal(readExamFlags(localStorage).ad[2]?.proof, true);
  assert.equal(readExamFlags(localStorage).ad[2]?.proofValue, "00000000000000000000000000000003");

  const kept = localStorage.getItem(EXAM_FLAGS_KEY);
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { title: "Legacy order" } },
  });
  const legacyRestored = importDeskBackup(legacy);
  assert.equal(legacyRestored.ok, true);
  assert.equal(localStorage.getItem(EXAM_FLAGS_KEY), kept);
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);

  const v2NoFlags = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardEdits: { [method]: { title: "Still v2" } },
  });
  const v2Restored = importDeskBackup(v2NoFlags);
  assert.equal(v2Restored.ok, true);
  assert.equal(localStorage.getItem(EXAM_FLAGS_KEY), kept);
  assert.equal(getExamFlags().ad[2]?.proof, true);
});

test("a v2 backup that only has note, local, and proof still restores the exam flag tracker", () => {
  resetLive();
  seedDesk();
  const olderFlags = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    examFlags: {
      version: 1,
      standalones: [{ note: "legacy-box", local: true, proof: false }],
      ad: [{ id: "foothold", note: "legacy-ad", proof: true }],
    },
  });
  const olderRestored = importDeskBackup(olderFlags);
  assert.equal(olderRestored.ok, true);
  if (!olderRestored.ok) return;
  assert.equal(olderRestored.restored.includes("examFlags"), true);
  assert.equal(getExamFlags().standalones[0]?.note, "legacy-box");
  assert.equal(getExamFlags().standalones[0]?.local, true);
  assert.equal(getExamFlags().standalones[0]?.localValue, "");
  assert.equal(getExamFlags().standalones[0]?.proofValue, "");
  assert.equal(getExamFlags().ad[0]?.proof, true);
  assert.equal(getExamFlags().ad[0]?.proofValue, "");
  assert.deepEqual(countExamFlags(getExamFlags()), { standalone: 1, ad: 1, total: 2 });
});

test("an invalid exam flag section is skipped and the rest of a v2 file still restores", () => {
  resetLive();
  seedDesk();
  updateExamFlags(setAdProof(getExamFlags(), "foothold", true));
  const kept = localStorage.getItem(EXAM_FLAGS_KEY);
  const file = {
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    cardEdits: { [method]: { title: "Flags skipped" } },
    examFlags: "not-a-tracker",
  };
  const restored = importDeskBackup(JSON.stringify(file));
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.skipped.includes("examFlags"), true);
  assert.equal(getCardEdits()[method]?.title, "Flags skipped");
  assert.equal(localStorage.getItem(EXAM_FLAGS_KEY), kept);
  assert.equal(getExamFlags().ad[0]?.proof, true);
});

test("a v2 backup round-trips the NET I/O style, and an older preferences file leaves it alone", () => {
  resetLive();
  seedDesk();
  writeNetTrafficStyle("oscilloscope");
  const file = exportDeskBackup(when);
  assert.equal(file.backup.preferences?.netTrafficStyle, "oscilloscope");
  writeNetTrafficStyle("classic");
  const restored = importDeskBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restored.includes("preferences"), true);
  assert.equal(readNetTrafficStyle(), "oscilloscope");
  assert.equal(localStorage.getItem(NET_TRAFFIC_STYLE_KEY), "oscilloscope");

  writeNetTrafficStyle("gauges");
  const older = JSON.stringify({
    schemaVersion: 2,
    app: DESK_BACKUP_APP,
    exportedAt: when.toISOString(),
    preferences: { searchNotes: "older notes" },
  });
  const olderRestored = importDeskBackup(older);
  assert.equal(olderRestored.ok, true);
  assert.equal(readNetTrafficStyle(), "gauges");
  assert.equal(localStorage.getItem(SEARCH_NOTES_KEY), "older notes");
});

test("reset all edits leaves notes, loot, the report, custom cards, and ticks", () => {
  resetLive();
  seedDesk();
  const notes = localStorage.getItem(NOTES_STORE_KEY);
  const loot = localStorage.getItem(LOOT_STORE_KEY);
  const report = localStorage.getItem(REPORT_STORE_KEY);
  const custom = localStorage.getItem(CUSTOM_CARDS_KEY);
  const ticks = localStorage.getItem(METHOD_DONE_KEY);
  resetAllEdits();
  assert.deepEqual(getCardEdits(), {});
  assert.deepEqual(getCommandEdits().overrides, {});
  assert.equal(localStorage.getItem(NOTES_STORE_KEY), notes);
  assert.equal(localStorage.getItem(LOOT_STORE_KEY), loot);
  assert.equal(localStorage.getItem(REPORT_STORE_KEY), report);
  assert.equal(localStorage.getItem(CUSTOM_CARDS_KEY), custom);
  assert.equal(localStorage.getItem(METHOD_DONE_KEY), ticks);
  assert.match(resetAllNote(), /Notes, loot, the report, custom cards, card layout, and ticks were left unchanged/);
});
