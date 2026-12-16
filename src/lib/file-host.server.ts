import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { listUploads, readUpload, type UploadFile } from "./uploads.server.ts";

export const FILE_HOST_PORT = 80;
/** Newest connections kept in memory. Older ones fall off the end. */
export const CONNECTION_LOG_CAP = 100;
const HEADER = "x-oscp-files";

let server: Server | null = null;
let listenError = "";

export type ConnectionEntry = {
  ip: string;
  at: string;
  method: "GET" | "HEAD";
  path: string;
  userAgent: string;
};

export type FileHostReply = {
  status: number;
  headers: Record<string, string>;
  body?: string | Buffer;
};

const connections: ConnectionEntry[] = [];

/** OSCP_FILE_PORT overrides the uploads listener. The default is 80. */
export function fileHostPort(): number {
  const raw = process.env.OSCP_FILE_PORT?.trim() ?? "";
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n >= 1 && n <= 65535) return n;
  }
  return FILE_HOST_PORT;
}

/** IPv4-mapped peers arrive as ::ffff:a.b.c.d. The log shows the plain address. */
export function clientIp(remoteAddress: string | undefined): string {
  const raw = remoteAddress ?? "";
  return raw.toLowerCase().startsWith("::ffff:") ? raw.slice("::ffff:".length) : raw;
}

/** Loopback is the desk. A remote fetcher must not see other clients. */
export function isLocalFileHostViewer(remoteAddress: string | undefined): boolean {
  const ip = clientIp(remoteAddress);
  return ip === "127.0.0.1" || ip === "::1";
}

export function recordConnection(entry: ConnectionEntry): void {
  connections.unshift({
    ip: clientIp(entry.ip),
    at: entry.at,
    method: entry.method,
    path: entry.path,
    userAgent: entry.userAgent,
  });
  if (connections.length > CONNECTION_LOG_CAP) connections.length = CONNECTION_LOG_CAP;
}

export function connectionLog(): readonly ConnectionEntry[] {
  return connections;
}

export function clearConnectionLog(): void {
  connections.length = 0;
}

function escape(value: string): string {
  return value
    .replaceAll("&", "\u0026amp;")
    .replaceAll("<", "\u0026lt;")
    .replaceAll(">", "\u0026gt;")
    .replaceAll('"', "\u0026quot;");
}

function userAgentText(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.join(", ");
  return "";
}

function fileRow(file: UploadFile): string {
  const href = file.name.split("/").map(encodeURIComponent).join("/");
  const link = `/${escape(href)}`;
  return `<tr><td><a href="${link}">${escape(file.name)}</a></td><td class="size">${file.size} bytes</td><td><a class="get" href="${link}">download</a></td></tr>`;
}

function formatWhen(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(iso)) return iso;
  return iso.replace("T", " ").replace(/\.\d+Z$/, "Z");
}

function connectionRow(row: ConnectionEntry): string {
  const agent = row.userAgent ? escape(row.userAgent) : `<span class="muted">\u2014</span>`;
  return `<tr><td class="when">${escape(formatWhen(row.at))}</td><td class="ip">${escape(row.ip)}</td><td class="method">${escape(row.method)}</td><td class="path">${escape(row.path)}</td><td class="ua">${agent}</td></tr>`;
}

const INDEX_STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  background:
    linear-gradient(rgba(61, 240, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(61, 240, 255, 0.045) 1px, transparent 1px),
    radial-gradient(ellipse at 0% 0%, rgba(61, 240, 255, 0.16), transparent 42%),
    radial-gradient(ellipse at 100% 0%, rgba(180, 108, 255, 0.14), transparent 38%),
    radial-gradient(ellipse at 80% 100%, rgba(125, 202, 160, 0.1), transparent 42%),
    #07090b;
  background-size: 28px 28px, 28px 28px, auto, auto, auto, auto;
  color: #e7f6ee;
  font: 14px/1.45 ui-monospace, "Cascadia Mono", "Segoe UI Mono", Menlo, Consolas, monospace;
}
body::before {
  content: "";
  pointer-events: none;
  position: fixed;
  inset: 0;
  background: repeating-linear-gradient(to bottom, transparent 0, transparent 3px, rgba(61, 240, 255, 0.035) 3px, rgba(61, 240, 255, 0.035) 4px);
}
.wrap { position: relative; max-width: 980px; margin: 0 auto; padding: 32px 20px 56px; }
.frame {
  position: relative;
  border: 1px solid rgba(61, 240, 255, 0.28);
  background: rgba(8, 16, 14, 0.88);
  box-shadow: 0 0 0 1px rgba(212, 160, 84, 0.28), 0 0 28px rgba(61, 240, 255, 0.08);
  padding: 22px 22px 8px;
}
.tick { position: absolute; width: 14px; height: 14px; border: 2px solid #3df0ff; }
.tick.tl { top: -2px; left: -2px; border-right: 0; border-bottom: 0; }
.tick.tr { top: -2px; right: -2px; border-left: 0; border-bottom: 0; }
.tick.bl { bottom: -2px; left: -2px; border-right: 0; border-top: 0; }
.tick.br { right: -2px; bottom: -2px; border-left: 0; border-top: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid #1a3c36; padding-bottom: 16px; }
.kicker { margin: 0; color: #3df0ff; letter-spacing: 0.28em; text-transform: uppercase; font-size: 11px; text-shadow: 0 0 12px rgba(61, 240, 255, 0.65); }
h1 { margin: 8px 0 0; font-size: 28px; font-weight: 600; letter-spacing: 0.02em; }
.lede { margin: 8px 0 0; color: #8eaa9c; max-width: 40rem; }
.stamp { margin: 0; border: 1px solid #d4a054; color: #d4a054; padding: 8px 12px; letter-spacing: 0.18em; text-transform: uppercase; font-size: 11px; box-shadow: 0 0 16px rgba(212, 160, 84, 0.18); white-space: nowrap; }
h2 { margin: 26px 0 8px; color: #7dcaa0; font-size: 12px; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; }
.hint { margin: 0 0 10px; color: #8eaa9c; font-size: 12px; }
.scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; background: #0c1412; border: 1px solid #1a3c36; box-shadow: 0 0 0 1px rgba(61, 240, 255, 0.1), 0 0 24px rgba(61, 240, 255, 0.05); }
th, td { padding: 10px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid #16332b; }
th { color: #3df0ff; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; background: #0c1613; }
tr:last-child td { border-bottom: 0; }
a { color: #5dffb1; text-decoration: none; }
a:hover { text-decoration: underline; }
.size, .muted, .ua { color: #8eaa9c; }
.when, .method, .ip, .path, .size { white-space: nowrap; }
.size { font-variant-numeric: tabular-nums; }
.ua { overflow-wrap: anywhere; }
table.log { min-width: 44rem; }
a.get { display: inline-block; border: 1px solid #3df0ff; color: #3df0ff; padding: 2px 8px; letter-spacing: 0.12em; text-transform: uppercase; font-size: 11px; }
a.get:hover { background: rgba(61, 240, 255, 0.1); text-decoration: none; }
.empty { color: #8eaa9c; }
footer { display: flex; justify-content: space-between; gap: 12px; margin: 22px 0 8px; padding-top: 12px; border-top: 1px solid #1a3c36; color: #8eaa9c; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; }
@media (max-width: 640px) {
  header { flex-direction: column; align-items: flex-start; }
  h1 { font-size: 22px; }
}
`;

function connectionsTable(): string {
  const rows = connectionLog();
  const body = rows.length
    ? rows.map(connectionRow).join("")
    : `<tr><td class="empty" colspan="5">No connections yet.</td></tr>`;
  return `<h2>Connections</h2><p class="hint">Newest first.</p><div class="scroll"><table class="log"><thead><tr><th>Time</th><th>Address</th><th>Method</th><th>Path</th><th>User-Agent</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function indexHtml(files: UploadFile[], showConnections: boolean): string {
  const rows = files.length
    ? files.map(fileRow).join("")
    : `<tr><td class="empty" colspan="3">The folder is empty.</td></tr>`;
  const connections = showConnections ? connectionsTable() : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>File transfer</title><style>${INDEX_STYLE}</style></head><body><div class="wrap"><div class="frame"><span class="tick tl"></span><span class="tick tr"></span><span class="tick bl"></span><span class="tick br"></span><header><div><p class="kicker">Kerberos Security</p><h1>File transfer</h1><p class="lede">These files are the desk uploads folder.</p></div><p class="stamp">Kerberos Security</p></header><h2>Files</h2><div class="scroll"><table><thead><tr><th>Name</th><th>Size</th><th>Get</th></tr></thead><tbody>${rows}</tbody></table></div>${connections}<footer><span>Kerberos Security</span><span>File host</span></footer></div></div></body></html>`;
}

function remember(
  method: "GET" | "HEAD",
  path: string,
  input: { remoteAddress: string | undefined; userAgent: string | string[] | undefined },
): void {
  recordConnection({
    ip: input.remoteAddress ?? "",
    at: new Date().toISOString(),
    method,
    path,
    userAgent: userAgentText(input.userAgent),
  });
}

/** One file-host response. GET and HEAD are logged. The index hides the log from anyone off loopback. */
export async function serveFileRequest(input: {
  method: string | undefined;
  url: string | undefined;
  remoteAddress: string | undefined;
  userAgent: string | string[] | undefined;
}): Promise<FileHostReply> {
  if (input.method !== "GET" && input.method !== "HEAD") {
    return { status: 405, headers: { [HEADER]: "1" }, body: "GET only" };
  }
  const method = input.method;
  let pathname: string;
  try {
    pathname = new URL(input.url ?? "/", "http://127.0.0.1").pathname;
  } catch {
    remember(method, input.url ?? "/", input);
    return { status: 500, headers: { [HEADER]: "1" }, body: "Error" };
  }
  let rel = "";
  try {
    rel = decodeURIComponent(pathname).replace(/^\/+/, "");
  } catch {
    remember(method, pathname, input);
    return { status: 400, headers: { [HEADER]: "1" }, body: "Bad path" };
  }
  remember(method, pathname, input);
  if (!rel) {
    const listing = await listUploads();
    const headers = {
      "content-type": "text/html; charset=utf-8",
      [HEADER]: "1",
      "cache-control": "no-store",
    };
    if (method === "HEAD") return { status: 200, headers };
    return {
      status: 200,
      headers,
      body: indexHtml(listing.files, isLocalFileHostViewer(input.remoteAddress)),
    };
  }
  const file = await readUpload(rel);
  if (!file) {
    return {
      status: 404,
      headers: { [HEADER]: "1", "content-type": "text/plain; charset=utf-8" },
      body: "Not found",
    };
  }
  const filename = file.name.replace(/["\r\n]/g, "");
  const headers = {
    "content-type": "application/octet-stream",
    "content-length": String(file.bytes.byteLength),
    "content-disposition": `attachment; filename="${filename}"`,
    [HEADER]: "1",
    "cache-control": "no-store",
  };
  if (method === "HEAD") return { status: 200, headers };
  return { status: 200, headers, body: file.bytes };
}

export function startFileHost(): void {
  if (server) return;
  const port = fileHostPort();
  server = createServer((req, res) => {
    void handle(req, res);
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    listenError =
      err.code === "EADDRINUSE"
        ? `Something else is already listening on port ${port}. On Kali that is often Apache. Run: systemctl stop apache2`
        : err.code === "EACCES"
          ? `Port ${port} needs the desk to be started as root.`
          : err.message;
    console.error("[file-host]", listenError);
  });
  server.listen(port, "0.0.0.0");
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    const result = await serveFileRequest({
      method: req.method,
      url: req.url,
      remoteAddress: req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
    });
    res.writeHead(result.status, result.headers);
    res.end(result.body);
  } catch {
    if (!res.headersSent) res.writeHead(500, { [HEADER]: "1" });
    res.end("Error");
  }
}

export async function fileHostStatus(): Promise<{ ok: boolean; error: string; port: number }> {
  const port = fileHostPort();
  if (listenError) return { ok: false, error: listenError, port };
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(800) });
    if (response.headers.get(HEADER) === "1") return { ok: true, error: "", port };
    return { ok: false, error: `Port ${port} answered, but it is not this uploads folder.`, port };
  } catch {
    return { ok: false, error: listenError || `Port ${port} is not listening yet.`, port };
  }
}
