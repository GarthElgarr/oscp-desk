import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COVERAGE_DISMISS_KEY,
  dismissCoverage,
  dismissedFor,
  emptyCoverageDismissals,
  parseCoverageDismissals,
  readCoverageDismissals,
  restoreCoverage,
  writeCoverageDismissals,
  type CoverageStorage,
} from "./coverage-dismiss.ts";
import { buildDeskBackup, importDeskBackup } from "./desk-backup.ts";

function memory(): CoverageStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("coverage dismissal store", () => {
  it("dismisses per workspace and keeps other workspaces alone", () => {
    let doc = emptyCoverageDismissals();
    doc = dismissCoverage(doc, "192.0.2.10", "ssh-keys");
    doc = dismissCoverage(doc, "192.0.2.10", "ssh-keys");
    doc = dismissCoverage(doc, "default", "http-dirs");
    assert.deepEqual(dismissedFor(doc, "192.0.2.10"), ["ssh-keys"]);
    assert.deepEqual(dismissedFor(doc, "default"), ["http-dirs"]);
    assert.deepEqual(dismissedFor(doc, "192.0.2.11"), []);
    doc = restoreCoverage(doc, "192.0.2.10");
    assert.deepEqual(dismissedFor(doc, "192.0.2.10"), []);
    assert.deepEqual(dismissedFor(doc, "default"), ["http-dirs"]);
  });

  it("round-trips through storage and removes the key when empty", () => {
    const storage = memory();
    const doc = dismissCoverage(emptyCoverageDismissals(), "dc01", "ad-bloodhound");
    writeCoverageDismissals(storage, doc);
    assert.deepEqual(readCoverageDismissals(storage), doc);
    writeCoverageDismissals(storage, emptyCoverageDismissals());
    assert.equal(storage.data.has(COVERAGE_DISMISS_KEY), false);
  });

  it("is migration-safe with missing, broken, or older shapes", () => {
    assert.deepEqual(parseCoverageDismissals(null), emptyCoverageDismissals());
    assert.deepEqual(parseCoverageDismissals(""), emptyCoverageDismissals());
    assert.deepEqual(parseCoverageDismissals("{not json"), null);
    assert.deepEqual(parseCoverageDismissals(42), null);
    assert.deepEqual(parseCoverageDismissals({ version: 1, dismissed: [] }), null);
    assert.deepEqual(parseCoverageDismissals(["ssh-keys", "ssh-keys", 7, ""]), {
      version: 1,
      dismissed: { default: ["ssh-keys"] },
    });
    assert.deepEqual(
      parseCoverageDismissals({
        dismissed: { DC01: ["AD-BloodHound", null], empty: [], "  ": ["x"] },
      }),
      { version: 1, dismissed: { dc01: ["ad-bloodhound"] } },
    );
    const storage = memory();
    storage.setItem(COVERAGE_DISMISS_KEY, "garbage");
    assert.deepEqual(readCoverageDismissals(storage), emptyCoverageDismissals());
  });

  it("travels in the desk backup and older backups leave it alone", () => {
    const storage = memory();
    const doc = dismissCoverage(emptyCoverageDismissals(), "192.0.2.10", "smb-shares");
    writeCoverageDismissals(storage, doc);
    const file = buildDeskBackup(storage, new Date("2026-12-30T12:00:00Z"));
    assert.equal(file.included.includes("coverageDismissals"), true);
    assert.deepEqual(file.backup.coverageDismissals, doc);

    storage.removeItem(COVERAGE_DISMISS_KEY);
    const restored = importDeskBackup(file.json, storage);
    assert.equal(restored.ok, true);
    if (restored.ok) assert.equal(restored.restored.includes("coverageDismissals"), true);
    assert.deepEqual(readCoverageDismissals(storage), doc);

    const older = JSON.stringify({
      schemaVersion: 2,
      app: "oscp-desk",
      exportedAt: "x",
      notes: [],
    });
    const result = importDeskBackup(older, storage);
    assert.equal(result.ok, true);
    assert.deepEqual(readCoverageDismissals(storage), doc);

    const bad = JSON.stringify({ schemaVersion: 2, app: "oscp-desk", coverageDismissals: 5 });
    const skipped = importDeskBackup(bad, storage);
    assert.equal(skipped.ok, true);
    if (skipped.ok) assert.equal(skipped.skipped.includes("coverageDismissals"), true);
    assert.deepEqual(readCoverageDismissals(storage), doc);
  });
});
