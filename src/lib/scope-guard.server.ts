import { examBlock, OUTSIDE_SCOPE } from "./exam-block.ts";
import { readLedger } from "./exam-ledger.server.ts";
import { bannedCommand } from "./exam-rules.ts";
import { ipInScope } from "./exam-ledger.ts";

/** Null when the target is allowed. The message when the exam scope excludes it. */
export function targetAllowed(target: string, root = process.cwd()): string | null {
  const found = readLedger(root);
  if (found.error) return found.error;
  const ledger = found.ledger;
  if (ledger.scope.length === 0) return null;
  if (!target.trim() || !ipInScope(target.trim(), ledger.scope)) return OUTSIDE_SCOPE;
  return null;
}

export function commandAllowed(command: string, root = process.cwd()): string | null {
  const found = readLedger(root);
  if (found.error) return found.error;
  return bannedCommand(command, found.ledger.on);
}

export function examGuard(targets: readonly string[], command: string, root = process.cwd()): string | null {
  const found = readLedger(root);
  if (found.error) return found.error;
  return examBlock(found.ledger, targets, command);
}
