import { chmodSync, existsSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { applyLedger, emptyLedger, parseLedger, type ExamLedger } from "./exam-ledger.ts";
import { ensurePrivateDir, writePrivateFile } from "./private-file.ts";

export const LEDGER_CORRUPT = "The exam ledger file on disk is not valid. Restore a backup.";
export const LEDGER_PERMISSION =
  "Cannot read data/exam-ledger.json (permission denied). It may be owned by root from an earlier sudo run — fix with: sudo chown -R $USER:$USER data/ (or start the desk with sudo).";
export const LEDGER_WRITE =
  "Cannot write data/exam-ledger.json. Check the folder permissions, or start the desk with sudo.";

export type LedgerRead = {
  ledger: ExamLedger;
  error?: string;
};

export function ledgerFile(root = process.cwd()): string {
  return path.join(root, "data", "exam-ledger.json");
}

export function legacyLedgerFile(root = process.cwd()): string {
  return path.join(root, "scans", "exam-ledger.json");
}

let queue: Promise<void> = Promise.resolve();

export function migrateLedger(root: string) {
  const next = ledgerFile(root);
  const old = legacyLedgerFile(root);
  if (existsSync(next) || !existsSync(old)) return;
  ensurePrivateDir(path.dirname(next));
  renameSync(old, next);
  chmodSync(next, 0o600);
}

function errnoCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object" || !("code" in err)) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/** Missing files are empty. Permission errors stay distinct from invalid JSON. */
export function ledgerLoadError(err: unknown): string | undefined {
  const code = errnoCode(err);
  if (code === "ENOENT") return undefined;
  if (code === "EACCES" || code === "EPERM") return LEDGER_PERMISSION;
  return LEDGER_CORRUPT;
}

function load(root: string): LedgerRead {
  try {
    migrateLedger(root);
    const parsed = parseLedger(JSON.parse(readFileSync(ledgerFile(root), "utf8")));
    if (!parsed) return { ledger: emptyLedger(), error: LEDGER_CORRUPT };
    return { ledger: parsed };
  } catch (err) {
    const error = ledgerLoadError(err);
    return error ? { ledger: emptyLedger(), error } : { ledger: emptyLedger() };
  }
}

export function readLedger(root = process.cwd()): LedgerRead {
  return load(root);
}

function writeLedger(root: string, ledger: ExamLedger) {
  const file = ledgerFile(root);
  const tmp = `${file}.${process.pid}.tmp`;
  writePrivateFile(tmp, JSON.stringify(ledger));
  renameSync(tmp, file);
  chmodSync(file, 0o600);
}

function updateNow(action: unknown, now: number, root: string): { ledger: ExamLedger; error?: string } {
  const found = load(root);
  const replace = Boolean(action && typeof action === "object" && (action as { action?: unknown }).action === "replace");
  if (found.error && (found.error === LEDGER_PERMISSION || !replace)) {
    return { ledger: found.ledger, error: found.error };
  }
  const result = applyLedger(found.ledger, action, now);
  if (result.ledger !== found.ledger) {
    try {
      writeLedger(root, result.ledger);
    } catch (err) {
      const code = errnoCode(err);
      const error = code === "EACCES" || code === "EPERM" ? LEDGER_PERMISSION : LEDGER_WRITE;
      return { ledger: found.ledger, error };
    }
  }
  return result;
}

export function updateLedger(action: unknown, now = Date.now(), root = process.cwd()): Promise<{ ledger: ExamLedger; error?: string }> {
  const run = queue.then(() => updateNow(action, now, root));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
