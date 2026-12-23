import assert from "node:assert/strict";
import test from "node:test";
import { cardKey, getCardEdits, reloadCardEdits, saveCard, type CardText } from "./card-edits.ts";
import {
  CARD_PACK_KIND,
  CARD_TEMPLATE_FILENAME,
  exportCardPack,
  exportCardTemplate,
  importCardPack,
  importCardPackNote,
  installBuiltinPackCards,
  parseCardUpload,
} from "./card-pack.ts";
import { getCardLayout, installBuiltinCards, reloadCardLayout, resetCardLayout, saveCardColor } from "./card-layout.ts";
import {
  getCustomCards,
  reloadCustomCards,
  resetCustomCards,
  saveNewCustomCard,
  saveNewInCardCheck,
} from "./custom-cards.ts";

const bag = new Map<string, string>();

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
  dispatchEvent() {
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

installBuiltinCards([{ id: "exam-order", section: "Exam", title: "Order of work" }]);
installBuiltinPackCards([{ id: "exam-order", section: "Exam", factory }]);

const CUSTOM = {
  section: "Linux",
  title: "Writable service binary",
  look: "A service runs from a path the current user can write.",
  cmd: "ls -l <writable-binary>",
  why: "The listing shows the owner. <user> is a placeholder.",
  alive: "The current user can replace that file.",
  dead: "The path is owned by root and is not writable.",
  next: "Read the unit file.",
};

function resetLive() {
  bag.clear();
  reloadCardEdits();
  reloadCustomCards();
  resetCustomCards();
  reloadCardLayout();
  resetCardLayout();
}

test("the JSON template is self-documented and uses placeholder values only", () => {
  const file = exportCardTemplate();
  assert.equal(file.filename, CARD_TEMPLATE_FILENAME);
  const parsed = JSON.parse(file.json) as {
    kind: string;
    card: { section: string; title: string; cmd: string; color?: string; checks: { cmd: string }[] };
  };
  assert.equal(parsed.kind, "oscp-card-template");
  assert.equal(parsed.card.section, "Linux");
  assert.match(parsed.card.title, /<user>/);
  assert.match(parsed.card.cmd, /<path>/);
  assert.match(file.json, /192\.0\.2\.10/);
  assert.match(file.json, /<ip>/);
  assert.equal(parsed.card.color, "#38bdf8");
  assert.equal(parsed.card.checks[0]?.cmd, "id <user>");
  const upload = parseCardUpload(file.json);
  assert.equal(upload.ok, true);
  if (!upload.ok) return;
  assert.equal(upload.cards.length, 1);
  assert.equal(upload.cards[0]?.title, parsed.card.title);
});

test("selected cards export as a versioned pack, including edits and in-card checks", () => {
  resetLive();
  saveCard(cardKey("method", "exam-order"), factory, { ...factory, title: "Order of work, edited" });
  const created = saveNewCustomCard(CUSTOM);
  assert.equal(created.error, null);
  assert.equal(
    saveNewInCardCheck(created.id!, {
      title: "Confirm the path",
      cmd: "ls -l <writable-binary>",
      notes: "Placeholder only.",
    }).error,
    null,
  );
  assert.equal(
    saveNewInCardCheck("exam-order", {
      title: "Confirm the folder",
      cmd: "ls ~/exam/<ip>",
      notes: "Placeholder only.",
    }).error,
    null,
  );
  const when = new Date(2026, 11, 23, 12, 0, 0);
  const file = exportCardPack(["exam-order", created.id!], when);
  assert.equal("error" in file, false);
  if ("error" in file) return;
  assert.equal(file.filename, "oscp-card-pack-2026-12-23.json");
  assert.equal(file.pack.kind, CARD_PACK_KIND);
  assert.equal(file.pack.schemaVersion, 1);
  assert.equal(file.pack.cards.length, 2);
  assert.equal(file.pack.cards[0]?.title, "Order of work, edited");
  assert.equal(file.pack.cards[0]?.checks[0]?.title, "Confirm the folder");
  assert.equal(file.pack.cards[1]?.title, "Writable service binary");
  assert.equal(file.pack.cards[1]?.id, created.id);
});

test("uploading a pack adds new cards, updates a matching custom id, and leaves other cards", () => {
  resetLive();
  const existing = saveNewCustomCard(CUSTOM);
  assert.equal(existing.error, null);
  const other = saveNewCustomCard({ ...CUSTOM, title: "Keep this card" });
  assert.equal(other.error, null);
  const pack = {
    kind: CARD_PACK_KIND,
    schemaVersion: 1,
    exportedAt: "2026-12-23T12:00:00.000Z",
    cards: [
      {
        id: existing.id,
        section: "Linux",
        title: "Writable service binary, from a colleague",
        look: "Updated look for <ip>.",
        cmd: "stat <writable-binary>",
        why: "",
        alive: "Writable.",
        dead: "Not writable.",
        next: "Move on.",
        checks: [{ title: "Shared check", cmd: "id <user>", notes: "From the pack." }],
      },
      {
        section: "Windows",
        title: "Colleague card for <user>",
        look: "A new check.",
        cmd: "whoami",
        why: "",
        alive: "A name.",
        dead: "No output.",
        next: "Continue.",
      },
    ],
  };
  const result = importCardPack(JSON.stringify(pack));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.imported, 2);
  assert.equal(result.updated, 1);
  assert.equal(result.added, 1);
  assert.equal(importCardPackNote(result), "Imported 2 cards (1 updated, 1 added).");
  const titles = getCustomCards().cards.map((card) => card.title).sort();
  assert.deepEqual(titles, [
    "Colleague card for <user>",
    "Keep this card",
    "Writable service binary, from a colleague",
  ]);
  assert.equal(getCustomCards().checks[existing.id!]?.[0]?.title, "Shared check");
});

test("uploading a built-in card applies edits and checks without creating a duplicate custom card", () => {
  resetLive();
  const pack = {
    kind: CARD_PACK_KIND,
    schemaVersion: 1,
    exportedAt: "2026-12-23T12:00:00.000Z",
    cards: [
      {
        id: "exam-order",
        section: "Exam",
        title: "Order of work from a colleague",
        look: factory.look,
        cmd: "nmap -Pn <ip>",
        why: factory.why,
        alive: factory.alive,
        dead: factory.dead,
        next: factory.next,
        checks: [{ title: "Shared folder check", cmd: "ls ~/exam/<ip>", notes: "" }],
      },
    ],
  };
  const result = importCardPack(JSON.stringify(pack));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.updated, 1);
  assert.equal(result.added, 0);
  assert.equal(getCardEdits()[cardKey("method", "exam-order")]?.title, "Order of work from a colleague");
  assert.equal(getCustomCards().cards.length, 0);
  assert.equal(getCustomCards().checks["exam-order"]?.[0]?.title, "Shared folder check");
});

test("a single card, a modified template, and a bare card object all upload", () => {
  resetLive();
  const template = exportCardTemplate();
  const fromTemplate = importCardPack(template.json);
  assert.equal(fromTemplate.ok, true);
  if (!fromTemplate.ok) return;
  assert.equal(fromTemplate.added, 1);

  const single = importCardPack(
    JSON.stringify({
      section: "Web",
      title: "Single uploaded card",
      look: "Look at <ip>.",
      cmd: "curl -sI http://<ip>/",
      alive: "Headers.",
      dead: "No reply.",
      next: "Name the product.",
    }),
  );
  assert.equal(single.ok, true);
  if (!single.ok) return;
  assert.equal(single.added, 1);
  assert.equal(getCustomCards().cards.length, 2);
});

test("card packs export and import optional RGB hex colors", () => {
  resetLive();
  saveCardColor("exam-order", "#38bdf8");
  const created = saveNewCustomCard({ ...CUSTOM, color: "#fb7185" });
  assert.equal(created.error, null);
  saveCardColor(created.id!, "#fb7185");
  const file = exportCardPack(["exam-order", created.id!], new Date(2026, 11, 23, 12, 0, 0));
  assert.equal("error" in file, false);
  if ("error" in file) return;
  assert.equal(file.pack.cards[0]?.color, "#38bdf8");
  assert.equal(file.pack.cards[1]?.color, "#fb7185");

  resetLive();
  const imported = importCardPack(file.json);
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  assert.equal(getCardLayout().colors["exam-order"], "#38bdf8");
  const custom = getCustomCards().cards.find((card) => card.title === CUSTOM.title);
  assert.equal(custom?.color, "#fb7185");
  assert.equal(getCardLayout().colors[custom!.id], "#fb7185");

  const injected = importCardPack(
    JSON.stringify({
      section: "Linux",
      title: "Color injection card",
      look: "Look at <ip>.",
      cmd: "id",
      alive: "A name.",
      dead: "No output.",
      next: "Continue.",
      color: "#fb7185; background: red",
    }),
  );
  assert.equal(injected.ok, true);
  const injectedCard = getCustomCards().cards.find((card) => card.title === "Color injection card");
  assert.equal(injectedCard?.color, undefined);
});

test("invalid JSON and a file that is not a card pack are rejected in plain English", () => {
  resetLive();
  const before = getCustomCards().cards.length;
  const badJson = importCardPack("{");
  assert.equal(badJson.ok, false);
  if (badJson.ok) return;
  assert.equal(badJson.error, "That file is not JSON.");
  const notPack = importCardPack(JSON.stringify({ hello: "world" }));
  assert.equal(notPack.ok, false);
  if (notPack.ok) return;
  assert.equal(notPack.error, "That file is not a card pack or a card template.");
  const missingTitle = importCardPack(JSON.stringify({ section: "Linux", look: "No title" }));
  assert.equal(missingTitle.ok, false);
  if (missingTitle.ok) return;
  assert.match(missingTitle.error, /needs a title/);
  const badSection = importCardPack(
    JSON.stringify({
      cards: [{ section: "Loot", title: "Nope", look: "", cmd: "", alive: "", dead: "", next: "" }],
    }),
  );
  assert.equal(badSection.ok, false);
  if (badSection.ok) return;
  assert.match(badSection.error, /known section/);
  assert.equal(getCustomCards().cards.length, before);
});
