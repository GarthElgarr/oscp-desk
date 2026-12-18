import assert from "node:assert/strict";
import test from "node:test";
import { REPORT_STORE_KEY } from "./report-model.ts";
import {
  CARD_EDITS_KEY,
  applyBackup,
  buildBackup,
  cardKey,
  cardSearchText,
  isCardEdited,
  loadEdits,
  mergeCard,
  overrideFromDraft,
  parseBackup,
  persistEdits,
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
  const steps = JSON.stringify({ hosts: [{ id: "h1", enumerationSteps: [{ id: "s1", text: "nmap <ip>" }] }] });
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
    parseBackup(JSON.stringify({ kind: "oscp-desk-card-backup", format: 2, savedAt: when.toISOString(), cards: {} })).ok,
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
  assert.equal(store.getItem(CARD_EDITS_KEY), null);
  assert.equal(store.getItem(REPORT_STORE_KEY), steps);
});
