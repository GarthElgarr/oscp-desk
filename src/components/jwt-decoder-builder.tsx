import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { inspectJwt, jwtTimeLabel } from "@/lib/jwt-inspect";

const area =
  "min-h-28 w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none";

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

export function JwtDecoderBuilder() {
  const [text, setText] = useState("");
  const result = useMemo(() => inspectJwt(text), [text]);

  return (
    <article
      id="builder-jwt"
      className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">JWT decoder</h2>
        <p className="mt-1 text-sm text-muted">
          Paste a JWT, or a Bearer line. The header and payload are base64url-decoded in this page
          and pretty-printed. The signature is not checked, and nothing is sent anywhere.
        </p>
      </div>
      <div className="px-4 py-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">TOKEN</span>
          <textarea
            className={area}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="eyJhbGciOi...<header>.eyJzdWIiOi...<payload>.<signature>"
            spellCheck={false}
          />
        </label>
      </div>
      {text.trim() ? (
        <div className="flex flex-col gap-3 px-4 pb-4">
          {!result.ok ? (
            <p className="rounded-lg bg-bg p-3 text-sm text-dead">{result.error}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-bg px-3 py-3">
                  <p className="font-mono text-xs tracking-wide text-muted">ALG</p>
                  <p className="mt-1 font-mono text-sm text-fg">{result.alg || "(none)"}</p>
                </div>
                <div className="rounded-lg bg-bg px-3 py-3">
                  <p className="font-mono text-xs tracking-wide text-muted">TYP</p>
                  <p className="mt-1 font-mono text-sm text-fg">{result.typ || "(none)"}</p>
                </div>
                <div className="rounded-lg bg-bg px-3 py-3">
                  <p className="font-mono text-xs tracking-wide text-muted">TIME STATUS</p>
                  <p
                    className={
                      "mt-1 text-sm font-semibold " +
                      (result.status === "expired" || result.status === "not-yet-valid"
                        ? "text-dead"
                        : "text-alive")
                    }
                  >
                    {result.status === "expired"
                      ? "Expired"
                      : result.status === "not-yet-valid"
                        ? "Not yet valid"
                        : result.status === "valid"
                          ? "Valid window"
                          : "No time claims"}
                  </p>
                  <p className="mt-1 text-xs text-muted">{result.statusNote}</p>
                </div>
              </div>
              {result.warnings.length > 0 ? (
                <ul className="flex flex-col gap-1 text-sm text-dead">
                  {result.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
              {result.times.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {result.times.map((item) => (
                    <div key={item.name} className="rounded-lg bg-bg px-3 py-3">
                      <p className="font-mono text-xs text-primary">
                        {jwtTimeLabel(item.name)} <span className="text-fg">{item.seconds}</span>
                      </p>
                      <p className="mt-1 font-mono text-xs text-fg">{item.iso} (UTC)</p>
                      <p className="font-mono text-xs text-muted">{item.local} (your clock)</p>
                      <p className="mt-1 text-sm text-muted">{item.note}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs tracking-wide text-muted">DECODED JSON</p>
                <CopyButton text={result.copyText} label="Copy JSON" />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-1 font-mono text-xs tracking-wide text-muted">HEADER</p>
                  <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
                    {result.header}
                  </pre>
                </div>
                <div>
                  <p className="mb-1 font-mono text-xs tracking-wide text-muted">PAYLOAD</p>
                  <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
                    {result.payload}
                  </pre>
                </div>
              </div>
              <p className="font-mono text-xs text-muted">
                Signature: {result.signatureLength} characters. Not verified.
              </p>
            </>
          )}
          <div>
            <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
            <p className="mt-1 text-sm text-fg">
              A JWT is three base64url parts joined by dots. The first two are plain JSON, so anyone
              holding the token can read them. Reading them does not prove the token is genuine:
              only the server checking the signature does that. exp, iat, and nbf are Unix seconds,
              shown here as dates.
            </p>
          </div>
        </div>
      ) : null}
    </article>
  );
}
