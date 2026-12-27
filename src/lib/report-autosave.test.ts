import assert from "node:assert/strict";
import test from "node:test";
import { blankReport } from "./report-model.ts";
import { backupContentKey } from "./report-backup.ts";
import {
  DISK_AUTOSAVE_INTERVAL_MS,
  DISK_AUTOSAVE_SLOT_COUNT,
  diskAutosaveContentKey,
  diskAutosaveStatusText,
  diskAutosaveUnchanged,
  latestOccupiedSlot,
  nextRingSlot,
  parseSlot,
  previousRingSlot,
  slotFilename,
} from "./report-autosave.ts";

const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";

function sample() {
  const report = blankReport();
  report.osid = "OS-12345";
  report.summary = "One host fell.";
  const shots = new Map([["shot-1", { dataUrl: JPEG, w: 640, h: 480 }]]);
  report.hosts[0].shots = [{ id: "shot-1", caption: "local.txt" }];
  return { report, shots };
}

test("disk auto-save waits two minutes and keeps ten rotating slots", () => {
  assert.equal(DISK_AUTOSAVE_INTERVAL_MS, 120_000);
  assert.equal(DISK_AUTOSAVE_SLOT_COUNT, 10);
  assert.equal(slotFilename(1), "report-autosave-01.json");
  assert.equal(slotFilename(10), "report-autosave-10.json");
  assert.throws(() => slotFilename(0), /1 to 10/);
  assert.throws(() => slotFilename(11), /1 to 10/);
  assert.equal(parseSlot("7"), 7);
  assert.equal(parseSlot(10), 10);
  assert.equal(parseSlot(0), null);
  assert.equal(parseSlot(11), null);
  assert.equal(parseSlot("01"), 1);
});

test("the ring advances from 1 to 10 and then back to 1", () => {
  let slot = 1;
  const written: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    written.push(slot);
    slot = nextRingSlot(slot);
  }
  assert.deepEqual(written, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2]);
  assert.equal(slot, 3);
  assert.equal(previousRingSlot(1), 10);
  assert.equal(previousRingSlot(3), 2);
  assert.equal(latestOccupiedSlot(3, [{ slot: 1, savedAt: "a" }, { slot: 2, savedAt: "b" }]), 2);
  assert.equal(latestOccupiedSlot(1, []), null);
});

test("an unchanged report identity skips the disk write", () => {
  const { report, shots } = sample();
  const key = diskAutosaveContentKey(report, shots);
  assert.equal(key, backupContentKey(report, shots));
  assert.equal(diskAutosaveUnchanged(null, report, shots), false);
  assert.equal(diskAutosaveUnchanged(key, report, shots), true);
  report.summary = "Two hosts fell.";
  assert.equal(diskAutosaveUnchanged(key, report, shots), false);
});

test("the status line names the folder cadence, last slot, and next slot", () => {
  const formatWhen = (when: string | number) => String(when);
  assert.match(
    diskAutosaveStatusText({
      folder: "",
      lastSlot: null,
      lastSavedAt: null,
      nextSlot: 1,
      nextAt: null,
      formatWhen,
    }),
    /No disk folder yet/,
  );
  const line = diskAutosaveStatusText({
    folder: "/tmp/report-backups",
    lastSlot: 3,
    lastSavedAt: "saved",
    nextSlot: 4,
    nextAt: 99,
    formatWhen,
  });
  assert.match(line, /Last saved slot #03/);
  assert.match(line, /Next slot #04/);
  assert.match(line, /every 2 minutes when the report has changed/);
});
