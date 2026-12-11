import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { mailLine, type MailConnectInput } from "./mail-card.ts";

export type MailResult =
  | { ok: true; text: string; closed: boolean; tls: boolean; data: boolean }
  | { ok: false; error: string; invalid?: boolean; data?: boolean };

type PyReply = { ok?: boolean; error?: string; text?: string; closed?: boolean; tls?: boolean; data?: boolean; invalid?: boolean };

type Pending = (reply: PyReply) => void;

type Session = {
  id: string;
  child: ChildProcessWithoutNullStreams;
  pending: Pending | null;
  /** True while the SMTP session is reading a message body after DATA. */
  dataMode: boolean;
  buf: string;
  idle: ReturnType<typeof setTimeout> | null;
};

const sessions = new Map<string, Session>();
let gate: Promise<void> = Promise.resolve();

function scriptPath(): string {
  return path.resolve(process.cwd(), "tools/mail_client.py");
}

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = gate.then(work, work);
  gate = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function settle(session: Session, reply: PyReply) {
  const pending = session.pending;
  session.pending = null;
  if (pending) pending(reply);
}

function kill(session: Session) {
  if (session.idle) clearTimeout(session.idle);
  session.idle = null;
  sessions.delete(session.id);
  try {
    session.child.kill("SIGKILL");
  } catch {
    /* already gone */
  }
}

function bump(session: Session) {
  if (session.idle) clearTimeout(session.idle);
  session.idle = setTimeout(() => kill(session), 3 * 60 * 1000);
}

function attach(id: string, child: ChildProcessWithoutNullStreams): Session {
  const session: Session = { id, child, pending: null, dataMode: false, buf: "", idle: null };
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    session.buf += chunk;
    let nl = session.buf.indexOf("\n");
    while (nl >= 0) {
      const line = session.buf.slice(0, nl).trim();
      session.buf = session.buf.slice(nl + 1);
      nl = session.buf.indexOf("\n");
      if (!line) continue;
      let reply: PyReply;
      try {
        reply = JSON.parse(line) as PyReply;
      } catch {
        reply = { ok: false, error: "The mail client returned a line that was not JSON." };
      }
      settle(session, reply);
    }
  });
  child.on("error", () => {
    settle(session, { ok: false, error: "python3 was not found." });
    sessions.delete(id);
  });
  child.on("exit", () => {
    settle(session, { ok: false, error: "The mail client stopped." });
    if (session.idle) clearTimeout(session.idle);
    sessions.delete(id);
  });
  return session;
}

function ask(session: Session, payload: unknown, timeoutMs: number): Promise<PyReply> {
  return new Promise((resolve) => {
    if (session.pending) {
      resolve({ ok: false, error: "The last command is still waiting for a reply." });
      return;
    }
    const timer = setTimeout(() => {
      settle(session, { ok: false, error: "The server did not answer in time." });
      kill(session);
    }, timeoutMs);
    session.pending = (reply) => {
      clearTimeout(timer);
      resolve(reply);
    };
    try {
      session.child.stdin.write(`${JSON.stringify(payload)}\n`, (err) => {
        if (!err) return;
        clearTimeout(timer);
        settle(session, { ok: false, error: "The mail client stopped." });
        kill(session);
      });
    } catch {
      clearTimeout(timer);
      settle(session, { ok: false, error: "The mail client stopped." });
      kill(session);
    }
  });
}

function resultOf(reply: PyReply, fallback: string): MailResult {
  if (!reply.ok) {
    if (reply.invalid) return { ok: false, error: reply.error || fallback, invalid: true, data: Boolean(reply.data) };
    return { ok: false, error: reply.error || fallback };
  }
  return { ok: true, text: reply.text ?? "", closed: Boolean(reply.closed), tls: Boolean(reply.tls), data: Boolean(reply.data) };
}

export function mailConnect(input: MailConnectInput): Promise<MailResult> {
  return enqueue(async () => {
    for (const session of [...sessions.values()]) kill(session);
    const script = scriptPath();
    if (!existsSync(script)) return { ok: false, error: "The mail client is missing from tools/." };
    const child = spawn("python3", [script, "--json"], { shell: false, stdio: ["pipe", "pipe", "pipe"] });
    const session = attach(input.id, child);
    sessions.set(input.id, session);
    const reply = await ask(
      session,
      { op: "connect", host: input.host, port: Number(input.port), protocol: input.protocol, tls: input.tls, timeout: 20 },
      25_000,
    );
    if (!reply.ok) {
      kill(session);
      return resultOf(reply, "Could not connect.");
    }
    session.dataMode = Boolean(reply.data);
    bump(session);
    return resultOf(reply, "Could not connect.");
  });
}

export function mailSend(id: string, line: string): Promise<MailResult> {
  return enqueue(async () => {
    const session = sessions.get(id);
    if (!session) return { ok: false, error: "Connect first." };
    // Outside SMTP DATA mode the usual "one protocol line" rule applies.
    const checked = mailLine(line, session.dataMode);
    if (checked === null || (!session.dataMode && !checked)) {
      bump(session);
      return { ok: false, error: "Type one protocol line.", invalid: true, data: session.dataMode };
    }
    const reply = await ask(session, { op: "send", line: checked }, 25_000);
    if (!reply.ok) {
      // A rejected line leaves the session open so you can correct it.
      if (reply.invalid) {
        bump(session);
        return resultOf(reply, "Type one protocol line.");
      }
      kill(session);
      return resultOf(reply, "The command failed.");
    }
    session.dataMode = Boolean(reply.data) && !reply.closed;
    if (reply.closed) kill(session);
    else bump(session);
    return resultOf(reply, "The command failed.");
  });
}

export function mailClose(id: string): Promise<MailResult> {
  return enqueue(async () => {
    const session = sessions.get(id);
    if (!session) return { ok: true, text: "", closed: true, tls: false, data: false };
    await ask(session, { op: "close" }, 2_000);
    kill(session);
    return { ok: true, text: "", closed: true, tls: false, data: false };
  });
}

/** Drop every session. Tests call this so a failed case does not leave a process. */
export function mailShutdown(): Promise<void> {
  const waits = [...sessions.values()].map(
    (session) =>
      new Promise<void>((resolve) => {
        if (session.child.exitCode !== null || session.child.signalCode !== null) {
          kill(session);
          resolve();
          return;
        }
        session.child.once("exit", () => resolve());
        kill(session);
      }),
  );
  return Promise.all(waits).then(() => undefined);
}
