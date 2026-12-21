import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_EDITS_KEY,
  cardKey,
  exportCardBackup,
  getCardEdits,
  importCardBackup,
  resetAllEdits,
  saveCard,
  subscribeCardEdits,
  type CardText,
} from "./card-edits.ts";
import {
  COMMAND_EDITS_KEY,
  addCustomTunnelStep,
  getCommandEdits,
  parseCommandEdits,
  saveCommandOverride,
  subscribeCommandEdits,
} from "./command-edits.ts";
import { REPORT_EXTERNAL_EVENT, REPORT_STORE_KEY } from "./report-model.ts";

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

test("home backup restores both stores and reset all clears both", () => {
  saveCard(method, factory, { ...factory, cmd: "nmap -Pn -p- <ip>", why: "Edited why for <ip>." });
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
  const steps = JSON.stringify({ enumerationSteps: [{ text: "nmap -Pn <ip>" }] });
  localStorage.setItem(REPORT_STORE_KEY, steps);
  const stepId = getCommandEdits().tunnelSteps[0]?.id;
  assert.equal(typeof stepId, "string");

  const file = exportCardBackup(when);
  assert.equal(file.filename, "oscp-desk-backup-2026-12-18.json");
  assert.equal(file.includesReport, true);
  assert.equal(file.includesCommands, true);
  assert.match(file.json, /nmap -Pn -p- <ip>/);
  assert.match(file.json, /192\.0\.2\.10/);
  assert.match(file.json, /ip route/);

  saveCard(method, factory, { ...factory, title: "Changed after backup" });
  assert.equal(
    saveCommandOverride(
      "builder:udp:all",
      { command: "udp-proto-scanner -p ntp 192.0.2.10" },
      { command: "" },
    ),
    null,
  );
  localStorage.setItem(
    REPORT_STORE_KEY,
    JSON.stringify({ enumerationSteps: [{ text: "changed" }] }),
  );

  let cardTicks = 0;
  let commandTicks = 0;
  const stopCards = subscribeCardEdits(() => {
    cardTicks += 1;
  });
  const stopCommands = subscribeCommandEdits(() => {
    commandTicks += 1;
  });
  dispatched.length = 0;

  const restored = importCardBackup(file.json);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.restoredReport, true);
  assert.equal(restored.restoredCommands, true);
  assert.equal(cardTicks, 1);
  assert.equal(commandTicks, 1);
  assert.deepEqual(dispatched, [REPORT_EXTERNAL_EVENT]);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn -p- <ip>");
  assert.equal(getCardEdits()[method]?.why, "Edited why for <ip>.");
  assert.equal(getCardEdits()[method]?.title, undefined);
  assert.equal(
    getCommandEdits().overrides["builder:udp:all"]?.command,
    "udp-proto-scanner -p all 192.0.2.10",
  );
  assert.equal(getCommandEdits().tunnelSteps.length, 1);
  assert.equal(getCommandEdits().tunnelSteps[0]?.id, stepId);
  assert.equal(getCommandEdits().tunnelSteps[0]?.command, "ip route");
  assert.equal(getCommandEdits().tunnelSteps[0]?.tool, "ligolo");
  assert.equal(localStorage.getItem(REPORT_STORE_KEY), steps);

  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [method]: { cmd: "nmap -Pn <ip>" } },
    storage: {
      [REPORT_STORE_KEY]: JSON.stringify({ enumerationSteps: [{ text: "legacy step <ip>" }] }),
    },
  });
  const legacyResult = importCardBackup(legacy);
  assert.equal(legacyResult.ok, true);
  if (!legacyResult.ok) return;
  assert.equal(legacyResult.restoredCommands, false);
  assert.equal(cardTicks, 2);
  assert.equal(commandTicks, 1);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn <ip>");
  assert.equal(
    getCommandEdits().overrides["builder:udp:all"]?.command,
    "udp-proto-scanner -p all 192.0.2.10",
  );
  assert.equal(getCommandEdits().tunnelSteps[0]?.command, "ip route");
  assert.equal(
    localStorage.getItem(REPORT_STORE_KEY),
    JSON.stringify({ enumerationSteps: [{ text: "legacy step <ip>" }] }),
  );

  const broken = importCardBackup(
    JSON.stringify({
      kind: "oscp-desk-card-backup",
      format: 1,
      savedAt: when.toISOString(),
      cards: { [method]: { cmd: "nmap -Pn -p 80 <ip>" } },
      storage: { [COMMAND_EDITS_KEY]: "not-json" },
    }),
  );
  assert.equal(broken.ok, false);
  assert.equal(cardTicks, 2);
  assert.equal(commandTicks, 1);
  assert.equal(getCardEdits()[method]?.cmd, "nmap -Pn <ip>");
  assert.equal(getCommandEdits().tunnelSteps.length, 1);

  resetAllEdits();
  assert.equal(cardTicks, 3);
  assert.equal(commandTicks, 2);
  assert.deepEqual(getCardEdits(), {});
  assert.deepEqual(getCommandEdits().overrides, {});
  assert.deepEqual(getCommandEdits().tunnelSteps, []);
  assert.equal(localStorage.getItem(CARD_EDITS_KEY), null);
  assert.equal(localStorage.getItem(COMMAND_EDITS_KEY), null);
  assert.equal(
    localStorage.getItem(REPORT_STORE_KEY),
    JSON.stringify({ enumerationSteps: [{ text: "legacy step <ip>" }] }),
  );
  assert.equal(parseCommandEdits(localStorage.getItem(COMMAND_EDITS_KEY) ?? ""), null);

  stopCards();
  stopCommands();
});
