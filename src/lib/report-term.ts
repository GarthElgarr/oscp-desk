/** Lightweight terminal markup inside a step TEXT block. */

export const TERM_HINT =
  "Wrap commands in `backticks`, or put ``` on the lines above and below a block, to show them in a terminal font.";

export type TermRun = { type: "text"; text: string } | { type: "code"; text: string };

export type TermSegment =
  | { type: "prose"; runs: TermRun[] }
  | { type: "fence"; info: string; text: string };

const FENCE_LINE = /^[ \t]*```([A-Za-z0-9_+-]*)[ \t]*$/;
const FENCE_CLOSE = /^[ \t]*```[ \t]*$/;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function parseInline(line: string): TermRun[] {
  const runs: TermRun[] = [];
  let buf = "";
  let i = 0;
  while (i < line.length) {
    const open = line.indexOf("`", i);
    if (open === -1) {
      buf += line.slice(i);
      break;
    }
    const close = line.indexOf("`", open + 1);
    if (close === -1) {
      buf += line.slice(i);
      break;
    }
    const inner = line.slice(open + 1, close);
    if (!inner) {
      buf += line.slice(i, close + 1);
      i = close + 1;
      continue;
    }
    buf += line.slice(i, open);
    if (buf) {
      runs.push({ type: "text", text: buf });
      buf = "";
    }
    runs.push({ type: "code", text: inner });
    i = close + 1;
  }
  if (buf) runs.push({ type: "text", text: buf });
  return runs;
}

/** Paired inline backticks and closed ``` fences. Unpaired marks stay as text. */
export function parseTermText(source: string): TermSegment[] {
  const lines = source.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  const segments: TermSegment[] = [];
  const prose: TermRun[] = [];
  let i = 0;

  function addText(text: string) {
    if (!text) return;
    const last = prose[prose.length - 1];
    if (last && last.type === "text") last.text += text;
    else prose.push({ type: "text", text });
  }

  function dropBoundaryNewline() {
    const last = prose[prose.length - 1];
    if (!last || last.type !== "text" || !last.text.endsWith("\n")) return;
    last.text = last.text.slice(0, -1);
    if (!last.text) prose.pop();
  }

  function flushProse() {
    const runs = prose.splice(0, prose.length).filter((run) => run.text.length > 0);
    if (runs.length) segments.push({ type: "prose", runs });
  }

  function addLine(line: string) {
    for (const run of parseInline(line)) {
      if (run.type === "text") addText(run.text);
      else prose.push(run);
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    const open = FENCE_LINE.exec(line);
    if (open) {
      let closer = -1;
      for (let j = i + 1; j < lines.length; j += 1) {
        if (FENCE_CLOSE.test(lines[j])) {
          closer = j;
          break;
        }
      }
      if (closer !== -1) {
        dropBoundaryNewline();
        flushProse();
        segments.push({
          type: "fence",
          info: open[1] ?? "",
          text: lines.slice(i + 1, closer).join("\n"),
        });
        i = closer + 1;
        continue;
      }
    }
    addLine(line);
    if (i < lines.length - 1) addText("\n");
    i += 1;
  }
  flushProse();
  return segments;
}

export function termHasMarkup(source: string): boolean {
  return parseTermText(source).some(
    (segment) => segment.type === "fence" || segment.runs.some((run) => run.type === "code"),
  );
}

export function termTextHtml(source: string): string {
  return parseTermText(source)
    .map((segment) => {
      if (segment.type === "fence") {
        const label = segment.info
          ? `<span class="term-label">${escapeHtml(segment.info)}</span>`
          : "";
        return `<pre class="term">${label}<code>${escapeHtml(segment.text)}</code></pre>`;
      }
      const inner = segment.runs
        .map((run) =>
          run.type === "code"
            ? `<code class="inline-code">${escapeHtml(run.text)}</code>`
            : escapeHtml(run.text),
        )
        .join("");
      return inner ? `<div class="prose">${inner}</div>` : "";
    })
    .filter(Boolean)
    .join("\n");
}

function clampIndex(text: string, index: number): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index > text.length) return text.length;
  return Math.trunc(index);
}

/** Wrap the textarea selection: inline backticks, or a ``` fence for a line or a block. */
export function wrapTermSelection(
  text: string,
  start: number,
  end: number,
): { text: string; start: number; end: number } {
  const from = clampIndex(text, Math.min(start, end));
  const to = clampIndex(text, Math.max(start, end));
  if (from === to) {
    const lineStart = text.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
    const breakAt = text.indexOf("\n", from);
    const lineEnd = breakAt === -1 ? text.length : breakAt;
    const line = text.slice(lineStart, lineEnd);
    const next = `${text.slice(0, lineStart)}\`\`\`\n${line}\n\`\`\`${text.slice(lineEnd)}`;
    const inner = lineStart + 4;
    return { text: next, start: inner, end: inner + line.length };
  }
  const selected = text.slice(from, to);
  if (!/[\r\n]/.test(selected)) {
    const next = `${text.slice(0, from)}\`${selected}\`${text.slice(to)}`;
    return { text: next, start: from + 1, end: from + 1 + selected.length };
  }
  const before = text.slice(0, from);
  const after = text.slice(to);
  const lead = before.length === 0 || before.endsWith("\n") ? "" : "\n";
  const body = selected.replaceAll("\r\n", "\n").replace(/\n$/, "");
  const follow = after.length === 0 || after.startsWith("\n") ? "" : "\n";
  const fenced = `${lead}\`\`\`\n${body}\n\`\`\`${follow}`;
  const next = before + fenced + after;
  const inner = before.length + lead.length + 4;
  return { text: next, start: inner, end: inner + body.length };
}
