/** Presentation for the exported exam report. The editor keeps the desk look. */

export const BRAND_NAME = "Kerberos Security";
export const BRAND_KICKER = "KERBEROS SECURITY";
export const BRAND_CONFIDENTIAL = "Kerberos Security \u00b7 confidential";
export const DEFAULT_REPORT_THEME = "kerberos";

export type ReportFont = "sans" | "serif";
export type CoverLayout = "band" | "rule" | "centered" | "split" | "ledger";
export type CaptionStyle = "rule" | "italic" | "badge" | "plain";
export type TableStyle = "grid" | "open" | "band";
export type CodeStyle = "fill" | "outline" | "bar";
export type HeadingRule = "single" | "double" | "none";
export type ChromeStyle = "line" | "band" | "plain" | "double";

export type ReportTheme = {
  id: string;
  name: string;
  bodyFont: ReportFont;
  headingFont: ReportFont;
  cover: CoverLayout;
  caption: CaptionStyle;
  table: TableStyle;
  code: CodeStyle;
  headingRule: HeadingRule;
  chrome: ChromeStyle;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  paper: string;
  band: string;
  bandInk: string;
  rule: string;
  tableHead: string;
  tableLine: string;
  codeBg: string;
  codeInk: string;
  link: string;
};

const SANS = 'Calibri, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = 'Consolas, "Courier New", monospace';

export const REPORT_THEMES: readonly ReportTheme[] = [
  {
    id: "kerberos",
    name: "Kerberos Default",
    bodyFont: "serif",
    headingFont: "sans",
    cover: "band",
    caption: "rule",
    table: "grid",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    ink: "#1c1915",
    muted: "#5c5348",
    accent: "#8a6232",
    accentInk: "#fffaf3",
    paper: "#f7f4ef",
    band: "#1b2a4a",
    bandInk: "#f4efe6",
    rule: "#d9d0c3",
    tableHead: "#efe8dc",
    tableLine: "#cfc4b4",
    codeBg: "#f3eee6",
    codeInk: "#1c1915",
    link: "#1b2a4a",
  },
  {
    id: "classic-navy",
    name: "Classic Navy",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "centered",
    caption: "italic",
    table: "grid",
    code: "outline",
    headingRule: "single",
    chrome: "double",
    ink: "#142033",
    muted: "#4d5b6e",
    accent: "#1e3a5f",
    accentInk: "#f7f9fc",
    paper: "#ffffff",
    band: "#1e3a5f",
    bandInk: "#f7f9fc",
    rule: "#d5dde6",
    tableHead: "#e7eef5",
    tableLine: "#c5d0dc",
    codeBg: "#ffffff",
    codeInk: "#142033",
    link: "#1e3a5f",
  },
  {
    id: "midnight-audit",
    name: "Midnight Audit",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "band",
    caption: "plain",
    table: "band",
    code: "bar",
    headingRule: "none",
    chrome: "band",
    ink: "#121417",
    muted: "#4b5560",
    accent: "#3d4f66",
    accentInk: "#f8fafc",
    paper: "#f4f6f8",
    band: "#0e141b",
    bandInk: "#eef2f6",
    rule: "#d5dbe2",
    tableHead: "#0e141b",
    tableLine: "#c5ced6",
    codeBg: "#eef1f4",
    codeInk: "#121417",
    link: "#1d3a56",
  },
  {
    id: "slate-minimal",
    name: "Slate Minimal",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "rule",
    caption: "plain",
    table: "open",
    code: "outline",
    headingRule: "none",
    chrome: "plain",
    ink: "#1a1a1a",
    muted: "#5f5f5f",
    accent: "#3f3f46",
    accentInk: "#fafafa",
    paper: "#fafafa",
    band: "#27272a",
    bandInk: "#fafafa",
    rule: "#e4e4e7",
    tableHead: "#f4f4f5",
    tableLine: "#d4d4d8",
    codeBg: "#fafafa",
    codeInk: "#1a1a1a",
    link: "#27272a",
  },
  {
    id: "emerald-trust",
    name: "Emerald Trust",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "split",
    caption: "rule",
    table: "grid",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    ink: "#14221a",
    muted: "#4d6256",
    accent: "#1f6b4a",
    accentInk: "#f3faf6",
    paper: "#f6f7f4",
    band: "#143d2e",
    bandInk: "#f3faf6",
    rule: "#d3ddd6",
    tableHead: "#e5f0ea",
    tableLine: "#c3d5cb",
    codeBg: "#eef3ef",
    codeInk: "#14221a",
    link: "#145c3e",
  },
  {
    id: "carbon-edge",
    name: "Carbon Edge",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "band",
    caption: "badge",
    table: "open",
    code: "bar",
    headingRule: "single",
    chrome: "band",
    ink: "#16181b",
    muted: "#525860",
    accent: "#0e7490",
    accentInk: "#f3fbfd",
    paper: "#f3f4f5",
    band: "#1c1f24",
    bandInk: "#f3f4f5",
    rule: "#d5d8dc",
    tableHead: "#e6eef1",
    tableLine: "#c5cdd2",
    codeBg: "#e8eef0",
    codeInk: "#16181b",
    link: "#0f5f75",
  },
  {
    id: "ivory-formal",
    name: "Ivory Formal",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "centered",
    caption: "italic",
    table: "grid",
    code: "outline",
    headingRule: "double",
    chrome: "double",
    ink: "#2a2118",
    muted: "#6a5848",
    accent: "#6b2d3c",
    accentInk: "#fbf7f4",
    paper: "#fbf7f0",
    band: "#6b2d3c",
    bandInk: "#fbf7f4",
    rule: "#e4d8cc",
    tableHead: "#f3ebe3",
    tableLine: "#dccfbf",
    codeBg: "#fbf7f0",
    codeInk: "#2a2118",
    link: "#6b2d3c",
  },
  {
    id: "midnight-cyan",
    name: "Midnight Cyan",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "band",
    caption: "badge",
    table: "band",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    ink: "#102026",
    muted: "#4a6268",
    accent: "#0f6e7a",
    accentInk: "#f3fbfc",
    paper: "#f4f7f8",
    band: "#07262c",
    bandInk: "#e7f5f6",
    rule: "#d0dee1",
    tableHead: "#07262c",
    tableLine: "#c3d4d7",
    codeBg: "#e7f0f1",
    codeInk: "#102026",
    link: "#0f5c66",
  },
  {
    id: "graphite-redline",
    name: "Graphite Redline",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "rule",
    caption: "rule",
    table: "grid",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    ink: "#1f1f1f",
    muted: "#5c5c5c",
    accent: "#9f2d2d",
    accentInk: "#fff8f8",
    paper: "#f6f6f6",
    band: "#2b2b2b",
    bandInk: "#f6f6f6",
    rule: "#e0e0e0",
    tableHead: "#f0e4e4",
    tableLine: "#d4c8c8",
    codeBg: "#f3f0f0",
    codeInk: "#1f1f1f",
    link: "#8a2424",
  },
  {
    id: "soft-paper",
    name: "Soft Paper",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "ledger",
    caption: "italic",
    table: "open",
    code: "fill",
    headingRule: "none",
    chrome: "plain",
    ink: "#3a2e24",
    muted: "#6e5d4d",
    accent: "#8a5a3b",
    accentInk: "#fffaf6",
    paper: "#f8f1e7",
    band: "#5c4030",
    bandInk: "#fffaf6",
    rule: "#e6d8c8",
    tableHead: "#f3e8da",
    tableLine: "#ddcfbf",
    codeBg: "#f3eadf",
    codeInk: "#3a2e24",
    link: "#6d4630",
  },
  {
    id: "blueprint",
    name: "Blueprint",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "rule",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "single",
    chrome: "line",
    ink: "#16324f",
    muted: "#4e6780",
    accent: "#1d4e89",
    accentInk: "#f5f9fd",
    paper: "#eef3f8",
    band: "#16324f",
    bandInk: "#f5f9fd",
    rule: "#c9d7e6",
    tableHead: "#dde8f3",
    tableLine: "#b7c9db",
    codeBg: "#eef3f8",
    codeInk: "#16324f",
    link: "#1d4e89",
  },
  {
    id: "obsidian-gold",
    name: "Obsidian Gold",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "band",
    caption: "rule",
    table: "band",
    code: "fill",
    headingRule: "double",
    chrome: "band",
    ink: "#1a1714",
    muted: "#5e564c",
    accent: "#8d6b2f",
    accentInk: "#fffaf0",
    paper: "#faf8f4",
    band: "#141210",
    bandInk: "#f6f0e4",
    rule: "#e4dccf",
    tableHead: "#141210",
    tableLine: "#d9d0c2",
    codeBg: "#f4f0e8",
    codeInk: "#1a1714",
    link: "#6d5424",
  },
  {
    id: "arctic-teal",
    name: "Arctic Teal",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "split",
    caption: "badge",
    table: "open",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    ink: "#12323a",
    muted: "#4d6a70",
    accent: "#0f766e",
    accentInk: "#f3fbfa",
    paper: "#f5fafa",
    band: "#115e59",
    bandInk: "#f3fbfa",
    rule: "#d3e4e2",
    tableHead: "#e5f3f1",
    tableLine: "#c3d9d6",
    codeBg: "#e8f4f2",
    codeInk: "#12323a",
    link: "#0f5f59",
  },
  {
    id: "wine-boardroom",
    name: "Wine Boardroom",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "centered",
    caption: "italic",
    table: "grid",
    code: "outline",
    headingRule: "double",
    chrome: "double",
    ink: "#2c1a1e",
    muted: "#6d5156",
    accent: "#7a2436",
    accentInk: "#fdf7f8",
    paper: "#faf6f6",
    band: "#3d1520",
    bandInk: "#fdf7f8",
    rule: "#eadcde",
    tableHead: "#f6e8ea",
    tableLine: "#e0cfd2",
    codeBg: "#faf6f6",
    codeInk: "#2c1a1e",
    link: "#7a2436",
  },
  {
    id: "sandstone",
    name: "Sandstone",
    bodyFont: "serif",
    headingFont: "sans",
    cover: "ledger",
    caption: "plain",
    table: "open",
    code: "fill",
    headingRule: "single",
    chrome: "plain",
    ink: "#3e3428",
    muted: "#6f6254",
    accent: "#8d5a2b",
    accentInk: "#fffaf5",
    paper: "#f6f1e8",
    band: "#6b4a2e",
    bandInk: "#fffaf5",
    rule: "#e5d9c8",
    tableHead: "#f0e6d8",
    tableLine: "#dccdb8",
    codeBg: "#f3ebdf",
    codeInk: "#3e3428",
    link: "#6b4424",
  },
  {
    id: "monochrome-strict",
    name: "Monochrome Strict",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "rule",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "single",
    chrome: "line",
    ink: "#111111",
    muted: "#444444",
    accent: "#111111",
    accentInk: "#ffffff",
    paper: "#ffffff",
    band: "#111111",
    bandInk: "#ffffff",
    rule: "#cccccc",
    tableHead: "#f2f2f2",
    tableLine: "#bbbbbb",
    codeBg: "#ffffff",
    codeInk: "#111111",
    link: "#111111",
  },
  {
    id: "violet-ops",
    name: "Violet Ops",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "band",
    caption: "badge",
    table: "band",
    code: "bar",
    headingRule: "none",
    chrome: "band",
    ink: "#1e1830",
    muted: "#5c5470",
    accent: "#5b3f8c",
    accentInk: "#f8f6fc",
    paper: "#f7f6f9",
    band: "#241b38",
    bandInk: "#f4f1f8",
    rule: "#ddd8e6",
    tableHead: "#241b38",
    tableLine: "#cfc8dc",
    codeBg: "#f0eef5",
    codeInk: "#1e1830",
    link: "#4c3480",
  },
  {
    id: "forest-brief",
    name: "Forest Brief",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "split",
    caption: "rule",
    table: "grid",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    ink: "#1a261c",
    muted: "#526354",
    accent: "#2f5d3a",
    accentInk: "#f4faf5",
    paper: "#f4f7f3",
    band: "#1c3324",
    bandInk: "#f4faf5",
    rule: "#d2ddd4",
    tableHead: "#e4eee6",
    tableLine: "#c3d4c8",
    codeBg: "#eaf1ec",
    codeInk: "#1a261c",
    link: "#245232",
  },
  {
    id: "steel-magenta",
    name: "Steel Magenta",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "rule",
    caption: "badge",
    table: "open",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    ink: "#1c2430",
    muted: "#546070",
    accent: "#9d3d6e",
    accentInk: "#fff7fb",
    paper: "#f6f7f8",
    band: "#2c3644",
    bandInk: "#f6f7f8",
    rule: "#d8dee4",
    tableHead: "#f3e8ee",
    tableLine: "#d5c9d0",
    codeBg: "#f3f0f2",
    codeInk: "#1c2430",
    link: "#8a3560",
  },
  {
    id: "copper-ledger",
    name: "Copper Ledger",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "ledger",
    caption: "italic",
    table: "grid",
    code: "outline",
    headingRule: "double",
    chrome: "double",
    ink: "#2b211b",
    muted: "#6a574c",
    accent: "#a15c38",
    accentInk: "#fff8f4",
    paper: "#fbf8f4",
    band: "#6e3e28",
    bandInk: "#fff8f4",
    rule: "#e7d9ce",
    tableHead: "#f6ebe4",
    tableLine: "#e0cfc2",
    codeBg: "#fbf8f4",
    codeInk: "#2b211b",
    link: "#8a4e30",
  },
];

const byId = new Map(REPORT_THEMES.map((theme) => [theme.id, theme]));

export function isReportTheme(id: string): boolean {
  return byId.has(id);
}

export function resolveTheme(id: string | null | undefined): ReportTheme {
  if (id && byId.has(id)) return byId.get(id) as ReportTheme;
  return byId.get(DEFAULT_REPORT_THEME) as ReportTheme;
}

export function pdfColor(hex: string): string {
  const raw = hex.replace("#", "");
  const n = Number.parseInt(raw, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return [r, g, b].map((channel) => channel.toFixed(3)).join(" ");
}

export function pdfBodyFont(theme: ReportTheme): string {
  return theme.bodyFont === "serif" ? "Times-Roman" : "Helvetica";
}

export function pdfHeadingFont(theme: ReportTheme): string {
  return theme.headingFont === "serif" ? "Times-Bold" : "Helvetica-Bold";
}

/** Original key mark. Not a third-party logo. */
export function kerberosMark(large: boolean): string {
  const cls = large ? "wordmark wordmark-lg" : "wordmark";
  return `<span class="${cls}"><svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="1.6" y="1.6" width="28.8" height="28.8" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="13" cy="16" r="3.1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.1 16H25.2M21.2 16v3.3M24.4 16v2.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg><span>${BRAND_NAME}</span></span>`;
}

export function brandLockup(logoSrc: string | null, large: boolean): string {
  if (!logoSrc) return kerberosMark(large);
  const cls = large ? "lockup lockup-lg" : "lockup";
  return `<span class="${cls}"><img class="logo" alt="" src="${logoSrc}" /><span>${BRAND_NAME}</span></span>`;
}

function stack(font: ReportFont): string {
  return font === "serif" ? SERIF : SANS;
}

export function themeDocumentCss(theme: ReportTheme): string {
  const heading = stack(theme.headingFont);
  const body = stack(theme.bodyFont);
  return `
    @page { size: A4; margin: 18mm 16mm 20mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: ${theme.ink};
      background: ${theme.paper};
      font: 11.5pt/1.5 ${body};
    }
    main { max-width: 42rem; margin: 0 auto; padding: 0.4rem 0 2.4rem; }
    h1, h2, h3, h4, h5 {
      font-family: ${heading};
      color: ${theme.ink};
      line-height: 1.25;
      page-break-after: avoid;
      font-weight: 650;
    }
    h1 { font-size: 22pt; margin: 0.35rem 0 0.45rem; letter-spacing: -0.01em; }
    .cover-band h1, .cover-band .kicker { color: ${theme.bandInk}; }
    h2 { font-size: 15pt; margin: 1.55rem 0 0.45rem; }
    h3 { font-size: 12.5pt; margin: 1.05rem 0 0.3rem; }
    h4 { font-size: 11.5pt; margin: 0.85rem 0 0.25rem; }
    h5 { font-size: 11pt; margin: 0.65rem 0 0.2rem; }
    .rule-single h2 { border-bottom: 1.5px solid ${theme.accent}; padding-bottom: 0.18rem; }
    .rule-double h2 { border-bottom: 3px double ${theme.accent}; padding-bottom: 0.16rem; }
    .rule-none h2 { border-bottom: 0; }
    p { margin: 0.35rem 0 0.7rem; }
    a { color: ${theme.link}; }
    .letterhead, .colophon {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      font-family: ${heading};
      font-size: 9pt;
      letter-spacing: 0.04em;
    }
    .letterhead { margin: 0 0 1rem; }
    .colophon { margin-top: 2rem; padding-top: 0.45rem; color: ${theme.muted}; }
    .chrome-line .letterhead { border-bottom: 1.5px solid ${theme.accent}; padding-bottom: 0.45rem; }
    .chrome-line .colophon { border-top: 1.5px solid ${theme.accent}; }
    .chrome-band .letterhead, .chrome-band .colophon {
      background: ${theme.band};
      color: ${theme.bandInk};
      padding: 0.5rem 0.75rem;
    }
    .chrome-plain .letterhead, .chrome-plain .colophon { color: ${theme.muted}; }
    .chrome-double .letterhead { border-bottom: 3px double ${theme.accent}; padding-bottom: 0.4rem; }
    .chrome-double .colophon { border-top: 3px double ${theme.accent}; }
    .wordmark, .lockup {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-weight: 650;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-size: 8.5pt;
      font-family: ${heading};
    }
    .wordmark svg { width: 22px; height: 22px; display: block; }
    .wordmark-lg, .lockup-lg { font-size: 11pt; letter-spacing: 0.12em; }
    .wordmark-lg svg { width: 36px; height: 36px; }
    .logo { display: block; max-height: 32px; max-width: 148px; width: auto; height: auto; object-fit: contain; }
    .lockup-lg .logo { max-height: 68px; max-width: 210px; }
    .kicker {
      font-family: ${heading};
      letter-spacing: 0.16em;
      font-size: 10pt;
      margin: 0.8rem 0 0.35rem;
    }
    .cover { page-break-after: always; min-height: 68vh; padding-top: 10vh; }
    .cover-band {
      background: ${theme.band};
      color: ${theme.bandInk};
      padding: 2.6rem 1.5rem 2rem;
      min-height: 72vh;
    }
    .cover-band .meta th, .cover-band .meta td { color: ${theme.bandInk}; }
    .cover-centered { text-align: center; }
    .cover-centered .meta { margin-left: auto; margin-right: auto; }
    .cover-centered .wordmark, .cover-centered .lockup { justify-content: center; }
    .cover-rule { border-left: 4px solid ${theme.accent}; padding-left: 1.35rem; }
    .cover-split {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1.5rem;
      flex-wrap: wrap;
    }
    .cover-ledger {
      border-top: 3px double ${theme.accent};
      border-bottom: 1px solid ${theme.rule};
      padding-top: 1.4rem;
      margin-top: 1.2rem;
    }
    .meta { border-collapse: collapse; margin-top: 1.3rem; }
    .meta th {
      text-align: left;
      font-family: ${heading};
      font-weight: 650;
      padding: 0.2rem 1rem 0.2rem 0;
      vertical-align: top;
    }
    .meta td { padding: 0.2rem 0; }
    table.findings {
      width: 100%;
      border-collapse: collapse;
      margin: 0.6rem 0 1rem;
      font-family: ${heading};
      font-size: 10.5pt;
    }
    table.findings th, table.findings td {
      padding: 0.38rem 0.45rem;
      text-align: left;
      vertical-align: top;
      border: 1px solid ${theme.tableLine};
    }
    table.findings th { background: ${theme.tableHead}; font-weight: 650; }
    .table-open table.findings th, .table-open table.findings td { border-width: 0 0 1px; }
    .table-band table.findings th {
      background: ${theme.accent};
      color: ${theme.accentInk};
      border-color: ${theme.accent};
    }
    table.flags { table-layout: fixed; }
    table.flags th, table.flags td { word-break: break-word; overflow-wrap: anywhere; }
    .step { margin: 0.15rem 0 0.9rem; break-inside: avoid; page-break-inside: avoid; }
    .codeblock { margin: 0.3rem 0 0.8rem; }
    .codelabel { font-family: ${heading}; font-size: 10pt; margin: 0 0 0.2rem; color: ${theme.muted}; }
    pre, .prose {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-family: ${MONO};
      font-size: 10pt;
      line-height: 1.45;
      color: ${theme.codeInk};
      margin: 0.3rem 0 0.8rem;
      padding: 0.6rem 0.7rem;
    }
    pre { margin: 0; }
    pre code { font-family: inherit; }
    .code-fill pre, .code-fill .prose { background: ${theme.codeBg}; border: 1px solid ${theme.rule}; }
    .code-outline pre, .code-outline .prose { background: transparent; border: 1px solid ${theme.rule}; }
    .code-bar pre, .code-bar .prose { background: ${theme.codeBg}; border: none; border-left: 3px solid ${theme.accent}; }
    .ref { font-family: ${heading}; }
    .reached { font-family: ${heading}; }
    figure { margin: 0.5rem 0 1rem; break-inside: avoid; page-break-inside: avoid; }
    img { max-width: 100%; height: auto; border: 1px solid ${theme.rule}; }
    .logo { border: 0; }
    figcaption { font-family: ${heading}; font-size: 10pt; margin-top: 0.35rem; color: ${theme.muted}; }
    .cap-rule figcaption { border-left: 3px solid ${theme.accent}; padding-left: 0.55rem; }
    .cap-italic figcaption { font-style: italic; font-family: ${SERIF}; color: ${theme.ink}; }
    .cap-badge figcaption {
      display: inline-block;
      border: 1px solid ${theme.accent};
      padding: 0.12rem 0.45rem;
      color: ${theme.ink};
    }
    .missing { font-family: ${heading}; color: ${theme.muted}; }
    ul { margin: 0.3rem 0 0.8rem; padding-left: 1.2rem; }
    @media print {
      .letterhead, .colophon {
        position: fixed;
        left: 0;
        right: 0;
        background: ${theme.paper};
      }
      .chrome-band .letterhead, .chrome-band .colophon { background: ${theme.band}; }
      .letterhead { top: 0; }
      .colophon { bottom: 0; }
      main { padding-top: 2.4rem; padding-bottom: 1.8rem; }
    }
  `;
}
