import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the card toolbar names import and export, and export mode can take a section", () => {
  const ui = readFileSync(new URL("../components/card-manage-controls.tsx", import.meta.url), "utf8");
  assert.match(ui, /Import cards/);
  assert.match(ui, /Export cards/);
  assert.match(ui, /Export selected \(\{selectedCount\}\)/);
  assert.match(ui, /Select all in \{sectionLabel\}/);
  assert.match(ui, /Export \{sectionLabel\} \(\{sectionCount\}\)/);
  assert.equal(ui.includes("Upload cards"), false);
  assert.equal(ui.includes("Select cards"), false);
  assert.equal(ui.includes("Download selected"), false);
  const desk = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /onExportSection/);
  assert.match(desk, /downloadSelectedCards\(selectableIds\)/);
  const manage = desk.indexOf("<CardManageBar");
  const select = desk.indexOf("<SelectCardsBar");
  const search = desk.indexOf("Search: smb, uploads, hydra, nxc");
  assert.ok(manage > 0 && select > manage && search > select);
});
