import { useMemo, useState } from "react";
import { ArrowLeftRight, Copy } from "lucide-react";
import { runCodec, type CodecDirection, type CodecKind } from "@/lib/codec-scratch";

const area =
  "min-h-40 w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none";
const pillOff =
  "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted";
const pillOn =
  "inline-flex min-h-11 shrink-0 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg";

function CopyButton({ text }: { text: string }) {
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
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

const KINDS: { id: CodecKind; label: string }[] = [
  { id: "base64", label: "base64" },
  { id: "base64url", label: "base64url" },
  { id: "url", label: "URL" },
];

export function CodecBuilder() {
  const [input, setInput] = useState("");
  const [kind, setKind] = useState<CodecKind>("base64");
  const [direction, setDirection] = useState<CodecDirection>("encode");
  const result = useMemo(() => runCodec(kind, direction, input), [kind, direction, input]);
  const output = input ? (result.ok ? result.text : "") : "";
  const error = input && !result.ok ? result.error : "";

  function swap() {
    if (!output) return;
    setInput(output);
    setDirection((prev) => (prev === "encode" ? "decode" : "encode"));
  }

  return (
    <article
      id="builder-codec"
      className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">base64 / URL scratchpad</h2>
        <p className="mt-1 text-sm text-muted">
          Type or paste on the left, pick base64, base64url, or URL, and encode or decode. The
          result appears on the right. Everything stays in this page.
        </p>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="flex flex-wrap gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Encoding">
            {KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={kind === item.id}
                onClick={() => setKind(item.id)}
                className={kind === item.id ? pillOn : pillOff}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Direction">
            {(["encode", "decode"] as CodecDirection[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={direction === item}
                onClick={() => setDirection(item)}
                className={direction === item ? pillOn : pillOff}
              >
                {item === "encode" ? "Encode" : "Decode"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={swap}
            disabled={!output}
            className={pillOff + " gap-1 disabled:opacity-40"}
          >
            <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            Swap
          </button>
          <button type="button" onClick={() => setInput("")} className={pillOff}>
            Clear
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="font-mono text-xs tracking-wide text-muted">INPUT</span>
            <textarea
              className={area}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={direction === "encode" ? "text to encode" : "encoded text to decode"}
              spellCheck={false}
            />
          </label>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs tracking-wide text-muted">OUTPUT</span>
              <CopyButton text={output} />
            </div>
            <pre className="min-h-40 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
              {output || error || "The result shows here."}
            </pre>
          </div>
        </div>
        <div>
          <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
          <p className="mt-1 text-sm text-fg">
            base64 turns bytes into letters, digits, + and /, with = padding. base64url swaps + and
            / for - and _ and drops the padding, which is what JWTs use. URL encoding turns reserved
            characters into %XX. Text is handled as UTF-8. Swap moves the output back to the input
            and flips encode and decode, so you can check a round trip.
          </p>
        </div>
      </div>
    </article>
  );
}
