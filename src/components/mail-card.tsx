import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { deskFetch } from "@/lib/desk-fetch";
import { MAIL_COMMANDS, MAIL_PORTS, mailCommand, mailPortAfter, mailWhy, type MailProtocol, type MailTls } from "@/lib/mail-card";
import { useGlobalField } from "@/lib/use-global-field";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

type SessionReply =
  | { ok: true; text: string; closed: boolean; tls: boolean; data: boolean }
  | { ok: false; error: string; invalid?: boolean; data?: boolean };

function newId(): string {
  const stamp = Date.now().toString(36);
  const extra = Math.random().toString(36).slice(2, 8);
  return `mail-${stamp}${extra}`.slice(0, 41);
}

async function post(body: Record<string, unknown>): Promise<SessionReply> {
  let response: Response;
  try {
    response = await deskFetch("/api/mail", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "The desk did not answer. Try again." };
  }
  if (!response.ok) {
    const text = (await response.text()).trim();
    return { ok: false, error: text || "The mail session failed." };
  }
  const data = (await response.json()) as { ok?: boolean; text?: string; closed?: boolean; tls?: boolean; data?: boolean; error?: string; invalid?: boolean };
  if (!data.ok) return { ok: false, error: data.error || "The mail session failed.", invalid: Boolean(data.invalid), data: Boolean(data.data) };
  return { ok: true, text: data.text ?? "", closed: Boolean(data.closed), tls: Boolean(data.tls), data: Boolean(data.data) };
}

export function MailCard() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  const [host, setHost] = useGlobalField(globals.target);
  const [protocol, setProtocol] = useState<MailProtocol>("smtp");
  const [tls, setTls] = useState<MailTls>("plain");
  const [port, setPort] = useState(MAIL_PORTS.smtp.plain);
  const [line, setLine] = useState("EHLO exam.local");
  const [transcript, setTranscript] = useState("");
  const [connected, setConnected] = useState(false);
  const [tlsOn, setTlsOn] = useState(false);
  const [dataMode, setDataMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLPreElement>(null);
  const idRef = useRef("");
  const alive = useRef(true);
  const plan = useMemo(() => mailCommand({ protocol, host, port, tls }), [protocol, host, port, tls]);
  const ready = "command" in plan;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const id = idRef.current;
      idRef.current = "";
      if (id) void post({ op: "close", id });
    };
  }, []);

  useEffect(() => {
    const node = box.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [transcript]);

  function append(text: string) {
    if (!text) return;
    setTranscript((current) => (current ? `${current}${text}` : text));
  }

  function chooseProtocol(next: MailProtocol) {
    setPort((current) => mailPortAfter(current, MAIL_PORTS[protocol][tls], MAIL_PORTS[next][tls]));
    setProtocol(next);
    const first = MAIL_COMMANDS[next][0];
    if (first) setLine(first.sample);
  }

  function chooseTls(next: MailTls) {
    setPort((current) => mailPortAfter(current, MAIL_PORTS[protocol][tls], MAIL_PORTS[protocol][next]));
    setTls(next);
  }

  async function connect() {
    if (!ready || busy) return;
    setBusy(true);
    const id = newId();
    const reply = await post({ op: "connect", id, host: host.trim(), port: port.trim(), protocol, tls });
    if (!alive.current) {
      await post({ op: "close", id });
      setBusy(false);
      return;
    }
    if (!reply.ok) {
      append(`!! ${reply.error}\n`);
      setConnected(false);
      setTlsOn(false);
      setDataMode(false);
      setBusy(false);
      return;
    }
    idRef.current = id;
    setConnected(true);
    setTlsOn(reply.tls);
    setDataMode(reply.data && !reply.closed);
    append(reply.text);
    if (reply.closed) {
      idRef.current = "";
      setConnected(false);
    }
    setBusy(false);
  }

  // In SMTP DATA mode a blank line is the header/body separator, so it can be sent.
  const canSend = connected && !busy && (dataMode || Boolean(line.trim()));

  async function send() {
    const id = idRef.current;
    const command = dataMode ? line : line.trim();
    if (!id || busy || (!dataMode && !command)) return;
    setBusy(true);
    const reply = await post({ op: "send", id, line: command });
    if (!alive.current) {
      setBusy(false);
      return;
    }
    if (!reply.ok) {
      append(`!! ${reply.error}\n`);
      if (reply.invalid) {
        // A rejected line does not end the session.
        setDataMode(Boolean(reply.data));
        setBusy(false);
        return;
      }
      idRef.current = "";
      setConnected(false);
      setTlsOn(false);
      setDataMode(false);
      setBusy(false);
      return;
    }
    append(reply.text);
    setTlsOn(reply.tls);
    setDataMode(reply.data && !reply.closed);
    if (dataMode) setLine("");
    if (reply.closed) {
      idRef.current = "";
      setConnected(false);
    }
    setBusy(false);
  }

  async function disconnect() {
    const id = idRef.current;
    idRef.current = "";
    setConnected(false);
    setTlsOn(false);
    setDataMode(false);
    if (!id) return;
    setBusy(true);
    await post({ op: "close", id });
    if (alive.current) setBusy(false);
  }

  async function copy() {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(plan.command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Mail</p>
        <h2 className="text-lg font-semibold">SMTP, POP3, and IMAP</h2>
        <p className="mt-1 text-sm text-muted">
          One connection. You type a protocol command and the raw reply is printed under it. Plain, STARTTLS or STLS, and the implicit TLS ports. The certificate is not checked. This does not try a list of names.
        </p>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PROTOCOL</span>
          <select className={control} value={protocol} disabled={connected || busy} onChange={(event) => chooseProtocol(event.target.value as MailProtocol)}>
            <option value="smtp">SMTP</option>
            <option value="pop3">POP3</option>
            <option value="imap">IMAP</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">TLS</span>
          <select className={control} value={tls} disabled={connected || busy} onChange={(event) => chooseTls(event.target.value as MailTls)}>
            <option value="plain">Plain</option>
            <option value="starttls">{protocol === "pop3" ? "STLS" : "STARTTLS"}</option>
            <option value="implicit">Implicit TLS</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">HOST</span>
          <input className={control} value={host} disabled={connected || busy} onChange={(event) => setHost(event.target.value)} placeholder="10.10.10.10" spellCheck={false} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">PORT</span>
          <input className={control} value={port} disabled={connected || busy} onChange={(event) => setPort(event.target.value)} spellCheck={false} />
        </label>
      </div>
      <div className="flex flex-col gap-2 px-4 pb-4">
        <p className="font-mono text-xs tracking-wide text-muted">COMMANDS</p>
        <p className="text-sm text-muted">Click a command to put it on the line. Edit it, then send it.</p>
        <ul className="flex max-h-64 flex-col gap-1 overflow-auto">
          {MAIL_COMMANDS[protocol].map((command) => (
            <li key={command.name}>
              <button
                type="button"
                onClick={() => setLine(command.sample)}
                className="flex w-full min-h-11 flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left hover:bg-bg"
              >
                <span className="font-mono text-xs text-primary">{command.name}</span>
                <span className="text-sm text-fg">{command.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-muted">SESSION{connected ? (tlsOn ? " · TLS" : " · PLAIN") : ""}{connected && dataMode ? " · DATA" : ""}</p>
          {connected ? (
            <button type="button" onClick={() => void disconnect()} disabled={busy} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40">
              Disconnect
            </button>
          ) : (
            <button type="button" onClick={() => void connect()} disabled={!ready || busy} className="inline-flex min-h-11 items-center rounded-lg border border-primary px-3 text-sm text-fg disabled:opacity-40">
              Connect
            </button>
          )}
        </div>
        <pre ref={box} className="max-h-80 min-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
          {transcript || "Connect, then type one command. The line you sent and the raw reply stay here."}
        </pre>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className={control}
            value={line}
            onChange={(event) => setLine(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void send();
              }
            }}
            placeholder={dataMode ? "One message line. A blank line separates the headers from the body. A line with only a dot ends it." : "One protocol command"}
            spellCheck={false}
            aria-label="Protocol command"
          />
          <button type="button" onClick={() => void send()} disabled={!canSend} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm text-fg disabled:opacity-40">
            Send
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-muted">COMMAND</p>
          <button type="button" onClick={() => void copy()} disabled={!ready} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted disabled:opacity-40">
            <Copy className="size-3.5" aria-hidden="true" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">{ready ? plan.command : plan.error}</pre>
        {ready ? <p className="text-sm text-fg">{mailWhy(protocol, tls)}</p> : null}
      </div>
    </article>
  );
}
