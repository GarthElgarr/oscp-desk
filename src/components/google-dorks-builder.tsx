import { useMemo, useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import {
  DORK_FILETYPES,
  DORK_PRESETS,
  EMPTY_DORKS,
  applyDorkPreset,
  assembleDorkQuery,
  googleSearchUrl,
  type DorkFields,
  type DorkPresetId,
} from "@/lib/google-dorks";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";
const pillOff = "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted";
const pillOn = "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

export function GoogleDorksBuilder() {
  const [fields, setFields] = useState<DorkFields>(EMPTY_DORKS);
  const [copied, setCopied] = useState(false);
  const query = useMemo(() => assembleDorkQuery(fields), [fields]);
  const searchUrl = query ? googleSearchUrl(query) : "";

  function patch(next: Partial<DorkFields>) {
    setFields((prev) => ({ ...prev, ...next }));
  }

  function pickFiletype(ext: string) {
    setFields((prev) => ({ ...prev, filetype: prev.filetype === ext ? "" : ext }));
  }

  function applyPreset(id: DorkPresetId) {
    setFields((prev) => applyDorkPreset(prev, id));
  }

  async function copy() {
    if (!query) return;
    try {
      await navigator.clipboard.writeText(query);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  const filetypeOn = fields.filetype.trim().toLowerCase();

  return (
    <article id="builder-dorks" className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">Google Dorks</h2>
        <p className="mt-1 text-sm text-muted">
          One Google query from the operators you fill. site: keeps the search on that domain. A preset fills the other fields and leaves the domain as it is. Copy the query, or open it in Google.
        </p>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-wide text-muted">PRESETS</span>
          <div className="flex flex-wrap gap-2">
            {DORK_PRESETS.map((preset) => (
              <button key={preset.id} type="button" onClick={() => applyPreset(preset.id)} className={pillOff}>
                {preset.label}
              </button>
            ))}
            <button type="button" onClick={() => setFields(EMPTY_DORKS)} className={pillOff}>
              Clear
            </button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SITE">
            <input
              className={control}
              value={fields.site}
              onChange={(event) => patch({ site: event.target.value })}
              placeholder="example.com"
              spellCheck={false}
            />
          </Field>
          <Field label="KEYWORDS">
            <input
              className={control}
              value={fields.keywords}
              onChange={(event) => patch({ keywords: event.target.value })}
              placeholder="optional words"
              spellCheck={false}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={fields.exactPhrase}
              onChange={(event) => patch({ exactPhrase: event.target.checked })}
            />
            Quote the keywords as one exact phrase
          </label>
          <Field label="INURL">
            <input
              className={control}
              value={fields.inurl}
              onChange={(event) => patch({ inurl: event.target.value })}
              placeholder="login"
              spellCheck={false}
            />
          </Field>
          <Field label="INTITLE">
            <input
              className={control}
              value={fields.intitle}
              onChange={(event) => patch({ intitle: event.target.value })}
              placeholder="index of"
              spellCheck={false}
            />
          </Field>
          <Field label="INTEXT">
            <input
              className={control}
              value={fields.intext}
              onChange={(event) => patch({ intext: event.target.value })}
              placeholder="stack trace"
              spellCheck={false}
            />
          </Field>
          <Field label="FILETYPE">
            <input
              className={control}
              value={fields.filetype}
              onChange={(event) => patch({ filetype: event.target.value })}
              placeholder="pdf or pdf|docx"
              spellCheck={false}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-wide text-muted">FILETYPE</span>
          <div className="flex flex-wrap gap-2">
            {DORK_FILETYPES.map((ext) => (
              <button
                key={ext}
                type="button"
                aria-pressed={filetypeOn === ext}
                onClick={() => pickFiletype(ext)}
                className={filetypeOn === ext ? pillOn : pillOff}
              >
                {ext}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={fields.excludeWww}
              onChange={(event) => patch({ excludeWww: event.target.checked })}
            />
            Exclude www (-www)
          </label>
          <Field label="EXCLUSIONS">
            <input
              className={control}
              value={fields.exclusions}
              onChange={(event) => patch({ exclusions: event.target.value })}
              placeholder="staging shop"
              spellCheck={false}
            />
          </Field>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-muted">QUERY</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copy()}
              disabled={!query}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-xs text-muted disabled:opacity-40"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? "Copied" : "Copy"}
            </button>
            {query ? (
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-xs text-fg"
              >
                Open in Google
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs text-muted opacity-40">
                Open in Google
              </span>
            )}
          </div>
        </div>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
          {query || "Fill a field to build the query."}
        </pre>
        <div>
          <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-fg">
            Google already indexed pages on that domain. site: limits the result to the host you typed. filetype:, inurl:, intitle:, and intext: narrow it to a file, a path, a title, or words on the page. A leading dash drops that word. This page only writes the query. It does not search for you until you open it.
          </p>
          <p className="mt-2 text-sm text-muted">
            Use a domain you are allowed to look at. A hit is a public page Google already stored, not a login and not a file you have downloaded.
          </p>
        </div>
      </div>
    </article>
  );
}
