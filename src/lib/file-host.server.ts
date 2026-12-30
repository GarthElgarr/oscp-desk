import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { FILE_HOST_COPY_SCRIPT } from "./transfer-plan.ts";
import { uploadPublicPath } from "./upload-path.ts";
import { brandLinkHtml } from "./brand.ts";
import {
  UPLOAD_BATCH_CAP,
  UPLOAD_REQUEST_CAP,
  clearCustomFolder,
  listHostedFiles,
  readHosted,
  saveUpload,
  setCustomFolder,
  uploadLengthStatus,
  type HostedFiles,
  type UploadFile,
  type UploadTarget,
} from "./uploads.server.ts";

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

/** Loopback is the desk. A remote fetcher must not see other clients or local paths. */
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

function headerText(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function loopbackName(hostname: string): boolean {
  const name = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return name === "127.0.0.1" || name === "localhost" || name === "::1";
}

/**
 * Loopback POST still has to be same-origin.
 * A missing Origin is a non-browser tool. cross-site and same-site are refused.
 */
export function fileHostPostAllowed(input: {
  origin: string | undefined;
  secFetchSite: string | undefined;
  host: string | undefined;
}): boolean {
  const site = (input.secFetchSite ?? "").trim().toLowerCase();
  if (site === "cross-site" || site === "same-site") return false;
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = (input.origin ?? "").trim();
  if (!origin) return true;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" || url.username || url.password) return false;
  if (!loopbackName(url.hostname)) return false;
  const hostHeader = (input.host ?? "").trim();
  if (!hostHeader) return false;
  let hostUrl: URL;
  try {
    hostUrl = new URL(`http://${hostHeader}`);
  } catch {
    return false;
  }
  if (!loopbackName(hostUrl.hostname) || hostUrl.hostname.toLowerCase() !== url.hostname.toLowerCase()) return false;
  const originPort = url.port || "80";
  const hostPort = hostUrl.port || "80";
  return originPort === hostPort;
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

function fileHref(file: UploadFile): string {
  const encoded = uploadPublicPath(file.source, file.name).split("/").map(encodeURIComponent).join("/");
  return `/${encoded}`;
}

function copyButton(os: "linux" | "windows", link: string, name: string): string {
  const label = os === "linux" ? "Linux" : "Windows";
  return `<button type="button" class="copy-cmd" data-os="${os}" data-href="${escape(link)}" data-name="${escape(name)}" data-label="${label}">${label}</button>`;
}

function fileRow(file: UploadFile): string {
  const link = fileHref(file);
  return `<tr><td><a href="${link}">${escape(file.name)}</a></td><td><span class="badge ${file.source}">${file.source}</span></td><td class="size">${file.size} bytes</td><td class="get-cell"><a class="get" href="${link}">download</a>${copyButton("linux", link, file.name)}${copyButton("windows", link, file.name)}</td></tr>`;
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
td.get-cell { white-space: nowrap; }
button.copy-cmd { margin-left: 6px; padding: 2px 8px; min-height: 0; }
.empty { color: #8eaa9c; }
.dir-line { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; margin: 0 0 8px; }
code.dir { color: #e7f6ee; overflow-wrap: anywhere; }
.err { margin: 0 0 12px; color: #ffb4a8; }
form.stack { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; margin: 0 0 12px; }
label.field { display: flex; flex-direction: column; gap: 4px; min-width: 12rem; flex: 1; color: #8eaa9c; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
label.check { display: flex; gap: 8px; align-items: center; min-height: 36px; color: #8eaa9c; font-size: 12px; letter-spacing: 0.04em; text-transform: none; }
input[type="text"], input[type="search"], select {
  min-height: 36px;
  width: 100%;
  background: #0c1412;
  color: #e7f6ee;
  border: 1px solid #1a3c36;
  padding: 6px 8px;
  font: inherit;
  letter-spacing: 0;
  text-transform: none;
}
input[type="file"] { color: #8eaa9c; font: inherit; letter-spacing: 0; text-transform: none; }
button {
  min-height: 36px;
  background: transparent;
  color: #3df0ff;
  border: 1px solid #3df0ff;
  padding: 6px 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
button:hover { background: rgba(61, 240, 255, 0.1); }
button.warn { color: #d4a054; border-color: #d4a054; }
button.warn:hover { background: rgba(212, 160, 84, 0.1); }
.badge { display: inline-block; border: 1px solid #1a3c36; padding: 1px 6px; letter-spacing: 0.12em; text-transform: uppercase; font-size: 10px; }
.badge.default { color: #3df0ff; border-color: rgba(61, 240, 255, 0.7); }
.badge.custom { color: #d4a054; border-color: rgba(212, 160, 84, 0.8); }
.finder {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  margin: 0 0 10px;
  padding: 8px 10px;
  background: #070b0a;
  border: 1px solid rgba(61, 240, 255, 0.4);
  box-shadow: 0 0 0 1px rgba(125, 202, 160, 0.28), 0 0 16px rgba(61, 240, 255, 0.05);
}
.finder label {
  margin: 0;
  color: #3df0ff;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  text-shadow: 0 0 10px rgba(61, 240, 255, 0.45);
}
.finder input[type="search"] {
  flex: 1 1 16rem;
  width: auto;
  min-width: 12rem;
  background: #0c1412;
  appearance: none;
}
.finder input[type="search"]:focus {
  outline: none;
  border-color: #3df0ff;
  box-shadow: 0 0 0 1px rgba(61, 240, 255, 0.4);
}
.finder input[type="search"]::placeholder { color: #5d756a; }
.finder input[type="search"]::-webkit-search-cancel-button,
.finder input[type="search"]::-webkit-search-decoration { -webkit-appearance: none; appearance: none; display: none; }
.finder a.refresh {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  color: #3df0ff;
  border: 1px solid #3df0ff;
  padding: 6px 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-size: 11px;
  text-decoration: none;
}
.finder a.refresh:hover { background: rgba(61, 240, 255, 0.1); }
.find-count { margin: 0; color: #8eaa9c; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; white-space: nowrap; }
tr[hidden] { display: none; }
footer { display: flex; justify-content: space-between; gap: 12px; margin: 22px 0 8px; padding-top: 12px; border-top: 1px solid #1a3c36; color: #8eaa9c; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; }
@media (max-width: 640px) {
  header { flex-direction: column; align-items: flex-start; }
  h1 { font-size: 22px; }
}
a.brand-link, a.brand-link:visited { color: inherit; text-decoration: none; }
a.brand-link:hover, a.brand-link:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
`;

function connectionsTable(): string {
  const rows = connectionLog();
  const body = rows.length
    ? rows.map(connectionRow).join("")
    : `<tr><td class="empty" colspan="5">No connections yet.</td></tr>`;
  return `<h2>Connections</h2><p class="hint">Newest first.</p><div class="scroll"><table class="log"><thead><tr><th>Time</th><th>Address</th><th>Method</th><th>Path</th><th>User-Agent</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function localControls(listing: HostedFiles, error: string): string {
  const custom = listing.customRoot
    ? `<code class="dir">${escape(listing.customRoot)}</code>`
    : `<span class="muted">Not set. Choose a folder on this machine, such as /tmp/transfer.</span>`;
  const notice = [error, listing.customError].filter(Boolean).join(" ");
  const customOption = listing.customRoot
    ? `<option value="custom" selected>Custom folder</option><option value="default">Default folder</option>`
    : `<option value="custom" disabled>Custom folder</option><option value="default" selected>Default folder</option>`;
  const uploadHint = listing.customRoot
    ? "Files land in the folder selected below and show up in the table after the page reloads."
    : "Set a custom folder above to upload into a folder you choose. You can still upload into the default folder.";
  return `<h2>Folders</h2><p class="hint">Drop files into either folder on this machine. They show up in the table below.</p><p class="dir-line"><span class="badge default">default</span> <code class="dir">${escape(listing.root)}</code></p><p class="dir-line"><span class="badge custom">custom</span> ${custom}</p>${notice ? `<p class="err">${escape(notice)}</p>` : ""}<form class="stack" method="post" action="/"><input type="hidden" name="action" value="set-folder"><label class="field">Custom folder<input type="text" name="folder" value="${escape(listing.customRoot)}" placeholder="/tmp/transfer" spellcheck="false" autocomplete="off"></label><button type="submit">Save custom folder</button></form><form class="stack" method="post" action="/"><input type="hidden" name="action" value="clear-folder"><button class="warn" type="submit">Clear custom folder</button></form><h2>Upload</h2><p class="hint">${uploadHint}</p><form class="stack" method="post" action="/" enctype="multipart/form-data"><input type="hidden" name="action" value="upload"><label class="field">Destination<select name="target">${customOption}</select></label><label class="field">Files<input type="file" name="file" multiple></label><label class="check"><input type="checkbox" name="overwrite" value="1"> Replace an existing file</label><button type="submit">Upload</button></form>`;
}

/** Inline filter for the files table. It is the same on loopback and remote pages. */
const FILE_FIND_SCRIPT = `(function () {
  var input = document.getElementById("file-find");
  var table = document.getElementById("files");
  var clearBtn = document.getElementById("file-find-clear");
  var count = document.getElementById("file-find-count");
  var none = document.getElementById("file-find-empty");
  if (!input || !table || !table.tBodies[0]) return;
  var body = table.tBodies[0];

  function apply() {
    var query = input.value.trim().toLowerCase();
    var shown = 0;
    var total = 0;
    var rows = body.rows;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (row === none) continue;
      var nameCell = row.cells[0];
      var folderCell = row.cells[1];
      if (!nameCell || !folderCell || nameCell.colSpan > 1) {
        row.hidden = query.length > 0;
        continue;
      }
      total += 1;
      var name = (nameCell.textContent || "").toLowerCase();
      var folder = (folderCell.textContent || "").toLowerCase();
      var hit = query.length === 0 || name.indexOf(query) !== -1 || folder.indexOf(query) !== -1;
      row.hidden = !hit;
      if (hit) shown += 1;
    }
    if (none) none.hidden = !(query.length > 0 && shown === 0);
    if (!count) return;
    if (query.length === 0) count.textContent = total === 1 ? "1 file" : total + " files";
    else count.textContent = shown === 1 ? "1 match" : shown + " matches";
  }

  input.addEventListener("input", apply);
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      input.value = "";
      apply();
      input.focus();
    });
  }
  document.addEventListener("keydown", function (event) {
    var target = event.target;
    var tag = target && target.tagName;
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      input.focus();
      input.select();
    }
  });
  input.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" && event.key !== "Esc") return;
    event.preventDefault();
    if (input.value) {
      input.value = "";
      apply();
    } else input.blur();
  });
  apply();
})();`;

function fileCountLabel(total: number): string {
  return total === 1 ? "1 file" : `${total} files`;
}

/**
 * Reloads the page with a plain GET, so both folders are scanned again.
 * The page is sent with Cache-Control: no-store, so the reload is never a cached copy.
 */
function fileRefresh(): string {
  return `<a class="refresh" id="file-refresh" href="/">Refresh</a>`;
}

function fileFinder(total: number): string {
  return `<div class="finder" role="search"><label for="file-find">Find</label><input id="file-find" type="search" placeholder="Name or folder" spellcheck="false" autocomplete="off" autocapitalize="off" enterkeyhint="search" aria-controls="files"><button type="button" id="file-find-clear">Clear</button>${fileRefresh()}<p class="find-count" id="file-find-count" aria-live="polite">${fileCountLabel(total)}</p></div>`;
}

function indexHtml(listing: HostedFiles, local: boolean, error: string): string {
  const rows = listing.files.length
    ? listing.files.map(fileRow).join("")
    : `<tr class="empty"><td class="empty" colspan="4">The folder is empty.</td></tr>`;
  const controls = local ? localControls(listing, error) : "";
  const connections = local ? connectionsTable() : "";
  const bodyRows = `${rows}<tr id="file-find-empty" hidden><td class="empty" colspan="4">No files match.</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>File transfer</title><style>${INDEX_STYLE}</style></head><body><div class="wrap"><div class="frame"><span class="tick tl"></span><span class="tick tr"></span><span class="tick bl"></span><span class="tick br"></span><header><div><p class="kicker">${brandLinkHtml()}</p><h1>File transfer</h1><p class="lede">These files are served for transfer. Default files stay at /name. Custom files are at /custom/name, and also at /name when the default folder does not already have that file.</p></div><p class="stamp">${brandLinkHtml()}</p></header>${controls}<h2>Files</h2>${fileFinder(listing.files.length)}<div class="scroll"><table id="files"><thead><tr><th>Name</th><th>Folder</th><th>Size</th><th>Get</th></tr></thead><tbody>${bodyRows}</tbody></table></div>${connections}<footer><span>${brandLinkHtml()}</span><span>File host</span></footer></div></div><script>${FILE_FIND_SCRIPT}${FILE_HOST_COPY_SCRIPT}</script></body></html>`;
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

function textHeaders(): Record<string, string> {
  return { [HEADER]: "1", "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
}

function textReply(status: number, body: string): FileHostReply {
  return { status, headers: textHeaders(), body };
}

function htmlHeaders(): Record<string, string> {
  return { "content-type": "text/html; charset=utf-8", [HEADER]: "1", "cache-control": "no-store" };
}

function redirectHome(): FileHostReply {
  return { status: 303, headers: { location: "/", [HEADER]: "1", "cache-control": "no-store" } };
}

async function renderIndex(remoteAddress: string | undefined, error = ""): Promise<FileHostReply> {
  const listing = await listHostedFiles();
  const local = isLocalFileHostViewer(remoteAddress);
  return {
    status: error ? 400 : 200,
    headers: htmlHeaders(),
    body: indexHtml(listing, local, local ? error : ""),
  };
}

function stringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

async function postedForm(bytes: Buffer, contentType: string): Promise<FormData | null> {
  try {
    const request = new Request("http://127.0.0.1/", {
      method: "POST",
      headers: { "content-type": contentType },
      body: new Uint8Array(bytes),
    });
    return await request.formData();
  } catch {
    return null;
  }
}

async function handleUpload(form: FormData, remoteAddress: string | undefined): Promise<FileHostReply> {
  const rawTarget = stringField(form.get("target"));
  const target: UploadTarget | null =
    rawTarget === "custom" ? "custom" : rawTarget === "" || rawTarget === "default" ? "default" : null;
  if (!target) return renderIndex(remoteAddress, "Choose the default folder or the custom folder.");
  const overwrite = form.get("overwrite") === "1";
  const files = form.getAll("file").filter((item): item is File => item instanceof File && item.name.trim() !== "");
  if (files.length === 0) return renderIndex(remoteAddress, "Choose a file.");
  if (files.length > UPLOAD_BATCH_CAP) return renderIndex(remoteAddress, "Ten files at a time.");
  const errors: string[] = [];
  for (const item of files) {
    const bytes = Buffer.from(await item.arrayBuffer());
    const result = await saveUpload(item.name, bytes, overwrite, target);
    if ("error" in result) errors.push(result.error);
  }
  if (errors.length) return renderIndex(remoteAddress, errors.join(" "));
  return redirectHome();
}

async function handlePost(input: {
  remoteAddress: string | undefined;
  contentType: string;
  body: Buffer;
}): Promise<FileHostReply> {
  const form = await postedForm(input.body, input.contentType);
  if (!form) return textReply(400, "The upload was not a form.");
  const action = stringField(form.get("action")) || "upload";
  if (action === "set-folder") {
    const result = await setCustomFolder(stringField(form.get("folder")));
    if ("error" in result) return renderIndex(input.remoteAddress, result.error);
    return redirectHome();
  }
  if (action === "clear-folder") {
    await clearCustomFolder();
    return redirectHome();
  }
  if (action !== "upload") return renderIndex(input.remoteAddress, "That action is not supported.");
  return handleUpload(form, input.remoteAddress);
}

/** One file-host response. GET and HEAD are logged. Local viewers can change folders and upload. */
export async function serveFileRequest(input: {
  method: string | undefined;
  url: string | undefined;
  remoteAddress: string | undefined;
  userAgent: string | string[] | undefined;
  host?: string | string[] | undefined;
  origin?: string | string[] | undefined;
  secFetchSite?: string | string[] | undefined;
  contentType?: string | string[] | undefined;
  contentLength?: string | null | undefined;
  body?: Buffer;
}): Promise<FileHostReply> {
  if (input.method === "POST") {
    if (!isLocalFileHostViewer(input.remoteAddress)) return textReply(403, "Forbidden");
    if (
      !fileHostPostAllowed({
        origin: headerText(input.origin),
        secFetchSite: headerText(input.secFetchSite),
        host: headerText(input.host),
      })
    ) {
      return textReply(403, "Forbidden");
    }
    const lengthStatus = uploadLengthStatus(input.contentLength ?? null);
    if (lengthStatus === 411) return textReply(411, "Send the upload with a length.\n");
    if (lengthStatus === 413) return textReply(413, "That upload is over 210 MB.\n");
    const body = input.body ?? Buffer.alloc(0);
    if (body.byteLength > UPLOAD_REQUEST_CAP) return textReply(413, "That upload is over 210 MB.\n");
    let pathname = "/";
    try {
      pathname = new URL(input.url ?? "/", "http://127.0.0.1").pathname;
    } catch {
      return textReply(500, "Error");
    }
    if (pathname !== "/") return textReply(404, "Not found");
    const contentType = headerText(input.contentType);
    if (!contentType) return textReply(400, "The upload was not a form.");
    return handlePost({ remoteAddress: input.remoteAddress, contentType, body });
  }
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
    const listing = await listHostedFiles();
    const headers = htmlHeaders();
    if (method === "HEAD") return { status: 200, headers };
    return {
      status: 200,
      headers,
      body: indexHtml(listing, isLocalFileHostViewer(input.remoteAddress), ""),
    };
  }
  const file = await readHosted(rel);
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

async function readLimited(req: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk);
    total += buf.length;
    if (total > limit) {
      req.destroy();
      const error = new Error("too large") as NodeJS.ErrnoException;
      error.code = "ETOOBIG";
      throw error;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    let body: Buffer | undefined;
    if (req.method === "POST") {
      const remoteAddress = req.socket.remoteAddress;
      const allowed =
        isLocalFileHostViewer(remoteAddress) &&
        fileHostPostAllowed({
          origin: headerText(req.headers.origin),
          secFetchSite: headerText(req.headers["sec-fetch-site"]),
          host: headerText(req.headers.host),
        });
      if (!allowed) {
        res.writeHead(403, textHeaders());
        res.end("Forbidden");
        req.resume();
        return;
      }
      const lengthStatus = uploadLengthStatus(headerText(req.headers["content-length"]) || null);
      if (lengthStatus) {
        res.writeHead(lengthStatus, textHeaders());
        res.end(lengthStatus === 411 ? "Send the upload with a length.\n" : "That upload is over 210 MB.\n");
        req.resume();
        return;
      }
      try {
        body = await readLimited(req, UPLOAD_REQUEST_CAP);
      } catch {
        if (!res.headersSent) res.writeHead(413, textHeaders());
        res.end("That upload is over 210 MB.\n");
        return;
      }
    }
    const result = await serveFileRequest({
      method: req.method,
      url: req.url,
      remoteAddress: req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
      host: req.headers.host,
      origin: req.headers.origin,
      secFetchSite: req.headers["sec-fetch-site"],
      contentType: req.headers["content-type"],
      contentLength: headerText(req.headers["content-length"]),
      body,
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
