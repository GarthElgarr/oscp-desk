import assert from "node:assert/strict";
import test from "node:test";
import { buildReportPdf } from "./report-pdf.ts";
import { reportHtml } from "./report-html.ts";
import { reportMarkdown } from "./report-md.ts";
import { blankReport } from "./report-model.ts";

const command =
  "oscp\\<user>@<host> C:\\Users\\<user>> .\\GodPotato-NET4.exe -cmd \"net user '<user>' <pass> /add\"";

function markedReport() {
  const report = blankReport();
  report.intro = "Intro keeps `ticks` and <user> as text.";
  const host = report.hosts[0];
  host.hostname = "<host>";
  host.ip = "<ip>";
  host.enumerationSteps = [
    {
      id: "s1",
      text: "",
      shots: [],
      blocks: [
        {
          id: "t",
          kind: "text",
          text: [
            "Ran `whoami` as <user> on <ip>.",
            "```powershell",
            command,
            "```",
            "A stray ` stays, and <script>alert(1)</script> is text.",
          ].join("\n"),
        },
        { id: "plain", kind: "text", text: "STEP-PLAIN-TEXT" },
        { id: "long", kind: "text", text: "```\n" + "A".repeat(180) + "\n```" },
        {
          id: "many",
          kind: "text",
          text: "```bash\n" + Array.from({ length: 70 }, () => "whoami <user>").join("\n") + "\n```",
        },
        { id: "c", kind: "code", label: "exploit", language: "bash", code: "echo `whoami`" },
      ],
    },
  ];
  return report;
}

test("step text terminal markup renders in html, pdf, and markdown", () => {
  const report = markedReport();
  const html = reportHtml(report, new Map());
  assert.match(html, /<div class="prose">Intro keeps `ticks` and &lt;user&gt; as text\.<\/div>/);
  assert.match(html, /<div class="prose">STEP-PLAIN-TEXT<\/div>/);
  assert.match(html, /<code class="inline-code">whoami<\/code>/);
  assert.match(html, /<pre class="term"><span class="term-label">powershell<\/span><code>/);
  assert.match(html, /<pre class="term"><code>A{180}<\/code><\/pre>/);
  assert.match(html, /<pre class="term"><span class="term-label">bash<\/span><code>/);
  assert.match(html, /code\.inline-code \{[^}]*overflow-wrap: anywhere/);
  assert.match(html, /pre\.term \{[^}]*overflow-wrap: anywhere/);
  assert.match(html, /GodPotato-NET4\.exe/);
  assert.match(html, /&lt;user&gt;/);
  assert.match(html, /A stray ` stays/);
  assert.match(html, /&lt;script&gt;/);
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("<user>"), false);
  const codeAt = html.indexOf('class="codeblock"');
  const codeHtml = html.slice(codeAt, html.indexOf("</div>", codeAt));
  assert.equal(codeHtml.includes("inline-code"), false);
  assert.match(codeHtml, /echo `whoami`/);

  const md = reportMarkdown(report);
  assert.match(md, /Ran `whoami` as <user> on <ip>\./);
  assert.match(md, /```powershell\n/);
  assert.match(md, new RegExp(command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(md, /```bash/);
  assert.equal(md.includes("<code"), false);
  assert.equal(md.includes("class=\"inline-code\""), false);

  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  const whoamiAt = pdf.indexOf("whoami");
  assert.ok(whoamiAt > 0);
  assert.match(pdf.slice(Math.max(0, whoamiAt - 180), whoamiAt), /\/F3 9 Tf/);
  assert.match(pdf, /powershell/);
  assert.match(pdf, /GodPotato-NET4\.exe/);
  assert.match(pdf, /\/F4 8 Tf/);
  assert.match(pdf, /Courier-Bold/);
  assert.match(pdf, /<user>/);
  assert.equal(pdf.includes("A".repeat(180)), false);
  assert.ok(pdf.includes("A".repeat(40)));
  const pages = pdf.match(/\/Type \/Page /g) ?? [];
  const blankPages =
    Buffer.from(buildReportPdf(blankReport(), new Map()))
      .toString("latin1")
      .match(/\/Type \/Page /g) ?? [];
  assert.ok(pages.length > blankPages.length);

  const inlineOnly = blankReport();
  inlineOnly.hosts[0].enumerationSteps = [
    { id: "s", text: "Ran `id` as <user>.", shots: [] },
  ];
  const inlinePdf = Buffer.from(buildReportPdf(inlineOnly, new Map())).toString("latin1");
  assert.match(inlinePdf, /\(id\)/);
  assert.equal(inlinePdf.includes("Courier-Bold"), false);
  const inlineHtml = reportHtml(inlineOnly, new Map());
  assert.match(inlineHtml, /<code class="inline-code">id<\/code>/);
});

test("a step without backticks still renders as one prose block", () => {
  const report = blankReport();
  report.hosts[0].enumerationSteps = [{ id: "s", text: "STEP-PLAIN-TEXT", shots: [] }];
  const html = reportHtml(report, new Map());
  assert.match(html, /<div class="prose">STEP-PLAIN-TEXT<\/div>/);
  assert.equal(html.includes('class="inline-code"'), false);
  assert.equal(html.includes('class="term"'), false);
  const pdf = Buffer.from(buildReportPdf(report, new Map())).toString("latin1");
  assert.match(pdf, /STEP-PLAIN-TEXT/);
  assert.equal(pdf.includes("Courier-Bold"), false);
});
