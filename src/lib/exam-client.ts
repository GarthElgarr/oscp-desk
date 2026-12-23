import { deskFetch } from "./desk-fetch";
import type { ExamLedger } from "./exam-ledger.ts";
import { setExam } from "./exam-lock";

export type ExamPost = { ledger: ExamLedger | null; error: string; backup?: string };
export type ExamGet = { ledger: ExamLedger | null; error: string };

function isLedger(value: unknown): value is ExamLedger {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<ExamLedger>;
  return typeof row.on === "boolean" && typeof row.startedAt === "number" && typeof row.meterpreterHost === "string" && Array.isArray(row.hosts) && Array.isArray(row.scope) && Array.isArray(row.msf) && Array.isArray(row.audit);
}

function adopt(ledger: ExamLedger) {
  setExam({ on: ledger.on, host: ledger.meterpreterHost, startedAt: ledger.startedAt });
}

async function readBody(res: Response): Promise<{ data: unknown; text: string }> {
  const text = await res.text();
  try {
    return { data: text ? JSON.parse(text) : null, text };
  } catch {
    return { data: null, text };
  }
}

function errorText(res: Response, data: unknown, text: string, fallback: string): string {
  if (res.ok) return "";
  const wrapped = data && typeof data === "object" ? (data as { error?: unknown }) : null;
  const fromJson = typeof wrapped?.error === "string" ? wrapped.error : "";
  return fromJson || text.trim().slice(0, 240) || fallback;
}

function backupName(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const backup = (data as { backup?: unknown }).backup;
  return typeof backup === "string" && backup ? backup : undefined;
}

export async function fetchExam(): Promise<ExamGet> {
  try {
    const res = await deskFetch("/api/exam");
    const { data, text } = await readBody(res);
    const wrapped = data && typeof data === "object" ? (data as { ledger?: unknown }) : null;
    const ledger = isLedger(data) ? data : isLedger(wrapped?.ledger) ? wrapped.ledger : null;
    if (ledger) adopt(ledger);
    return { ledger, error: errorText(res, data, text, "The exam ledger did not load.") };
  } catch {
    return { ledger: null, error: "The exam ledger did not answer." };
  }
}

export async function postExam(body: unknown): Promise<ExamPost> {
  try {
    const res = await deskFetch("/api/exam", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const { data, text } = await readBody(res);
    const wrapped = data && typeof data === "object" ? (data as { error?: unknown; ledger?: unknown }) : null;
    const ledger = isLedger(data) ? data : isLedger(wrapped?.ledger) ? wrapped.ledger : null;
    if (ledger) adopt(ledger);
    const backup = backupName(data) ?? backupName(wrapped);
    return { ledger, error: errorText(res, data, text, "The exam ledger refused that."), backup };
  } catch {
    return { ledger: null, error: "The exam ledger did not answer." };
  }
}
