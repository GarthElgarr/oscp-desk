import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_DORKS,
  applyDorkPreset,
  assembleDorkQuery,
  cleanFiletype,
  cleanSite,
  googleSearchUrl,
} from "./google-dorks.ts";

test("site, operators, and a quoted phrase assemble into one query", () => {
  const query = assembleDorkQuery({
    ...EMPTY_DORKS,
    site: "https://example.com/login",
    keywords: "internal use only",
    exactPhrase: true,
    filetype: ".PDF",
    inurl: "admin",
    intitle: "index of",
    intext: "password",
  });
  assert.equal(
    query,
    'site:example.com "internal use only" filetype:pdf inurl:admin intitle:"index of" intext:password',
  );
});

test("keywords stay unquoted unless the exact phrase toggle is on", () => {
  assert.equal(assembleDorkQuery({ ...EMPTY_DORKS, keywords: "backup sql" }), "backup sql");
  assert.equal(assembleDorkQuery({ ...EMPTY_DORKS, keywords: "backup sql", exactPhrase: true }), '"backup sql"');
});

test("exclusions gain a leading dash and -www is not repeated", () => {
  const query = assembleDorkQuery({
    ...EMPTY_DORKS,
    site: "example.com",
    excludeWww: true,
    exclusions: "www staging -dev site:cdn.example.com",
  });
  assert.equal(query, "site:example.com -www -staging -dev -site:cdn.example.com");
});

test("filetype pills and custom lists collapse to unique extensions", () => {
  assert.equal(cleanFiletype("pdf"), "pdf");
  assert.equal(cleanFiletype(".XLS, xlsx | pdf"), "xls|xlsx|pdf");
  assert.equal(cleanFiletype("pdf pdf"), "pdf");
  assert.equal(cleanSite("WWW.Example.COM"), "www.example.com");
  assert.equal(cleanSite("not a domain"), "");
});

test("each preset keeps the site and fills only its own fields", () => {
  const start = { ...EMPTY_DORKS, site: "example.com", keywords: "old", filetype: "txt" };
  assert.equal(assembleDorkQuery(applyDorkPreset(start, "subdomains")), "site:example.com -www");
  assert.equal(assembleDorkQuery(applyDorkPreset(start, "listings")), 'site:example.com intitle:"index of"');
  assert.equal(
    assembleDorkQuery(applyDorkPreset(start, "documents")),
    "site:example.com filetype:pdf|doc|docx|xls|xlsx",
  );
  assert.equal(assembleDorkQuery(applyDorkPreset(start, "login")), "site:example.com inurl:login intitle:login");
  assert.equal(assembleDorkQuery(applyDorkPreset(start, "config")), "site:example.com filetype:conf|bak|log|env");
  assert.equal(
    assembleDorkQuery(applyDorkPreset(start, "errors")),
    'site:example.com intitle:error intext:"stack trace"',
  );
});

test("an empty builder produces no query, and a filled query encodes for Google", () => {
  assert.equal(assembleDorkQuery(EMPTY_DORKS), "");
  assert.equal(
    googleSearchUrl('site:example.com intitle:"index of"'),
    "https://www.google.com/search?q=site%3Aexample.com%20intitle%3A%22index%20of%22",
  );
});
