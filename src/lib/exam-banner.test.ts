import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("an exam ledger error sits at the top of the lock box and a success clears it", () => {
  const ui = readFileSync(new URL("../components/global-config.tsx", import.meta.url), "utf8");
  const banner = ui.indexOf("data-exam-problem");
  const title = ui.indexOf("EXAM LOCK");
  const scope = ui.indexOf(">SCOPE<");
  assert.ok(banner > 0 && banner < title && title < scope);
  assert.match(ui, /setProblem\(result\.error \? result\.error : ""\)/);
  assert.match(ui, /Turn off/);
  assert.match(ui, /Turn on/);
  assert.match(ui, /fetchExam/);
  assert.equal(ui.includes('{exam.on ? "On" : "Off, lab only"}'), false);
  assert.equal(ui.includes('{problem ? <p className="mt-2 text-sm text-fg">{problem}</p>'), false);
});

test("exam lock can reset the ledger and a bad file shows the shell fallback", () => {
  const ui = readFileSync(new URL("../components/global-config.tsx", import.meta.url), "utf8");
  assert.match(ui, /Reset ledger/);
  assert.match(ui, /Confirm reset/);
  assert.match(ui, /Cancel/);
  assert.match(ui, /\.bad backup/);
  assert.match(ui, /LEDGER_RESET_SHELL/);
  assert.match(ui, /The exam ledger file on disk is not valid\. Restore a backup\./);
  assert.match(ui, /action: "reset"/);
  const shared = readFileSync(new URL("./exam-ledger.ts", import.meta.url), "utf8");
  assert.match(shared, /mv data\/exam-ledger\.json data\/exam-ledger\.json\.bad/);
  const route = readFileSync(new URL("../routes/api/exam.ts", import.meta.url), "utf8");
  assert.match(route, /readJsonBody/);
  assert.match(route, /updateLedger/);
});
