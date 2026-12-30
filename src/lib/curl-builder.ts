export type CurlMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";
export type CurlBodyMode = "raw" | "json" | "form";

export type CurlHeader = { name: string; value: string; enabled: boolean };

export type CurlInput = {
  method: CurlMethod;
  url: string;
  headers: CurlHeader[];
  bodyMode: CurlBodyMode;
  body: string;
  cookie: string;
  insecure: boolean;
  follow: boolean;
  include: boolean;
  verbose: boolean;
};

export const CURL_METHODS: CurlMethod[] = [
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "HEAD",
  "OPTIONS",
];

export const CURL_BODY_MODES: { id: CurlBodyMode; label: string }[] = [
  { id: "raw", label: "Raw" },
  { id: "json", label: "JSON" },
  { id: "form", label: "Form" },
];

export const CURL_URL_PLACEHOLDER = "http://<ip>:<port>/path";

export const CURL_HEADER_PRESETS: { label: string; name: string; value: string }[] = [
  { label: "Content-Type: JSON", name: "Content-Type", value: "application/json" },
  { label: "Content-Type: form", name: "Content-Type", value: "application/x-www-form-urlencoded" },
  { label: "Authorization: Bearer", name: "Authorization", value: "Bearer <token>" },
  { label: "Accept: JSON", name: "Accept", value: "application/json" },
  { label: "User-Agent", name: "User-Agent", value: "Mozilla/5.0" },
  { label: "X-Forwarded-For", name: "X-Forwarded-For", value: "127.0.0.1" },
];

export const DEFAULT_CURL: CurlInput = {
  method: "GET",
  url: "",
  headers: [],
  bodyMode: "raw",
  body: "",
  cookie: "",
  insecure: false,
  follow: false,
  include: false,
  verbose: false,
};

/** Single-quote a value for a POSIX shell. Safe characters stay bare. */
export function shellQuote(value: string): string {
  if (value === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value) && !value.includes("<") && !value.includes(">"))
    return value;
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

function hasHeader(headers: CurlHeader[], name: string): boolean {
  const want = name.toLowerCase();
  return headers.some((h) => h.enabled && h.name.trim().toLowerCase() === want);
}

export function curlSendsBody(input: CurlInput): boolean {
  return input.body.trim().length > 0 && input.method !== "HEAD";
}

export function buildCurl(input: CurlInput): { command: string } | { error: string } {
  const url = input.url.trim();
  if (!url) return { error: "Type a URL, such as " + CURL_URL_PLACEHOLDER + "." };

  const flags: string[] = [];
  if (input.method === "HEAD") flags.push("-I");
  else if (input.method !== "GET" || curlSendsBody(input)) flags.push("-X " + input.method);
  if (input.insecure) flags.push("-k");
  if (input.follow) flags.push("-L");
  if (input.include) flags.push("-i");
  if (input.verbose) flags.push("-v");

  const active = input.headers.filter((h) => h.enabled && h.name.trim());
  for (const header of active) {
    flags.push("-H " + shellQuote(header.name.trim() + ": " + header.value.trim()));
  }
  const cookie = input.cookie.trim();
  if (cookie) flags.push("-b " + shellQuote(cookie));

  if (curlSendsBody(input)) {
    const body = input.body.replace(/\r\n/g, "\n");
    if (input.bodyMode === "form") {
      if (!hasHeader(active, "Content-Type")) {
        flags.push("-H " + shellQuote("Content-Type: application/x-www-form-urlencoded"));
      }
      flags.push("--data " + shellQuote(body));
    } else {
      if (input.bodyMode === "json" && !hasHeader(active, "Content-Type")) {
        flags.push("-H " + shellQuote("Content-Type: application/json"));
      }
      flags.push("--data-raw " + shellQuote(body));
    }
  }

  flags.push(shellQuote(url));
  if (flags.length <= 2) return { command: "curl " + flags.join(" ") };
  return { command: "curl " + flags.join(" \\\n  ") };
}

export function curlNotes(input: CurlInput): string[] {
  const notes: string[] = [];
  if (input.body.trim() && input.method === "HEAD")
    notes.push("HEAD asks for headers only, so the body is left out.");
  if (input.body.trim() && input.method === "GET")
    notes.push("A GET with a body uses -X GET --data-raw. Most servers ignore a GET body.");
  if (input.insecure)
    notes.push("-k skips the TLS certificate check. Use it for a self-signed lab certificate.");
  if (input.follow) notes.push("-L follows 3xx redirects to the Location header.");
  if (input.include) notes.push("-i prints the response headers before the body.");
  if (input.verbose)
    notes.push("-v prints the request headers curl sent, which is handy when a header is wrong.");
  return notes;
}
