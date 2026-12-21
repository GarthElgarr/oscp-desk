import assert from "node:assert/strict";
import test from "node:test";
import {
  COMMAND_EDITS_KEY,
  addTunnelStep,
  emptyCommandEdits,
  parseCommandEdits,
  saveOverride,
  serialiseCommandEdits,
} from "./command-edits.ts";
import { REPORT_STORE_KEY } from "./report-model.ts";
import {
  CARD_EDITS_KEY,
  applyBackup,
  backupRestoredNote,
  backupSavedNote,
  buildBackup,
  cardKey,
  cardSearchText,
  isCardEdited,
  loadEdits,
  mergeCard,
  overrideFromDraft,
  parseBackup,
  persistEdits,
  resetAllNote,
  techniqueFields,
  withoutCard,
  type CardText,
  type StorageLike,
} from "./card-edits.ts";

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

function memory(): StorageLike & { dump(): Record<string, string> } {
  const bag = new Map<string, string>();
  return {
    getItem(key) {
      return bag.has(key) ? bag.get(key)! : null;
    },
    setItem(key, value) {
      bag.set(key, value);
    },
    removeItem(key) {
      bag.delete(key);
    },
    dump() {
      return Object.fromEntries(bag);
    },
  };
}

test("editing one field keeps only that difference", () => {
  const draft: CardText = { ...factory, cmd: "nmap -Pn -p- <ip>", why: factory.why };
  const override = overrideFromDraft(factory, draft);
  assert.deepEqual(override, { cmd: "nmap -Pn -p- <ip>" });
  assert.equal(isCardEdited(override ?? undefined), true);
  assert.equal(overrideFromDraft(factory, { ...factory }), null);
  assert.equal(isCardEdited(undefined), false);
});

test("every card field can be edited, including the why explanation", () => {
  const draft: CardText = {
    title: "Order, edited",
    look: "Start with a folder.",
    cmd: "nmap -Pn -p 80,443 <ip>",
    why: "This pass only checks the web ports.",
    alive: "Port 80 or 443 is open.",
    dead: "Both ports are closed.",
    next: "Open the Web section.",
  };
  const override = overrideFromDraft(factory, draft);
  assert.deepEqual(override, draft);
  const merged = mergeCard(factory, override ?? undefined);
  assert.deepEqual(merged, draft);
  assert.match(cardSearchText("Exam", merged), /web ports/);
  assert.match(cardSearchText("Exam", merged), /nmap -Pn -p 80,443 <ip>/);
});

test("merge leaves factory text in place when a field is not overridden", () => {
  const merged = mergeCard(factory, { cmd: "nmap -Pn -p- <ip>", why: "Custom why for <ip>." });
  assert.equal(merged.cmd, "nmap -Pn -p- <ip>");
  assert.equal(merged.why, "Custom why for <ip>.");
  assert.equal(merged.title, factory.title);
  assert.equal(merged.look, factory.look);
  assert.equal(merged.alive, factory.alive);
  assert.equal(merged.dead, factory.dead);
  assert.equal(merged.next, factory.next);
  assert.equal(mergeCard(factory, undefined), factory);
});

test("technique fields copy the factory card and the why block", () => {
  const fields = techniqueFields(
    {
      title: factory.title,
      look: factory.look,
      cmd: factory.cmd,
      alive: factory.alive,
      dead: factory.dead,
      next: factory.next,
    },
    factory.why,
  );
  assert.deepEqual(fields, factory);
});

test("resetting one card removes that override and leaves the others", () => {
  const method = cardKey("method", "exam-order");
  const ai = cardKey("ai", "ai-stack-user");
  const edits = {
    [method]: { cmd: "nmap -Pn <ip>" },
    [ai]: { title: "User layer" },
  };
  const next = withoutCard(edits, method);
  assert.equal(next[method], undefined);
  assert.equal(next[ai]?.title, "User layer");
  assert.equal(withoutCard(next, method), next);
});

test("resetting every card clears storage instead of writing an empty object", () => {
  const store = memory();
  const method = cardKey("method", "exam-order");
  const sat = cardKey("sat", "sat-stack-ground");
  persistEdits(store, {
    [method]: { cmd: "nmap -Pn <ip>" },
    [sat]: { look: "Ground station check." },
  });
  assert.equal(typeof store.getItem(CARD_EDITS_KEY), "string");
  const one = withoutCard(loadEdits(store), sat);
  persistEdits(store, one);
  assert.equal(loadEdits(store)[method]?.cmd, "nmap -Pn <ip>");
  assert.equal(loadEdits(store)[sat], undefined);
  persistEdits(store, withoutCard(one, method));
  assert.equal(store.getItem(CARD_EDITS_KEY), null);
  assert.deepEqual(loadEdits(store), {});
});

test("a factory-matching save drops that card key", () => {
  const store = memory();
  const key = cardKey("method", "svc-https");
  persistEdits(store, { [key]: { title: "HTTPS, edited" } });
  const saved = overrideFromDraft(factory, factory);
  assert.equal(saved, null);
  persistEdits(store, withoutCard(loadEdits(store), key));
  assert.equal(store.getItem(CARD_EDITS_KEY), null);
});

test("backup export uses the dated filename and round-trips card edits plus custom steps", () => {
  const cards = {
    [cardKey("method", "exam-order")]: { cmd: "nmap -Pn -p- <ip>", why: "Edited why." },
    [cardKey("ai", "ai-order")]: { title: "Lab order" },
  };
  const steps = JSON.stringify({
    hosts: [{ id: "h1", enumerationSteps: [{ id: "s1", text: "nmap <ip>" }] }],
  });
  const built = buildBackup(cards, { [REPORT_STORE_KEY]: steps }, when);
  assert.equal(built.filename, "oscp-desk-backup-2026-12-18.json");
  assert.match(built.json, /nmap -Pn -p- <ip>/);
  const parsed = parseBackup(built.json);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.backup.kind, "oscp-desk-card-backup");
  assert.equal(parsed.backup.format, 1);
  assert.equal(parsed.backup.cards[cardKey("method", "exam-order")]?.cmd, "nmap -Pn -p- <ip>");
  assert.equal(parsed.backup.cards[cardKey("method", "exam-order")]?.why, "Edited why.");
  assert.equal(parsed.backup.cards[cardKey("ai", "ai-order")]?.title, "Lab order");
  assert.equal(parsed.backup.storage?.[REPORT_STORE_KEY], steps);
});

test("backup import rejects a file that is not a valid desk backup", () => {
  assert.equal(parseBackup("nope").ok, false);
  assert.equal(parseBackup("[]").ok, false);
  assert.equal(parseBackup("{}").ok, false);
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "oscp-desk-card-backup",
        format: 2,
        savedAt: when.toISOString(),
        cards: {},
      }),
    ).ok,
    false,
  );
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "oscp-desk-card-backup",
        format: 1,
        savedAt: when.toISOString(),
        cards: { "drop table": { cmd: "nmap <ip>" } },
      }),
    ).ok,
    false,
  );
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "oscp-desk-card-backup",
        format: 1,
        savedAt: when.toISOString(),
        cards: { [cardKey("method", "exam-order")]: { cmd: 1 } },
      }),
    ).ok,
    false,
  );
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "oscp-desk-card-backup",
        format: 1,
        savedAt: when.toISOString(),
        cards: { [cardKey("method", "exam-order")]: { password: "not-a-field" } },
      }),
    ).ok,
    false,
  );
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "oscp-desk-card-backup",
        format: 1,
        savedAt: when.toISOString(),
        cards: {},
        storage: { "not-a-key": "x" },
      }),
    ).ok,
    false,
  );
  assert.equal(
    parseBackup(
      JSON.stringify({
        kind: "other-backup",
        format: 1,
        savedAt: when.toISOString(),
        cards: {},
      }),
    ).ok,
    false,
  );
});

test("import writes card edits and custom steps, and leaves unrelated storage alone", () => {
  const store = memory();
  store.setItem("oscp-loot-v1", "keep");
  const steps = JSON.stringify({ enumerationSteps: [{ text: "curl http://192.0.2.10/" }] });
  const json = buildBackup(
    { [cardKey("sat", "sat-stack-ground")]: { title: "Ground", cmd: "ping <ip>" } },
    { [REPORT_STORE_KEY]: steps },
    when,
  ).json;
  const result = applyBackup(store, json);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.cards[cardKey("sat", "sat-stack-ground")]?.cmd, "ping <ip>");
  assert.equal(loadEdits(store)[cardKey("sat", "sat-stack-ground")]?.title, "Ground");
  assert.equal(store.getItem(REPORT_STORE_KEY), steps);
  assert.equal(store.getItem("oscp-loot-v1"), "keep");

  const empty = buildBackup({}, {}, when).json;
  const cleared = applyBackup(store, empty);
  assert.equal(cleared.ok, true);
  if (!cleared.ok) return;
  assert.equal(cleared.restoredCommands, false);
  assert.equal(store.getItem(CARD_EDITS_KEY), null);
  assert.equal(store.getItem(REPORT_STORE_KEY), steps);
});

test("backup round-trips card edits, exam-report steps, command edits, and custom tunnel steps", () => {
  const commands = serialiseCommandEdits(
    addTunnelStep(
      saveOverride(
        emptyCommandEdits(),
        "builder:udp:all",
        { command: "udp-proto-scanner -p all 192.0.2.10" },
        { command: "udp-proto-scanner -p all <ip>" },
      ).doc,
      {
        title: "Check the route",
        side: "Kali",
        notes: "Placeholder only.",
        command: "ip route",
        tool: "ligolo",
      },
      "croute01",
    ).doc,
  );
  const steps = JSON.stringify({ enumerationSteps: [{ text: "nmap -Pn <ip>" }] });
  const cards = {
    [cardKey("method", "exam-order")]: { cmd: "nmap -Pn -p- <ip>", why: "Edited why." },
  };
  const built = buildBackup(
    cards,
    { [REPORT_STORE_KEY]: steps, [COMMAND_EDITS_KEY]: commands },
    when,
  );
  assert.match(built.json, /oscp-command-edits-v1/);
  assert.match(built.json, /ip route/);
  const parsed = parseBackup(built.json);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.backup.format, 1);
  assert.equal(parsed.backup.cards[cardKey("method", "exam-order")]?.cmd, "nmap -Pn -p- <ip>");
  assert.equal(parsed.backup.storage?.[REPORT_STORE_KEY], steps);
  const storedCommands = parseCommandEdits(parsed.backup.storage?.[COMMAND_EDITS_KEY] ?? "");
  assert.equal(
    storedCommands?.overrides["builder:udp:all"]?.command,
    "udp-proto-scanner -p all 192.0.2.10",
  );
  assert.equal(storedCommands?.tunnelSteps[0]?.title, "Check the route");
  assert.equal(storedCommands?.tunnelSteps[0]?.command, "ip route");
  assert.equal(storedCommands?.tunnelSteps[0]?.tool, "ligolo");

  const store = memory();
  store.setItem(COMMAND_EDITS_KEY, serialiseCommandEdits(emptyCommandEdits()));
  const applied = applyBackup(store, built.json);
  assert.equal(applied.ok, true);
  if (!applied.ok) return;
  assert.equal(applied.restoredReport, true);
  assert.equal(applied.restoredCommands, true);
  assert.equal(loadEdits(store)[cardKey("method", "exam-order")]?.why, "Edited why.");
  assert.equal(store.getItem(REPORT_STORE_KEY), steps);
  const live = parseCommandEdits(store.getItem(COMMAND_EDITS_KEY) ?? "");
  assert.equal(live?.overrides["builder:udp:all"]?.command, "udp-proto-scanner -p all 192.0.2.10");
  assert.equal(live?.tunnelSteps.length, 1);
});

test("an older backup without command edits still restores and leaves command storage alone", () => {
  const store = memory();
  const previous = serialiseCommandEdits(
    addTunnelStep(
      saveOverride(
        emptyCommandEdits(),
        "builder:wfuzz:dir",
        { command: "wfuzz -u http://192.0.2.10/FUZZ" },
        { command: "wfuzz" },
      ).doc,
      { title: "Extra", side: "Kali", notes: "", command: "ss -lnt", tool: "chisel" },
      "cstep02",
    ).doc,
  );
  store.setItem(COMMAND_EDITS_KEY, previous);
  store.setItem("oscp-loot-v1", "keep");
  const steps = JSON.stringify({ enumerationSteps: [{ text: "curl http://192.0.2.10/" }] });
  const legacy = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [cardKey("method", "exam-order")]: { cmd: "nmap -Pn <ip>" } },
    storage: { [REPORT_STORE_KEY]: steps },
  });
  const applied = applyBackup(store, legacy);
  assert.equal(applied.ok, true);
  if (!applied.ok) return;
  assert.equal(applied.restoredReport, true);
  assert.equal(applied.restoredCommands, false);
  assert.equal(applied.commandEdits, undefined);
  assert.equal(loadEdits(store)[cardKey("method", "exam-order")]?.cmd, "nmap -Pn <ip>");
  assert.equal(store.getItem(REPORT_STORE_KEY), steps);
  assert.equal(store.getItem(COMMAND_EDITS_KEY), previous);
  assert.equal(store.getItem("oscp-loot-v1"), "keep");
});

test("a backup with an empty command document clears saved commands and custom tunnel steps", () => {
  const store = memory();
  store.setItem(
    COMMAND_EDITS_KEY,
    serialiseCommandEdits(
      addTunnelStep(
        saveOverride(
          emptyCommandEdits(),
          "snmp:commands",
          { command: "snmpwalk -v2c -c public 192.0.2.10" },
          { command: "snmpwalk" },
        ).doc,
        {
          title: "Walk",
          side: "Kali",
          notes: "",
          command: "snmpwalk -v2c -c public 192.0.2.10",
          tool: "",
        },
        "cwalk01",
      ).doc,
    ),
  );
  const json = buildBackup(
    { [cardKey("ai", "ai-order")]: { title: "Lab order" } },
    { [COMMAND_EDITS_KEY]: serialiseCommandEdits(emptyCommandEdits()) },
    when,
  ).json;
  const applied = applyBackup(store, json);
  assert.equal(applied.ok, true);
  if (!applied.ok) return;
  assert.equal(applied.restoredCommands, true);
  const live = parseCommandEdits(store.getItem(COMMAND_EDITS_KEY) ?? "");
  assert.deepEqual(live?.overrides, {});
  assert.deepEqual(live?.tunnelSteps, []);
  assert.equal(loadEdits(store)[cardKey("ai", "ai-order")]?.title, "Lab order");
});

test("command edits that are not a command document are rejected without writing", () => {
  const store = memory();
  store.setItem(CARD_EDITS_KEY, '{"method:exam-order":{"cmd":"nmap <ip>"}}');
  store.setItem(COMMAND_EDITS_KEY, serialiseCommandEdits(emptyCommandEdits()));
  const bad = JSON.stringify({
    kind: "oscp-desk-card-backup",
    format: 1,
    savedAt: when.toISOString(),
    cards: { [cardKey("method", "exam-order")]: { cmd: "nmap -Pn <ip>" } },
    storage: {
      [COMMAND_EDITS_KEY]: JSON.stringify({ version: 2, overrides: {}, tunnelSteps: [] }),
    },
  });
  const parsed = parseBackup(bad);
  assert.equal(parsed.ok, false);
  if (parsed.ok) return;
  assert.equal(parsed.error, "That backup has command edits that are not valid.");
  const applied = applyBackup(store, bad);
  assert.equal(applied.ok, false);
  assert.equal(store.getItem(CARD_EDITS_KEY), '{"method:exam-order":{"cmd":"nmap <ip>"}}');
  assert.equal(parseCommandEdits(store.getItem(COMMAND_EDITS_KEY) ?? "")?.version, 1);
});

test("status copy names cards, report steps, command edits, and custom tunnel steps", () => {
  assert.equal(
    backupSavedNote(true, true),
    "Backup downloaded. It includes methodology card edits, exam-report steps, builder and tunnel command edits, and custom tunnel steps.",
  );
  assert.equal(
    backupSavedNote(false, true),
    "Backup downloaded. It includes methodology card edits, builder and tunnel command edits, and custom tunnel steps.",
  );
  assert.match(backupSavedNote(true, false), /too large to include/);
  assert.equal(
    backupRestoredNote(true, true),
    "Backup restored. Methodology card edits, exam-report steps, builder and tunnel command edits, and custom tunnel steps are back.",
  );
  assert.match(backupRestoredNote(true, false), /left unchanged/);
  assert.match(backupRestoredNote(false, false), /Methodology card edits are back/);
  assert.match(resetAllNote(), /factory settings/);
  assert.match(resetAllNote(), /Custom tunnel steps were removed/);
});
