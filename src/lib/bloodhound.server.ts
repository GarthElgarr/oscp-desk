import { accessSync, constants, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  BLOODHOUND_CLI,
  BLOODHOUND_PROBE_URL,
  BLOODHOUND_UI_URL,
  bloodhoundPlan,
  parseBloodhoundAction,
  type BloodhoundAction,
  type BloodhoundStatus,
} from "./bloodhound.ts";
import { jobId, openJob, spawnLiveJob } from "./live-jobs.server.ts";

const PROBE_MS = 500;
const START_TIMEOUT_MS = 15 * 60 * 1000;
const PREVIEW_TIMEOUT_MS = 30_000;

type BloodhoundHooks = {
  onKali?: (() => boolean) | null;
  cliAvailable?: (() => boolean) | null;
  probe?: ((url: string, timeoutMs: number) => Promise<boolean>) | null;
};

let hooks: BloodhoundHooks = {};

/** Tests replace Kali detection, PATH lookup, and the loopback probe. */
export function setBloodhoundHooks(next: BloodhoundHooks): void {
  hooks = { ...next };
}

export function deskOnKali(): boolean {
  if (hooks.onKali) return hooks.onKali();
  try {
    const release = readFileSync("/etc/os-release", "utf8");
    return /^ID=kali$/m.test(release);
  } catch {
    return false;
  }
}

export function bloodhoundCliAvailable(pathEnv = process.env.PATH ?? ""): boolean {
  if (hooks.cliAvailable) return hooks.cliAvailable();
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const full = path.join(dir, BLOODHOUND_CLI);
    try {
      if (!statSync(full).isFile()) continue;
      accessSync(full, constants.X_OK);
      return true;
    } catch {
      /* next PATH entry */
    }
  }
  return false;
}

/** Only http(s) URLs whose host is loopback. Anything else is refused and never fetched. */
export function loopbackHttpUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost" && host !== "::1") return null;
  return url;
}

export async function probeBloodhoundUi(url = BLOODHOUND_PROBE_URL, timeoutMs = PROBE_MS): Promise<boolean> {
  const parsed = loopbackHttpUrl(url);
  if (!parsed) return false;
  if (hooks.probe) return hooks.probe(parsed.href, timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(parsed, { method: "GET", redirect: "manual", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function bloodhoundStatus(): Promise<BloodhoundStatus> {
  const running = await probeBloodhoundUi(BLOODHOUND_PROBE_URL, PROBE_MS);
  return { running, url: BLOODHOUND_UI_URL, cliAvailable: bloodhoundCliAvailable() };
}

export function bloodhoundRequest(body: unknown): { action: BloodhoundAction; id: string } | { error: string } {
  if (!body || typeof body !== "object") return { error: "The request was not JSON." };
  const row = body as { action?: unknown; id?: unknown };
  const action = parseBloodhoundAction(row.action);
  if (!action) return { error: "That BloodHound action is not one this desk will run." };
  const id = jobId(row.id);
  if (!id) return { error: "The scan id is missing." };
  return { action, id };
}

export function startBloodhound(id: string, action: BloodhoundAction): boolean {
  const plan = bloodhoundPlan(action);
  if (!deskOnKali()) {
    const handle = openJob({
      id,
      tool: "bloodhound",
      title: plan.title,
      command: plan.command,
      timeoutMs: PREVIEW_TIMEOUT_MS,
      maxOut: 20_000,
    });
    if (!handle) return false;
    handle.push(
      "This machine is not Kali, so BloodHound was not started or stopped.\n" +
        "Open the desk on Kali and press the button again. That click runs:\n" +
        `${plan.command}\n`,
    );
    handle.finish("");
    return true;
  }
  return spawnLiveJob({
    id,
    tool: "bloodhound",
    title: plan.title,
    command: plan.command,
    bin: plan.bin,
    args: [...plan.args],
    timeoutMs: START_TIMEOUT_MS,
    maxOut: 400_000,
    missing: "bloodhound-cli was not found. On Kali: sudo apt install bloodhound-cli && bloodhound-cli install\n",
    doneLine: (code, stopped) => (stopped ? "\n[stopped]\n" : `\n[bloodhound-cli exit ${code ?? "unknown"}]\n`),
  });
}

export function bloodhoundHttp(body: unknown): Response {
  const plan = bloodhoundRequest(body);
  if ("error" in plan) return new Response(`${plan.error}\n`, { status: 400 });
  if (!startBloodhound(plan.id, plan.action)) {
    return new Response("Too many scans are already running. Stop one before starting another.\n", { status: 429 });
  }
  return Response.json({ ok: true });
}
