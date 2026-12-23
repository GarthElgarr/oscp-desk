import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CUSTOM_CARD_SECTIONS,
  CUSTOM_CARDS_KEY,
  addCustomCard,
  addInCardCheck,
  createCustomCardId,
  createInCardCheckId,
  customCardSearchText,
  deleteCustomCard,
  deleteInCardCheck,
  emptyCustomCardInput,
  emptyCustomCards,
  exportCustomCards,
  getCustomCards,
  importCustomCards,
  inCardChecksSearchText,
  installCustomCardStorage,
  matchesDeskQuery,
  parseCustomCards,
  reloadCustomCards,
  removeCustomCard,
  removeInCardCheck,
  resetCustomCards,
  saveCustomCard,
  saveInCardCheck,
  saveNewCustomCard,
  saveNewInCardCheck,
  serialiseCustomCards,
  updateCustomCard,
  updateInCardCheck,
} from "./custom-cards.ts";

const CARD_INPUT = {
  section: "Linux",
  title: "Writable service binary",
  look: "A service runs from a path the current user can write.",
  cmd: "ls -l <writable-binary>",
  why: "The listing shows the owner and the mode. <writable-binary> is a placeholder.",
  alive: "The current user can replace that file.",
  dead: "The path is owned by root and is not writable.",
  next: "Read the unit file, then decide whether a restart is in scope.",
};

const CHECK_INPUT = {
  title: "Check writable service binary",
  cmd: "find /etc/systemd -writable 2>/dev/null",
  notes: "A writable unit is worth a closer look. This is a placeholder command.",
};

test("custom card sections match the methodology list, plus Scripts", () => {
  const source = readFileSync(new URL("../data/methodology.ts", import.meta.url), "utf8");
  const block = source.match(/export const SECTIONS = \[([\s\S]*?)\] as const;/);
  assert.ok(block);
  const names = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual([...CUSTOM_CARD_SECTIONS], [...names, "Scripts"]);
});

test("custom cards can be added, edited, and deleted", () => {
  const id = createCustomCardId(1_700_000_000_000, 0.5);
  const added = addCustomCard(emptyCustomCards(), CARD_INPUT, id);
  assert.equal(added.error, null);
  assert.equal(added.doc.cards.length, 1);
  assert.equal(added.doc.cards[0]?.title, "Writable service binary");
  assert.equal(added.doc.cards[0]?.section, "Linux");
  assert.equal(added.doc.cards[0]?.cmd, "ls -l <writable-binary>");

  const edited = updateCustomCard(added.doc, id, {
    ...CARD_INPUT,
    title: "Writable service binary, edited",
    cmd: "stat <writable-binary>",
    section: "Windows",
  });
  assert.equal(edited.error, null);
  assert.equal(edited.doc.cards[0]?.title, "Writable service binary, edited");
  assert.equal(edited.doc.cards[0]?.cmd, "stat <writable-binary>");
  assert.equal(edited.doc.cards[0]?.section, "Windows");

  const removed = removeCustomCard(edited.doc, id);
  assert.equal(removed.cards.length, 0);
  assert.equal(removed.version, 1);
  assert.equal(removeCustomCard(removed, id), removed);
});

test("a custom card needs a title and a known section", () => {
  const id = "ucard-needtitle";
  const missingTitle = addCustomCard(emptyCustomCards(), { ...CARD_INPUT, title: "  " }, id);
  assert.equal(missingTitle.error, "The title cannot be empty.");
  const badSection = addCustomCard(emptyCustomCards(), { ...CARD_INPUT, section: "Loot" }, id);
  assert.equal(badSection.error, "Pick a section for this card.");
  assert.equal(emptyCustomCardInput("All").section, "Exam");
  assert.equal(emptyCustomCardInput("Scripts").section, "Scripts");
});

test("in-card checks can be added, edited, and removed", () => {
  const parent = "exam-order";
  const id = createInCardCheckId(1_700_000_000_000, 0.25);
  const added = addInCardCheck(emptyCustomCards(), parent, CHECK_INPUT, id);
  assert.equal(added.error, null);
  assert.equal(added.doc.checks[parent]?.length, 1);
  assert.equal(added.doc.checks[parent]?.[0]?.title, "Check writable service binary");
  assert.equal(added.doc.checks[parent]?.[0]?.cmd, CHECK_INPUT.cmd);

  const edited = updateInCardCheck(added.doc, parent, id, {
    title: "Check writable service binary",
    cmd: "",
    notes: "Look at the owner before you change the file.",
  });
  assert.equal(edited.error, null);
  assert.equal(edited.doc.checks[parent]?.[0]?.cmd, "");
  assert.equal(edited.doc.checks[parent]?.[0]?.notes, "Look at the owner before you change the file.");

  const removed = removeInCardCheck(edited.doc, parent, id);
  assert.equal(removed.checks[parent], undefined);
  assert.equal(removeInCardCheck(removed, parent, id), removed);
});

test("an in-card check needs a title, and the command may be empty", () => {
  const missing = addInCardCheck(emptyCustomCards(), "svc-http", { title: " ", cmd: "id", notes: "" }, "ucheck-needtitle");
  assert.equal(missing.error, "The title cannot be empty.");
  const noCommand = addInCardCheck(
    emptyCustomCards(),
    "svc-http",
    { title: "Read the banner", cmd: "", notes: "Note the product name." },
    "ucheck-nocmd01",
  );
  assert.equal(noCommand.error, null);
  assert.equal(noCommand.doc.checks["svc-http"]?.[0]?.cmd, "");
});

test("deleting a custom card also drops checks stored on that card", () => {
  const cardId = "ucard-withchecks";
  let doc = addCustomCard(emptyCustomCards(), CARD_INPUT, cardId).doc;
  doc = addInCardCheck(doc, cardId, CHECK_INPUT, "ucheck-oncustom").doc;
  doc = addInCardCheck(doc, "exam-order", CHECK_INPUT, "ucheck-onbuiltin").doc;
  const next = removeCustomCard(doc, cardId);
  assert.equal(next.cards.length, 0);
  assert.equal(next.checks[cardId], undefined);
  assert.equal(next.checks["exam-order"]?.length, 1);
});

test("search matches a custom card and an in-card check", () => {
  const card = addCustomCard(emptyCustomCards(), CARD_INPUT, "ucard-search01").doc.cards[0]!;
  const checks = addInCardCheck(emptyCustomCards(), card.id, CHECK_INPUT, "ucheck-search01").doc.checks[card.id]!;
  const blob = customCardSearchText(card, checks);
  assert.equal(matchesDeskQuery(blob, "writable service"), true);
  assert.equal(matchesDeskQuery(blob, "placeholder command"), true);
  assert.equal(matchesDeskQuery(blob, "smb hydra"), false);
  assert.equal(matchesDeskQuery(inCardChecksSearchText(checks), "systemd"), true);
  assert.equal(matchesDeskQuery(blob, ""), false);
});

test("export and import keep custom cards, drop a broken row, and accept a missing checks map", () => {
  let doc = addCustomCard(emptyCustomCards(), CARD_INPUT, "ucard-export01").doc;
  doc = addInCardCheck(doc, "exam-order", CHECK_INPUT, "ucheck-export01").doc;
  const raw = serialiseCustomCards(doc);
  const parsed = parseCustomCards(raw);
  assert.equal(parsed.cards[0]?.cmd, "ls -l <writable-binary>");
  assert.equal(parsed.checks["exam-order"]?.[0]?.title, "Check writable service binary");

  const dirty = JSON.parse(raw) as {
    cards: unknown[];
    checks: Record<string, unknown>;
  };
  dirty.cards.push({ id: "nope", section: "Linux", title: "x" });
  dirty.cards.push(null);
  dirty.checks["bad parent"] = [{ id: "ucheck-export01", title: "x", cmd: "", notes: "" }];
  dirty.checks["exam-order"] = [
    ...(dirty.checks["exam-order"] as unknown[]),
    { id: "nope", title: "x", cmd: "", notes: "" },
    { id: "ucheck-nulbyte", title: "Keep\u0000 this", cmd: "id\u0000", notes: "" },
  ];
  const cleaned = parseCustomCards(JSON.stringify(dirty));
  assert.equal(cleaned.cards.length, 1);
  assert.equal(cleaned.checks["bad parent"], undefined);
  assert.equal(cleaned.checks["exam-order"]?.length, 2);
  assert.equal(cleaned.checks["exam-order"]?.[1]?.title, "Keep this");
  assert.equal(cleaned.checks["exam-order"]?.[1]?.cmd, "id");

  const legacy = parseCustomCards(JSON.stringify({ cards: [{ ...CARD_INPUT, id: "ucard-legacy01" }] }));
  assert.equal(legacy.cards[0]?.title, "Writable service binary");
  assert.equal(legacy.cards[0]?.color, undefined);
  assert.deepEqual(legacy.checks, {});
  assert.equal(legacy.version, 1);
  assert.deepEqual(parseCustomCards("not json"), emptyCustomCards());
  assert.deepEqual(parseCustomCards("[]"), emptyCustomCards());
});

test("saved custom cards persist, and export, import, and reset round-trip", () => {
  const data = new Map<string, string>();
  installCustomCardStorage({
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
    const created = saveNewCustomCard(CARD_INPUT);
    assert.equal(created.error, null);
    assert.equal(typeof created.id, "string");
    assert.equal(data.has(CUSTOM_CARDS_KEY), true);
    reloadCustomCards();
    assert.equal(getCustomCards().cards[0]?.title, "Writable service binary");

    assert.equal(
      saveCustomCard(created.id!, { ...CARD_INPUT, title: "Writable service binary, edited" }),
      null,
    );
    assert.equal(getCustomCards().cards[0]?.title, "Writable service binary, edited");

    const check = saveNewInCardCheck(created.id!, CHECK_INPUT);
    assert.equal(check.error, null);
    assert.equal(getCustomCards().checks[created.id!]?.length, 1);
    assert.equal(
      saveInCardCheck(created.id!, check.id!, { ...CHECK_INPUT, notes: "Edited notes for <ip>." }),
      null,
    );
    assert.equal(getCustomCards().checks[created.id!]?.[0]?.notes, "Edited notes for <ip>.");

    const exported = exportCustomCards();
    assert.match(exported, /Writable service binary, edited/);
    assert.match(exported, /Edited notes for <ip>/);

    deleteInCardCheck(created.id!, check.id!);
    assert.equal(getCustomCards().checks[created.id!], undefined);
    deleteCustomCard(created.id!);
    assert.equal(getCustomCards().cards.length, 0);

    const bad = importCustomCards("not json");
    assert.equal(bad.ok, false);
    const restored = importCustomCards(exported);
    assert.equal(restored.ok, true);
    if (!restored.ok) return;
    assert.equal(getCustomCards().cards[0]?.title, "Writable service binary, edited");
    assert.equal(getCustomCards().checks[created.id!]?.[0]?.notes, "Edited notes for <ip>.");

    const fromObject = importCustomCards({
      cards: [{ ...CARD_INPUT, id: "ucard-fromobj1", title: "Imported from an object" }],
    });
    assert.equal(fromObject.ok, true);
    assert.equal(getCustomCards().cards[0]?.title, "Imported from an object");
    assert.deepEqual(getCustomCards().checks, {});

    const future = importCustomCards({
      version: 2,
      cards: [{ ...CARD_INPUT, id: "ucard-future01", title: "Later format" }],
      checks: {},
      extra: "ignored",
    });
    assert.equal(future.ok, true);
    assert.equal(getCustomCards().cards[0]?.title, "Later format");
    assert.equal(getCustomCards().version, 1);

    resetCustomCards();
    assert.deepEqual(getCustomCards().cards, []);
    assert.deepEqual(getCustomCards().checks, {});
    assert.equal(data.has(CUSTOM_CARDS_KEY), false);
  } finally {
    installCustomCardStorage(null);
  }
});

test("the custom card list stops at 200 cards", () => {
  let doc = emptyCustomCards();
  for (let n = 0; n < 200; n += 1) {
    const id = `ucard-${n.toString(36).padStart(4, "0")}ok`;
    const next = addCustomCard(doc, { ...CARD_INPUT, title: `Card ${n}` }, id);
    assert.equal(next.error, null);
    doc = next.doc;
  }
  const overflow = addCustomCard(doc, CARD_INPUT, "ucard-overflow");
  assert.equal(overflow.error, "The desk already has 200 custom cards.");
  assert.equal(overflow.doc.cards.length, 200);
});

test("custom cards keep a valid hex color and drop an invalid one", () => {
  const added = addCustomCard(emptyCustomCards(), { ...CARD_INPUT, color: "34D399" }, "ucard-color01");
  assert.equal(added.error, null);
  assert.equal(added.doc.cards[0]?.color, "#34d399");
  const kept = updateCustomCard(added.doc, "ucard-color01", { ...CARD_INPUT, title: "Still colored" });
  assert.equal(kept.doc.cards[0]?.color, "#34d399");
  const cleared = updateCustomCard(kept.doc, "ucard-color01", { ...CARD_INPUT, color: "" });
  assert.equal(cleared.doc.cards[0]?.color, undefined);
  const bad = addCustomCard(emptyCustomCards(), { ...CARD_INPUT, color: "#34d399; background:red" }, "ucard-color02");
  assert.equal(bad.error, "Use a 6-digit hex color such as #38bdf8.");
  const parsed = parseCustomCards(
    JSON.stringify({
      cards: [{ ...CARD_INPUT, id: "ucard-color03", color: "url(javascript:alert(1))" }],
    }),
  );
  assert.equal(parsed.cards[0]?.color, undefined);
});
