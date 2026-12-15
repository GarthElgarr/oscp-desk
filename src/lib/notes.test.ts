import assert from "node:assert/strict";
import test from "node:test";
import { migrateNotes } from "./notes.ts";

test("old notes load unassigned, and a saved target box is kept", () => {
  const notes = migrateNotes([
    { id: "box-1", title: "Box", body: "notes" },
    { id: "box-2", title: "DC", body: "", boxIp: "  10.10.10.10\n" },
    { id: "", title: "no", body: "" },
    null,
    { id: "box-3", title: "x", body: "y", boxIp: 12 },
    { title: "missing id", body: "" },
    { id: "box-4", title: "kept", body: "body", boxIp: "10.10.10.11" },
  ]);
  assert.equal(notes.length, 4);
  assert.deepEqual(notes[0], { id: "box-1", title: "Box", body: "notes", boxIp: "" });
  assert.equal(notes[1].boxIp, "10.10.10.10");
  assert.equal(notes[2].id, "box-3");
  assert.equal(notes[2].boxIp, "");
  assert.equal(notes[3].id, "box-4");
  assert.equal(notes[3].boxIp, "10.10.10.11");
  assert.equal(notes[3].body, "body");
});

test("a note list that is not a list does not load", () => {
  assert.deepEqual(migrateNotes(null), []);
  assert.deepEqual(migrateNotes({ id: "box-1", title: "Box", body: "" }), []);
  assert.deepEqual(migrateNotes("[]"), []);
});

test("a target box longer than the cap is cut, and the rest of the note stays", () => {
  const ip = `10.10.10.10-${"a".repeat(80)}`;
  const notes = migrateNotes([{ id: "box-1", title: "Box", body: "kept", boxIp: ip }]);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].boxIp.length, 80);
  assert.equal(notes[0].title, "Box");
  assert.equal(notes[0].body, "kept");
});
