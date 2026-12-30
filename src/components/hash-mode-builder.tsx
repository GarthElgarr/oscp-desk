import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { HASH_FILE, WORDLIST_FILE, identifyHash } from "@/lib/hash-mode-picker";

const area =
  "min-h-24 w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none";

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

const CONFIDENCE: Record<string, string> = {
  high: "border-primary text-primary",
  medium: "border-border text-fg",
  low: "border-border text-muted",
};

export function HashModeBuilder() {
  const [text, setText] = useState("");
  const result = useMemo(() => identifyHash(text), [text]);

  return (
    <article
      id="builder-hashmode"
      className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">Hash identifier + mode picker</h2>
        <p className="mt-1 text-sm text-muted">
          Paste one hash. It guesses the likely type from the length, character set, and prefix, and
          shows the hashcat -m mode and john --format for each guess, with an example command.
        </p>
      </div>
      <div className="px-4 py-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-xs tracking-wide text-muted">HASH</span>
          <textarea
            className={area}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="5f4dcc3b5aa765d61d8327deb882cf99"
            spellCheck={false}
          />
        </label>
      </div>
      {result.input ? (
        <div className="flex flex-col gap-3 px-4 pb-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-bg px-3 py-3">
              <p className="font-mono text-xs tracking-wide text-muted">LENGTH</p>
              <p className="mt-1 font-mono text-sm text-fg">{result.length} characters</p>
            </div>
            <div className="rounded-lg bg-bg px-3 py-3">
              <p className="font-mono text-xs tracking-wide text-muted">CHARACTER SET</p>
              <p className="mt-1 font-mono text-sm text-fg">{result.charset}</p>
            </div>
          </div>
          {result.guesses.map((item, index) => (
            <div
              key={item.name + index}
              className="rounded-lg border border-border bg-bg px-3 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{item.name}</p>
                <span
                  className={
                    "rounded-lg border px-2 py-0.5 font-mono text-xs " + CONFIDENCE[item.confidence]
                  }
                >
                  {item.confidence}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{item.note}</p>
              <div className="mt-2 flex flex-col gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs tracking-wide text-muted">
                      {item.hashcatMode ? "hashcat -m " + item.hashcatMode : "hashcat: no mode"}
                    </p>
                    <CopyButton text={item.hashcatCommand} />
                  </div>
                  <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-2 font-mono text-xs text-fg">
                    {item.hashcatCommand || "No hashcat mode for this type."}
                  </pre>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs tracking-wide text-muted">
                      {item.johnFormat ? "john --format=" + item.johnFormat : "john: no format"}
                    </p>
                    <CopyButton text={item.johnCommand} />
                  </div>
                  <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-2 font-mono text-xs text-fg">
                    {item.johnCommand || "No John format for this type."}
                  </pre>
                </div>
              </div>
            </div>
          ))}
          <p className="text-sm text-muted">{result.note}</p>
          <div>
            <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
            <p className="mt-1 text-sm text-fg">
              Many hashes share a length: 32 hex can be MD5, NTLM, or MD4, so each likely type is
              listed. The example lines assume the hash is saved in {HASH_FILE} and the wordlist is{" "}
              {WORDLIST_FILE}. Prefixes such as $2y$, $6$, or $krb5tgs$ identify a type exactly.
            </p>
          </div>
        </div>
      ) : null}
    </article>
  );
}
