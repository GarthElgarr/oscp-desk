/** Presentation for the exported exam report. The editor keeps the desk look. */

export const BRAND_NAME = "Kerberos Security";
export const BRAND_KICKER = "KERBEROS SECURITY";
export const BRAND_CONFIDENTIAL = "Kerberos Security \u00b7 confidential";
export const DEFAULT_REPORT_THEME = "kerberos";

export type ReportFont = "sans" | "serif" | "mono";
export type CoverLayout = "band" | "rule" | "centered" | "split" | "ledger";
export type CaptionStyle = "rule" | "italic" | "badge" | "plain";
export type TableStyle = "grid" | "open" | "band";
export type CodeStyle = "fill" | "outline" | "bar";
export type HeadingRule = "single" | "double" | "none";
export type ChromeStyle = "line" | "band" | "plain" | "double";
export type ThemeKind = "pro" | "hacker";
export type ThemeEffect = "none" | "scanline" | "grid";
export type ThemeMarker = "plain" | "prompt";

export type ReportTheme = {
  id: string;
  name: string;
  kind: ThemeKind;
  bodyFont: ReportFont;
  headingFont: ReportFont;
  cover: CoverLayout;
  caption: CaptionStyle;
  table: TableStyle;
  code: CodeStyle;
  headingRule: HeadingRule;
  chrome: ChromeStyle;
  effect: ThemeEffect;
  marker: ThemeMarker;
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

type ThemePaint = Omit<ReportTheme, "kind" | "effect" | "marker">;

function formal(theme: ThemePaint): ReportTheme {
  return { kind: "pro", effect: "none", marker: "plain", ...theme };
}

type TerminalPaint = Omit<ReportTheme, "kind" | "bodyFont" | "headingFont" | "marker">;

function terminal(theme: TerminalPaint): ReportTheme {
  return {
    kind: "hacker",
    bodyFont: "sans",
    headingFont: "mono",
    marker: "prompt",
    ...theme,
  };
}

const SANS = 'Calibri, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = 'Consolas, "Courier New", monospace';

export const REPORT_THEMES: readonly ReportTheme[] = [
  formal({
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
  }),
  formal({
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
  }),
  formal({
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
  }),
  formal({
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
  }),
  terminal({
    id: "matrix-phosphor",
    name: "Matrix Phosphor",
    cover: "band",
    caption: "rule",
    table: "band",
    code: "bar",
    headingRule: "single",
    chrome: "band",
    effect: "scanline",
    ink: "#122117",
    muted: "#3d5c49",
    accent: "#0f7a38",
    accentInk: "#f3fff6",
    paper: "#f3f7f2",
    band: "#07140c",
    bandInk: "#c6f7cf",
    rule: "#c5dccb",
    tableHead: "#e3f3e8",
    tableLine: "#b5d0bc",
    codeBg: "#e6f5ea",
    codeInk: "#102116",
    link: "#0c6a30",
  }),
  terminal({
    id: "amber-crt",
    name: "Amber CRT",
    cover: "band",
    caption: "rule",
    table: "grid",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    effect: "scanline",
    ink: "#2a1c0c",
    muted: "#6b5436",
    accent: "#8a4b00",
    accentInk: "#fff8ee",
    paper: "#fbf6ec",
    band: "#1c1206",
    bandInk: "#ffd9a0",
    rule: "#ead8b8",
    tableHead: "#f6ead4",
    tableLine: "#e0c9a4",
    codeBg: "#f8f0dc",
    codeInk: "#2a1c0c",
    link: "#7a4200",
  }),
  terminal({
    id: "phosphor-mono",
    name: "Phosphor Mono",
    cover: "rule",
    caption: "plain",
    table: "open",
    code: "outline",
    headingRule: "none",
    chrome: "plain",
    effect: "grid",
    ink: "#10241c",
    muted: "#3f6454",
    accent: "#0f6b48",
    accentInk: "#f3faf6",
    paper: "#f4faf7",
    band: "#0c2418",
    bandInk: "#d4ffe8",
    rule: "#c9e0d4",
    tableHead: "#e5f4ec",
    tableLine: "#b7d4c4",
    codeBg: "#f4faf7",
    codeInk: "#10241c",
    link: "#0c5c3e",
  }),
  terminal({
    id: "neon-circuit",
    name: "Neon Circuit",
    cover: "band",
    caption: "badge",
    table: "band",
    code: "bar",
    headingRule: "single",
    chrome: "band",
    effect: "grid",
    ink: "#161226",
    muted: "#5a4d72",
    accent: "#6d28d9",
    accentInk: "#f8f5ff",
    paper: "#f7f5fb",
    band: "#140c22",
    bandInk: "#eadcff",
    rule: "#ddd4ee",
    tableHead: "#efeaf8",
    tableLine: "#cfc4e2",
    codeBg: "#f1eef8",
    codeInk: "#161226",
    link: "#5b21b6",
  }),
  terminal({
    id: "redline-hex",
    name: "Redline Hex",
    cover: "rule",
    caption: "rule",
    table: "grid",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    effect: "scanline",
    ink: "#241416",
    muted: "#6b4548",
    accent: "#9f1d1d",
    accentInk: "#fff6f6",
    paper: "#faf6f6",
    band: "#2a1012",
    bandInk: "#ffd4d4",
    rule: "#ead6d6",
    tableHead: "#f8e8e8",
    tableLine: "#e0c4c4",
    codeBg: "#f8eeee",
    codeInk: "#241416",
    link: "#8a1a1a",
  }),
  terminal({
    id: "ice-terminal",
    name: "Ice Terminal",
    cover: "split",
    caption: "badge",
    table: "open",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    effect: "grid",
    ink: "#102028",
    muted: "#3d5c68",
    accent: "#155e75",
    accentInk: "#f3fbfd",
    paper: "#f3f8fa",
    band: "#062028",
    bandInk: "#c9f4ff",
    rule: "#cfe0e6",
    tableHead: "#e4f1f5",
    tableLine: "#b7d0d8",
    codeBg: "#e7f3f6",
    codeInk: "#102028",
    link: "#0f4f63",
  }),
  terminal({
    id: "violet-wire",
    name: "Violet Wire",
    cover: "band",
    caption: "badge",
    table: "band",
    code: "bar",
    headingRule: "none",
    chrome: "band",
    effect: "scanline",
    ink: "#1c1430",
    muted: "#5c5070",
    accent: "#5b21b6",
    accentInk: "#f7f4ff",
    paper: "#f6f4fa",
    band: "#160c28",
    bandInk: "#e4d4ff",
    rule: "#ddd6ea",
    tableHead: "#efeaf6",
    tableLine: "#cfc6de",
    codeBg: "#f0ecf6",
    codeInk: "#1c1430",
    link: "#4c1d95",
  }),
  terminal({
    id: "copper-trace",
    name: "Copper Trace",
    cover: "ledger",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "double",
    chrome: "double",
    effect: "grid",
    ink: "#2a1c14",
    muted: "#6a5344",
    accent: "#9a3412",
    accentInk: "#fff8f4",
    paper: "#faf6f2",
    band: "#3a2416",
    bandInk: "#ffe4c4",
    rule: "#eadccf",
    tableHead: "#f6ebe3",
    tableLine: "#e0cfc0",
    codeBg: "#faf6f2",
    codeInk: "#2a1c14",
    link: "#7c2d12",
  }),
  terminal({
    id: "emerald-shell",
    name: "Emerald Shell",
    cover: "band",
    caption: "rule",
    table: "grid",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    effect: "scanline",
    ink: "#102218",
    muted: "#3d5c4c",
    accent: "#047857",
    accentInk: "#f3faf6",
    paper: "#f2faf6",
    band: "#052018",
    bandInk: "#b6f5d4",
    rule: "#c9e0d4",
    tableHead: "#e3f4eb",
    tableLine: "#b5d4c4",
    codeBg: "#e7f6ee",
    codeInk: "#102218",
    link: "#065f46",
  }),
  terminal({
    id: "cobalt-prompt",
    name: "Cobalt Prompt",
    cover: "rule",
    caption: "rule",
    table: "open",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    effect: "grid",
    ink: "#101828",
    muted: "#3d4f6a",
    accent: "#1e40af",
    accentInk: "#f5f8ff",
    paper: "#f4f7fb",
    band: "#0c1830",
    bandInk: "#d6e4ff",
    rule: "#d0dae8",
    tableHead: "#e6eef8",
    tableLine: "#b9c8dc",
    codeBg: "#e8eef6",
    codeInk: "#101828",
    link: "#1e3a8a",
  }),
  terminal({
    id: "lime-console",
    name: "Lime Console",
    cover: "band",
    caption: "plain",
    table: "band",
    code: "fill",
    headingRule: "single",
    chrome: "band",
    effect: "scanline",
    ink: "#1a220c",
    muted: "#4d5c32",
    accent: "#3f6212",
    accentInk: "#f7fbea",
    paper: "#f7faef",
    band: "#121a08",
    bandInk: "#e4ffb0",
    rule: "#d7e4c4",
    tableHead: "#eaf3dc",
    tableLine: "#c5d6ae",
    codeBg: "#eef5e0",
    codeInk: "#1a220c",
    link: "#3f6212",
  }),
  terminal({
    id: "magenta-ops",
    name: "Magenta Ops",
    cover: "split",
    caption: "badge",
    table: "open",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    effect: "grid",
    ink: "#24101c",
    muted: "#6a4560",
    accent: "#9d174d",
    accentInk: "#fff5f9",
    paper: "#fbf5f8",
    band: "#240814",
    bandInk: "#ffd0e4",
    rule: "#edd6e2",
    tableHead: "#f8e6ef",
    tableLine: "#e0c4d2",
    codeBg: "#f8eef3",
    codeInk: "#24101c",
    link: "#831843",
  }),
  terminal({
    id: "carbon-terminal",
    name: "Carbon Terminal",
    cover: "rule",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "none",
    chrome: "plain",
    effect: "grid",
    ink: "#1a1e1c",
    muted: "#4a524e",
    accent: "#3f6212",
    accentInk: "#f4faf4",
    paper: "#f4f6f5",
    band: "#121614",
    bandInk: "#d8ffe0",
    rule: "#d5dbd7",
    tableHead: "#e8eeea",
    tableLine: "#c2ccc6",
    codeBg: "#f4f6f5",
    codeInk: "#1a1e1c",
    link: "#365314",
  }),
  terminal({
    id: "aurora-grid",
    name: "Aurora Grid",
    cover: "ledger",
    caption: "rule",
    table: "open",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    effect: "grid",
    ink: "#102026",
    muted: "#3d5a62",
    accent: "#0f5f59",
    accentInk: "#f3fbfa",
    paper: "#f3fafa",
    band: "#042422",
    bandInk: "#c8fff4",
    rule: "#cfe4e1",
    tableHead: "#e4f5f3",
    tableLine: "#b7d6d2",
    codeBg: "#e7f5f3",
    codeInk: "#102026",
    link: "#0f5f59",
  }),
  terminal({
    id: "signal-orange",
    name: "Signal Orange",
    cover: "band",
    caption: "rule",
    table: "band",
    code: "bar",
    headingRule: "single",
    chrome: "band",
    effect: "scanline",
    ink: "#2a160e",
    muted: "#6a4634",
    accent: "#9a3412",
    accentInk: "#fff7f3",
    paper: "#fbf6f2",
    band: "#2a1008",
    bandInk: "#ffd4b8",
    rule: "#ead8cc",
    tableHead: "#f8ebe4",
    tableLine: "#e0c8b8",
    codeBg: "#f8efe8",
    codeInk: "#2a160e",
    link: "#9a3412",
  }),
  terminal({
    id: "console-strict",
    name: "Console Strict",
    cover: "centered",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "single",
    chrome: "double",
    effect: "scanline",
    ink: "#141414",
    muted: "#4a4a4a",
    accent: "#166534",
    accentInk: "#f4faf5",
    paper: "#f7f7f5",
    band: "#0e0e0e",
    bandInk: "#d4ffd8",
    rule: "#d4d4d4",
    tableHead: "#eeeeee",
    tableLine: "#c4c4c4",
    codeBg: "#f7f7f5",
    codeInk: "#141414",
    link: "#14532d",
  }),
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
  if (theme.bodyFont === "serif") return "Times-Roman";
  if (theme.bodyFont === "mono") return "Courier";
  return "Helvetica";
}

export function pdfHeadingFont(theme: ReportTheme): string {
  if (theme.headingFont === "serif") return "Times-Bold";
  if (theme.headingFont === "mono") return "Courier-Bold";
  return "Helvetica-Bold";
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
  if (font === "serif") return SERIF;
  if (font === "mono") return MONO;
  return SANS;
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
    .kind-hacker h1 { letter-spacing: 0.02em; }
    .kind-hacker h2 { color: ${theme.accent}; letter-spacing: 0.03em; }
    .marker-prompt h2::before { content: "> "; }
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
    .kind-hacker figcaption { font-family: ${MONO}; font-style: normal; }
    .missing { font-family: ${heading}; color: ${theme.muted}; }
    ul { margin: 0.3rem 0 0.8rem; padding-left: 1.2rem; }
    .effect-scanline .cover,
    .effect-scanline .letterhead,
    .effect-grid .cover,
    .effect-grid .letterhead { position: relative; }
    .effect-scanline .cover::before,
    .effect-scanline .letterhead::before,
    .effect-grid .cover::before,
    .effect-grid .letterhead::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
    }
    .effect-scanline .cover > *,
    .effect-scanline .letterhead > *,
    .effect-grid .cover > *,
    .effect-grid .letterhead > * { position: relative; z-index: 1; }
    .effect-scanline .cover::before,
    .effect-scanline .letterhead::before {
      background: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent 3px,
        color-mix(in srgb, ${theme.accent} 28%, transparent) 3px,
        color-mix(in srgb, ${theme.accent} 28%, transparent) 4px
      );
    }
    .effect-grid .cover::before,
    .effect-grid .letterhead::before {
      background-image:
        linear-gradient(to right, color-mix(in srgb, ${theme.accent} 22%, transparent) 1px, transparent 1px),
        linear-gradient(to bottom, color-mix(in srgb, ${theme.accent} 22%, transparent) 1px, transparent 1px);
      background-size: 18px 18px;
    }
    /* Base terminal markup inside step text. Themes may restyle these two classes. */
    code.inline-code {
      font-family: ${MONO};
      font-size: 0.95em;
      color: ${theme.codeInk};
      background: color-mix(in srgb, ${theme.accent} 12%, ${theme.codeBg});
      border: 1px solid ${theme.accent};
      border-radius: 0.15rem;
      padding: 0 0.28em;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    pre.term {
      font-family: ${MONO};
      font-size: 10pt;
      line-height: 1.45;
      color: ${theme.codeInk};
      background: ${theme.codeBg};
      border: 1px solid ${theme.accent};
      border-left: 3px solid ${theme.accent};
      margin: 0.3rem 0 0.8rem;
      padding: 0.55rem 0.65rem 0.6rem;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .code-fill pre.term,
    .code-outline pre.term,
    .code-bar pre.term {
      background: ${theme.codeBg};
      border: 1px solid ${theme.accent};
      border-left: 3px solid ${theme.accent};
    }
    pre.term code {
      font-family: inherit;
      font-size: inherit;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    pre.term .term-label {
      display: block;
      font-family: ${MONO};
      font-size: 8.5pt;
      font-weight: 650;
      letter-spacing: 0.06em;
      color: ${theme.accent};
      margin: 0 0 0.3rem;
    }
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
