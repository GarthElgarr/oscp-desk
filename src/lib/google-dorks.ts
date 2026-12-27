export const DORK_FILETYPES = [
  "pdf",
  "xls",
  "xlsx",
  "doc",
  "docx",
  "xml",
  "json",
  "txt",
  "log",
  "conf",
  "bak",
  "sql",
  "env",
] as const;

export type DorkFiletype = (typeof DORK_FILETYPES)[number];

export type DorkFields = {
  site: string;
  keywords: string;
  exactPhrase: boolean;
  filetype: string;
  inurl: string;
  intitle: string;
  intext: string;
  excludeWww: boolean;
  exclusions: string;
};

export const EMPTY_DORKS: DorkFields = {
  site: "",
  keywords: "",
  exactPhrase: false,
  filetype: "",
  inurl: "",
  intitle: "",
  intext: "",
  excludeWww: false,
  exclusions: "",
};

export const DORK_PRESETS = [
  { id: "subdomains", label: "Subdomains" },
  { id: "listings", label: "Directory listings" },
  { id: "documents", label: "Exposed documents" },
  { id: "login", label: "Login & admin pages" },
  { id: "config", label: "Config & backup files" },
  { id: "errors", label: "Error pages" },
] as const;

export type DorkPresetId = (typeof DORK_PRESETS)[number]["id"];

const MAX_FIELD = 200;

function clip(value: string): string {
  return value.replace(/[\r\n\0]/g, " ").trim().slice(0, MAX_FIELD);
}

function stripQuotes(value: string): string {
  const text = clip(value);
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1).trim();
  return text.replace(/"/g, "");
}

export function cleanSite(value: string): string {
  let site = clip(value).toLowerCase();
  site = site.replace(/^https?:\/\//, "");
  site = site.replace(/\/.*$/, "");
  site = site.replace(/:\d+$/, "");
  if (!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(site)) return "";
  if (site.includes("..") || site.startsWith(".") || site.endsWith(".")) return "";
  return site;
}

export function cleanFiletype(value: string): string {
  const parts = clip(value)
    .toLowerCase()
    .split(/[|,;\s]+/)
    .map((part) => part.replace(/^\./, ""))
    .filter((part) => /^[a-z0-9]{1,12}$/.test(part));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    if (seen.has(part)) continue;
    seen.add(part);
    out.push(part);
  }
  return out.join("|");
}

function operatorValue(value: string): string {
  const text = stripQuotes(value);
  if (!text) return "";
  return /\s/.test(text) ? `"${text}"` : text;
}

function keywordValue(value: string, exactPhrase: boolean): string {
  const text = exactPhrase ? stripQuotes(value) : clip(value);
  if (!text) return "";
  if (exactPhrase) return `"${text}"`;
  return text;
}

function exclusionTerms(value: string, excludeWww: boolean): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    let term = clip(raw);
    if (!term) return;
    if (term.startsWith("-")) term = term.slice(1).trim();
    if (!term) return;
    const key = term.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(`-${term}`);
  };
  if (excludeWww) push("www");
  for (const part of clip(value).split(/\s+/)) push(part);
  return out;
}

export function assembleDorkQuery(fields: DorkFields): string {
  const parts: string[] = [];
  const site = cleanSite(fields.site);
  if (site) parts.push(`site:${site}`);
  const keywords = keywordValue(fields.keywords, fields.exactPhrase);
  if (keywords) parts.push(keywords);
  const filetype = cleanFiletype(fields.filetype);
  if (filetype) parts.push(`filetype:${filetype}`);
  const inurl = operatorValue(fields.inurl);
  if (inurl) parts.push(`inurl:${inurl}`);
  const intitle = operatorValue(fields.intitle);
  if (intitle) parts.push(`intitle:${intitle}`);
  const intext = operatorValue(fields.intext);
  if (intext) parts.push(`intext:${intext}`);
  parts.push(...exclusionTerms(fields.exclusions, fields.excludeWww));
  return parts.join(" ");
}

export function applyDorkPreset(fields: DorkFields, preset: DorkPresetId): DorkFields {
  const site = fields.site;
  const next: DorkFields = { ...EMPTY_DORKS, site };
  if (preset === "subdomains") return { ...next, excludeWww: true };
  if (preset === "listings") return { ...next, intitle: "index of" };
  if (preset === "documents") return { ...next, filetype: "pdf|doc|docx|xls|xlsx" };
  if (preset === "login") return { ...next, inurl: "login", intitle: "login" };
  if (preset === "config") return { ...next, filetype: "conf|bak|log|env" };
  return { ...next, intext: "stack trace", intitle: "error" };
}

export function googleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
