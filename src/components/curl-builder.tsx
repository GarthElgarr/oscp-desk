import { useMemo, useState, type ReactNode } from "react";
import { Copy, Plus, X } from "lucide-react";
import {
  CURL_BODY_MODES,
  CURL_HEADER_PRESETS,
  CURL_METHODS,
  CURL_URL_PLACEHOLDER,
  DEFAULT_CURL,
  buildCurl,
  curlNotes,
  type CurlBodyMode,
  type CurlHeader,
  type CurlMethod,
} from "@/lib/curl-builder";

const control =
  "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const mono =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none";
const pillOff =
  "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted";
const pillOn =
  "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => {
        void navigator.clipboard
          .writeText(text)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          })
          .catch(() => setCopied(false));
      }}
      className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg disabled:opacity-40"
    >
      <Copy className="size-3.5" aria-hidden="true" />
      {copied ? "Copied" : label}
    </button>
  );
}

function Toggle({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={on ? pillOn : pillOff}
    >
      {label}
    </button>
  );
}

export function CurlBuilder() {
  const [method, setMethod] = useState<CurlMethod>(DEFAULT_CURL.method);
  const [url, setUrl] = useState(DEFAULT_CURL.url);
  const [headers, setHeaders] = useState<CurlHeader[]>(DEFAULT_CURL.headers);
  const [bodyMode, setBodyMode] = useState<CurlBodyMode>(DEFAULT_CURL.bodyMode);
  const [body, setBody] = useState(DEFAULT_CURL.body);
  const [cookie, setCookie] = useState(DEFAULT_CURL.cookie);
  const [insecure, setInsecure] = useState(DEFAULT_CURL.insecure);
  const [follow, setFollow] = useState(DEFAULT_CURL.follow);
  const [include, setInclude] = useState(DEFAULT_CURL.include);
  const [verbose, setVerbose] = useState(DEFAULT_CURL.verbose);

  const input = {
    method,
    url,
    headers,
    bodyMode,
    body,
    cookie,
    insecure,
    follow,
    include,
    verbose,
  };
  const result = useMemo(
    () =>
      buildCurl({
        method,
        url,
        headers,
        bodyMode,
        body,
        cookie,
        insecure,
        follow,
        include,
        verbose,
      }),
    [method, url, headers, bodyMode, body, cookie, insecure, follow, include, verbose],
  );
  const notes = curlNotes(input);
  const command = "command" in result ? result.command : "";

  function setHeader(index: number, patch: Partial<CurlHeader>) {
    setHeaders((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addHeader(name = "", value = "") {
    setHeaders((prev) => [...prev, { name, value, enabled: true }]);
  }

  function clear() {
    setMethod(DEFAULT_CURL.method);
    setUrl("");
    setHeaders([]);
    setBodyMode(DEFAULT_CURL.bodyMode);
    setBody("");
    setCookie("");
    setInsecure(false);
    setFollow(false);
    setInclude(false);
    setVerbose(false);
  }

  const bodyPlaceholder =
    bodyMode === "json"
      ? '{"user":"<user>","pass":"<password>"}'
      : bodyMode === "form"
        ? "user=<user>&pass=<password>"
        : "raw body text";

  return (
    <article
      id="builder-curl"
      className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">curl / HTTP request</h2>
        <p className="mt-1 text-sm text-muted">
          Pick a method, type the URL, add headers, a cookie, and a body. The curl command updates
          as you type. This page only writes the command.
        </p>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-wide text-muted">METHOD</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="HTTP method">
            {CURL_METHODS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={method === item}
                onClick={() => setMethod(item)}
                className={method === item ? pillOn : pillOff}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <Field label="URL">
          <input
            className={control + " font-mono"}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={CURL_URL_PLACEHOLDER}
            spellCheck={false}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs tracking-wide text-muted">HEADERS</span>
            <button
              type="button"
              onClick={() => addHeader()}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-xs text-muted hover:text-fg"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add header
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {CURL_HEADER_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => addHeader(preset.name, preset.value)}
                className={pillOff + " font-mono text-xs"}
              >
                + {preset.label}
              </button>
            ))}
          </div>
          {headers.length === 0 ? (
            <p className="text-sm text-muted">No headers yet. Add one, or use a preset.</p>
          ) : null}
          {headers.map((row, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="checkbox"
                checked={row.enabled}
                onChange={(e) => setHeader(index, { enabled: e.target.checked })}
                aria-label={"Include header " + (index + 1)}
                className="size-4 accent-[var(--color-primary)]"
              />
              <input
                className={mono + " min-h-11 min-w-32 flex-1"}
                value={row.name}
                onChange={(e) => setHeader(index, { name: e.target.value })}
                placeholder="Header-Name"
                aria-label={"Header " + (index + 1) + " name"}
                spellCheck={false}
              />
              <input
                className={mono + " min-h-11 min-w-40 flex-[2]"}
                value={row.value}
                onChange={(e) => setHeader(index, { value: e.target.value })}
                placeholder="value"
                aria-label={"Header " + (index + 1) + " value"}
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => setHeaders((prev) => prev.filter((_, i) => i !== index))}
                aria-label={"Remove header " + (index + 1)}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-2 text-muted hover:text-fg"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <Field label="COOKIE (-b)">
          <input
            className={control + " font-mono"}
            value={cookie}
            onChange={(e) => setCookie(e.target.value)}
            placeholder="session=<cookie>"
            spellCheck={false}
          />
        </Field>

        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-wide text-muted">BODY</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Body type">
            {CURL_BODY_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={bodyMode === item.id}
                onClick={() => setBodyMode(item.id)}
                className={bodyMode === item.id ? pillOn : pillOff}
              >
                {item.label}
              </button>
            ))}
          </div>
          <textarea
            className={mono + " mt-1 min-h-24"}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={bodyPlaceholder}
            aria-label="Request body"
            spellCheck={false}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-wide text-muted">OPTIONS</span>
          <div className="flex flex-wrap gap-2">
            <Toggle label="-k insecure" on={insecure} onChange={setInsecure} />
            <Toggle label="-L follow redirects" on={follow} onChange={setFollow} />
            <Toggle label="-i response headers" on={include} onChange={setInclude} />
            <Toggle label="-v verbose" on={verbose} onChange={setVerbose} />
            <button type="button" onClick={clear} className={pillOff}>
              Clear
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-muted">COMMAND</p>
          <CopyButton text={command} />
        </div>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
          {command || ("error" in result ? result.error : "")}
        </pre>
        {notes.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm text-muted">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
        <div>
          <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
          <p className="mt-1 text-sm text-fg">
            curl sends one HTTP request and prints the reply. -X sets the method, -H adds a header,
            -b sends a cookie, and --data-raw sends the body exactly as typed. Values are
            single-quoted so spaces, quotes, and shell symbols survive. Untick a header to leave it
            out without deleting it.
          </p>
        </div>
      </div>
    </article>
  );
}
