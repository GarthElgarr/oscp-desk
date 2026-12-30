import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { BRAND_NAME, KERBEROS_SECURITY_URL, brandLinkHtml, brandLinkMarkdown } from "./brand.ts";
import { serveFileRequest } from "./file-host.server.ts";
import { reportHtml } from "./report-html.ts";
import { reportMarkdown } from "./report-md.ts";
import { buildReportPdf } from "./report-pdf.ts";
import { blankReport } from "./report-model.ts";

const HTML_LINK = '<a class="brand-link" href="https://kerberossecurity.co.uk" target="_blank" rel="noopener noreferrer">';

function count(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

test("the brand link points at the Kerberos Security website", () => {
  assert.equal(KERBEROS_SECURITY_URL, "https://kerberossecurity.co.uk");
  assert.equal(BRAND_NAME, "Kerberos Security");
  assert.equal(brandLinkHtml(), `${HTML_LINK}Kerberos Security</a>`);
  assert.equal(brandLinkHtml("KERBEROS SECURITY"), `${HTML_LINK}KERBEROS SECURITY</a>`);
  assert.equal(brandLinkMarkdown(), "[Kerberos Security](https://kerberossecurity.co.uk)");
});

test("the desk header links the Kerberos Security brand", () => {
  const home = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(home, /<h1[^>]*><BrandLink \/> Desk<\/h1>/);
  const link = readFileSync(new URL("../components/brand-link.tsx", import.meta.url), "utf8");
  assert.match(link, /href=\{KERBEROS_SECURITY_URL\}/);
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel="noopener noreferrer"/);
  assert.match(link, /text-inherit/);
  assert.doesNotMatch(link, /innerHTML/);
});

test("the file transfer page links all three Kerberos Security marks", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "oscp-brand-host-"));
  const configDir = await mkdtemp(path.join(tmpdir(), "oscp-brand-config-"));
  const previousUploads = process.env.OSCP_UPLOADS;
  const previousConfig = process.env.OSCP_FILE_HOST_CONFIG;
  process.env.OSCP_UPLOADS = dir;
  process.env.OSCP_FILE_HOST_CONFIG = path.join(configDir, "config.json");
  try {
    for (const remoteAddress of ["127.0.0.1", "192.0.2.20"]) {
      const page = await serveFileRequest({ method: "GET", url: "/", remoteAddress, userAgent: "curl/8.0" });
      const body = String(page.body);
      assert.equal(page.status, 200);
      assert.equal(count(body, `${HTML_LINK}Kerberos Security</a>`), 3);
      assert.match(body, new RegExp(`<p class="kicker">${HTML_LINK}Kerberos Security</a></p>`));
      assert.match(body, new RegExp(`<p class="stamp">${HTML_LINK}Kerberos Security</a></p>`));
      assert.match(body, new RegExp(`<footer><span>${HTML_LINK}Kerberos Security</a></span>`));
      assert.match(body, /a\.brand-link, a\.brand-link:visited \{ color: inherit;/);
      assert.equal(count(body, "Kerberos Security"), 3);
    }
  } finally {
    if (previousUploads === undefined) delete process.env.OSCP_UPLOADS;
    else process.env.OSCP_UPLOADS = previousUploads;
    if (previousConfig === undefined) delete process.env.OSCP_FILE_HOST_CONFIG;
    else process.env.OSCP_FILE_HOST_CONFIG = previousConfig;
    await rm(dir, { recursive: true, force: true });
    await rm(configDir, { recursive: true, force: true });
  }
});

test("the HTML report links the letterhead, cover and footer brand marks", () => {
  const report = blankReport();
  const html = reportHtml(report, new Map());
  assert.equal(count(html, `${HTML_LINK}Kerberos Security</a>`), 3);
  assert.ok(html.includes(`<p class="kicker">${HTML_LINK}KERBEROS SECURITY</a></p>`));
  assert.ok(html.includes(`<span>${HTML_LINK}Kerberos Security</a> &middot; confidential</span>`));
  assert.match(html, /<title>Kerberos Security /);
  assert.doesNotMatch(html, /<title>[^<]*<a /);
  assert.match(html, /a\.brand-link, a\.brand-link:visited \{ color: inherit;/);

  report.logoId = "logo-1";
  const logo = `data:image/jpeg;base64,${"A".repeat(24)}`;
  const withLogo = reportHtml(report, new Map([["logo-1", { dataUrl: logo, w: 80, h: 40 }]]));
  assert.match(withLogo, /class="lockup/);
  assert.equal(count(withLogo, `${HTML_LINK}Kerberos Security</a>`), 3);
});

test("the Markdown report links the Kerberos Security brand", () => {
  const md = reportMarkdown(blankReport());
  assert.ok(md.includes("[Kerberos Security](https://kerberossecurity.co.uk) \u00b7 confidential"));
  assert.ok(md.includes("Prepared by [Kerberos Security](https://kerberossecurity.co.uk)."));
  assert.equal(md.includes("<a "), false);
});

test("the PDF report links the header, footer and cover brand marks", () => {
  const pdf = Buffer.from(buildReportPdf(blankReport(), new Map())).toString("latin1");
  const links = pdf.match(/\/URI \(https:\/\/kerberossecurity\.co\.uk\)/g) ?? [];
  assert.ok(links.length >= 3, `expected brand links, found ${links.length}`);
});
