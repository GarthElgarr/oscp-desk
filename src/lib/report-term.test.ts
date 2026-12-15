import assert from "node:assert/strict";
import test from "node:test";
import {
  parseTermText,
  termHasMarkup,
  termTextHtml,
  wrapTermSelection,
} from "./report-term.ts";

const command =
  "oscp\\<user>@<host> C:\\Users\\<user>> .\\GodPotato-NET4.exe -cmd \"net user '<user>' <pass> /add\"";

test("inline backticks, fences, unpaired marks, and the info string", () => {
  const parsed = parseTermText(
    [
      "Ran `whoami` then `id` as <user>.",
      "```powershell",
      `  ${command}`,
      "",
      "id",
      "```",
      "A stray ` stays.",
      "```bash",
      "this fence never closes",
    ].join("\n"),
  );
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0]?.type, "prose");
  if (parsed[0]?.type !== "prose") return;
  assert.deepEqual(
    parsed[0].runs.filter((run) => run.type === "code").map((run) => run.text),
    ["whoami", "id"],
  );
  assert.equal(parsed[1]?.type, "fence");
  if (parsed[1]?.type !== "fence") return;
  assert.equal(parsed[1].info, "powershell");
  assert.equal(parsed[1].text, `  ${command}\n\nid`);
  assert.equal(parsed[2]?.type, "prose");
  if (parsed[2]?.type !== "prose") return;
  assert.equal(
    parsed[2].runs.some((run) => run.type === "code"),
    false,
  );
  assert.match(parsed[2].runs.map((run) => run.text).join(""), /A stray ` stays\.\n```bash\nthis fence never closes/);
  const tail = parseTermText("use `whoami` then a ` tick");
  assert.equal(tail[0]?.type, "prose");
  if (tail[0]?.type === "prose") {
    assert.deepEqual(
      tail[0].runs.map((run) => run.text),
      ["use ", "whoami", " then a ` tick"],
    );
  }
  assert.equal(termHasMarkup("no marks here"), false);
  assert.equal(termHasMarkup("one ` tick"), false);
  assert.equal(termHasMarkup("`` empty"), false);
  assert.equal(termHasMarkup("`whoami`"), true);
});

test("terminal html escapes user text and keeps the terminal class names", () => {
  const html = termTextHtml(
    [
      "Ran `net user '<user>' <pass> /add & <script>alert(1)</script>`.",
      "```bash",
      command,
      "```",
    ].join("\n"),
  );
  assert.match(html, /<code class="inline-code">net user '&lt;user&gt;' &lt;pass&gt; \/add &amp; &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/code>/);
  assert.match(html, /<pre class="term"><span class="term-label">bash<\/span><code>/);
  assert.match(html, /GodPotato-NET4\.exe/);
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("<user>"), false);
  assert.match(html, /&lt;user&gt;/);
  const plain = termTextHtml("hello <user>\nline");
  assert.equal(plain, "<div class=\"prose\">hello &lt;user&gt;\nline</div>");
  assert.equal(plain.includes("inline-code"), false);
  assert.equal(plain.includes("pre class"), false);
});

test("the terminal button wraps a line, a selection, or a block", () => {
  const line = wrapTermSelection("whoami <user>", 3, 3);
  assert.equal(line.text, "```\nwhoami <user>\n```");
  assert.equal(line.text.slice(line.start, line.end), "whoami <user>");
  const inline = wrapTermSelection("ran whoami now", 4, 10);
  assert.equal(inline.text, "ran `whoami` now");
  assert.equal(inline.text.slice(inline.start, inline.end), "whoami");
  const block = wrapTermSelection("keep\nwhoami\nid", 5, 14);
  assert.equal(block.text, "keep\n```\nwhoami\nid\n```");
  assert.equal(block.text.slice(block.start, block.end), "whoami\nid");
});
