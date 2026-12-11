import { hostOrIp, portNumber } from "./scope-target.ts";

/** SMTP, POP3, and IMAP command reference, and the line the desk copies for the interactive client. */

export type MailProtocol = "smtp" | "pop3" | "imap";
export type MailTls = "plain" | "starttls" | "implicit";

export type MailCommand = { name: string; text: string; sample: string };

export const MAIL_COMMANDS: Record<MailProtocol, readonly MailCommand[]> = {
  smtp: [
    { name: "EHLO", text: "Identify yourself and ask which extensions this server supports.", sample: "EHLO exam.local" },
    { name: "HELO", text: "Identify yourself. Older servers expect HELO instead of EHLO.", sample: "HELO exam.local" },
    { name: "STARTTLS", text: "Ask the server to upgrade this plain connection to TLS.", sample: "STARTTLS" },
    { name: "AUTH", text: "Authenticate. The method is one the server listed after EHLO, such as AUTH LOGIN.", sample: "AUTH LOGIN" },
    { name: "MAIL FROM", text: "Start a message and name the sender.", sample: "MAIL FROM:<a@a.com>" },
    { name: "RCPT TO", text: "Name one recipient of the message you just started.", sample: "RCPT TO:<b@b.com>" },
    { name: "DATA", text: "Send the message. The server answers 354, then you type the headers and body, then a line that is only a dot.", sample: "DATA" },
    { name: "VRFY", text: "Ask whether this name is a mailbox.", sample: "VRFY root" },
    { name: "EXPN", text: "Ask for the members of a mailing list.", sample: "EXPN staff" },
    { name: "NOOP", text: "Do nothing. The reply shows the connection is still open.", sample: "NOOP" },
    { name: "RSET", text: "Abort the current message and start over.", sample: "RSET" },
    { name: "QUIT", text: "Close the session.", sample: "QUIT" },
  ],
  pop3: [
    { name: "CAPA", text: "List what this server supports, including STLS.", sample: "CAPA" },
    { name: "STLS", text: "Ask the server to upgrade this plain connection to TLS.", sample: "STLS" },
    { name: "USER", text: "Name the mailbox. PASS is the next line.", sample: "USER ada" },
    { name: "PASS", text: "Send the password for the USER you just named.", sample: "PASS <password>" },
    { name: "STAT", text: "Report how many messages are in the mailbox and how many octets they use.", sample: "STAT" },
    { name: "LIST", text: "List message numbers and sizes. LIST with a number is one line.", sample: "LIST" },
    { name: "UIDL", text: "Show the unique id of one message, or of every message when you omit the number.", sample: "UIDL" },
    { name: "RETR", text: "Download one whole message.", sample: "RETR 1" },
    { name: "TOP", text: "Show the headers and the first lines of one message.", sample: "TOP 1 5" },
    { name: "DELE", text: "Mark one message for deletion. QUIT is what commits it.", sample: "DELE 1" },
    { name: "NOOP", text: "Do nothing. The reply shows the connection is still open.", sample: "NOOP" },
    { name: "RSET", text: "Unmark every message you marked for deletion.", sample: "RSET" },
    { name: "QUIT", text: "Commit deletions and close the session.", sample: "QUIT" },
  ],
  imap: [
    { name: "CAPABILITY", text: "List what this server supports.", sample: "a1 CAPABILITY" },
    { name: "STARTTLS", text: "Ask the server to upgrade this plain connection to TLS.", sample: "a2 STARTTLS" },
    { name: "LOGIN", text: "Authenticate with a username and a password.", sample: "a3 LOGIN ada <password>" },
    { name: "AUTHENTICATE", text: "Authenticate with a SASL mechanism the server advertised.", sample: "a4 AUTHENTICATE PLAIN" },
    { name: "LIST", text: "List mailboxes that match a pattern.", sample: 'a5 LIST "" "*"' },
    { name: "SELECT", text: "Open a mailbox for reading and writing.", sample: "a6 SELECT INBOX" },
    { name: "EXAMINE", text: "Open a mailbox read-only.", sample: "a7 EXAMINE INBOX" },
    { name: "SEARCH", text: "Find messages that match a criterion, such as ALL or UNSEEN.", sample: "a8 SEARCH ALL" },
    { name: "FETCH", text: "Read the headers or the body of a message.", sample: "a9 FETCH 1 BODY[]" },
    { name: "STORE", text: "Change the flags on messages, such as \\Seen.", sample: "a10 STORE 1 +FLAGS (\\Seen)" },
    { name: "NOOP", text: "Do nothing. The reply shows the connection is still open.", sample: "a11 NOOP" },
    { name: "LOGOUT", text: "Close the session.", sample: "a12 LOGOUT" },
  ],
};

export const MAIL_PORTS: Record<MailProtocol, Record<MailTls, string>> = {
  smtp: { plain: "25", starttls: "587", implicit: "465" },
  pop3: { plain: "110", starttls: "110", implicit: "995" },
  imap: { plain: "143", starttls: "143", implicit: "993" },
};

const PROTOCOLS = new Set<MailProtocol>(["smtp", "pop3", "imap"]);
const TLS_MODES = new Set<MailTls>(["plain", "starttls", "implicit"]);

export function mailProtocol(value: unknown): MailProtocol | null {
  return typeof value === "string" && PROTOCOLS.has(value as MailProtocol) ? (value as MailProtocol) : null;
}

export function mailTls(value: unknown): MailTls | null {
  return typeof value === "string" && TLS_MODES.has(value as MailTls) ? (value as MailTls) : null;
}

/** A host name or IPv4 address. The metadata address and the unspecified address are refused. */
export function mailTarget(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const host = hostOrIp(value);
  if (!host) return null;
  if (host === "0.0.0.0" || host === "255.255.255.255" || host === "169.254.169.254") return null;
  return host;
}

export function mailPortNumber(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return portNumber(value.trim());
}

export function mailSessionId(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z][a-z0-9-]{0,40}$/.test(value)) return null;
  return value;
}

/**
 * One protocol line. A line break is rejected so a paste cannot send two commands.
 * In SMTP DATA mode the line is message text, so a blank or whitespace-only line
 * is allowed and the line is kept exactly as typed.
 */
export function mailLine(value: unknown, dataMode = false): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r/g, "");
  if (text.includes("\n") || text.includes("\0")) return null;
  if (dataMode) return text.length > 998 ? null : text;
  const line = text.trim();
  if (!line || line.length > 998) return null;
  return line;
}

/** Keep a port the user typed. A blank or the previous default follows the new protocol and TLS mode. */
export function mailPortAfter(current: string, previousDefault: string, nextDefault: string): string {
  if (current.trim() === "" || current.trim() === previousDefault) return nextDefault;
  return current;
}

/** The command that was sent, then each raw reply line. A blank reply line stays blank. */
export function formatExchange(sent: string, response: string): string {
  const lines = [`>> ${sent}`];
  if (response !== "") {
    for (const line of response.split("\n")) lines.push(`<< ${line}`);
  }
  return `${lines.join("\n")}\n`;
}

export function formatBanner(response: string): string {
  const lines = response.split("\n").filter((line) => line !== "");
  return lines.map((line) => `<< ${line}\n`).join("");
}

export function mailCommand(input: { protocol: MailProtocol; host: string; port: string; tls: MailTls }): { command: string } | { error: string } {
  const host = mailTarget(input.host);
  const port = mailPortNumber(input.port);
  if (!host) return { error: "Give a host name or an IPv4 address." };
  if (!port) return { error: "The port is a number from 1 to 65535." };
  return { command: `python3 tools/mail_client.py --protocol ${input.protocol} --host ${host} --port ${port} --tls ${input.tls}` };
}

export function mailWhy(protocol: MailProtocol, tls: MailTls): string {
  const tlsBit =
    tls === "implicit"
      ? "The socket is TLS before the banner."
      : tls === "starttls"
        ? "After the banner the client sends STARTTLS or STLS and upgrades when the server agrees."
        : "The session stays plain unless you type STARTTLS or STLS and the server agrees.";
  return `${protocol.toUpperCase()} on this host. You type one command and read the reply. ${tlsBit} The certificate is not checked.`;
}

export type MailConnectInput = { id: string; host: string; port: string; protocol: MailProtocol; tls: MailTls };

export function mailRequest(
  body: unknown,
): { op: "connect"; connect: MailConnectInput } | { op: "send"; id: string; line: string } | { op: "close"; id: string } | { error: string } {
  if (!body || typeof body !== "object") return { error: "The request was not JSON." };
  const row = body as { op?: unknown; id?: unknown; host?: unknown; port?: unknown; protocol?: unknown; tls?: unknown; line?: unknown };
  const id = mailSessionId(row.id);
  if (!id) return { error: "The session id is missing." };
  if (row.op === "close") return { op: "close", id };
  if (row.op === "send") {
    // Keep the line as typed here. mailSend trims it unless the session is in SMTP DATA mode.
    const line = mailLine(row.line, true);
    if (line === null) return { error: "Type one protocol line." };
    return { op: "send", id, line };
  }
  if (row.op !== "connect") return { error: "Unknown request." };
  const host = mailTarget(row.host);
  const port = mailPortNumber(typeof row.port === "string" ? row.port : "");
  const protocol = mailProtocol(row.protocol);
  const tls = mailTls(row.tls);
  if (!host) return { error: "Give a host name or an IPv4 address." };
  if (!port) return { error: "The port is a number from 1 to 65535." };
  if (!protocol) return { error: "Pick SMTP, POP3, or IMAP." };
  if (!tls) return { error: "Pick plain, STARTTLS, or implicit TLS." };
  return { op: "connect", connect: { id, host, port, protocol, tls } };
}
