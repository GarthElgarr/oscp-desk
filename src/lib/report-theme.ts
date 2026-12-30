/** Presentation for the exported exam report. The editor keeps the desk look. */

import { terminalFlavorCss } from "./report-theme-flavor.ts";
import { BRAND_NAME, brandLinkHtml } from "./brand.ts";

export { BRAND_NAME };
export const BRAND_KICKER = "KERBEROS SECURITY";
export const BRAND_CONFIDENTIAL = "Kerberos Security \u00b7 confidential";
export const DEFAULT_REPORT_THEME = "kerberos";

export type ReportFont = "sans" | "serif" | "mono";
export type CoverLayout =
  | "band"
  | "rule"
  | "centered"
  | "split"
  | "ledger"
  | "crt"
  | "frame"
  | "slash"
  | "window"
  | "stamp"
  | "inverse";
export type CaptionStyle = "rule" | "italic" | "badge" | "plain" | "dots";
export type TableStyle = "grid" | "open" | "band" | "zebra" | "neon" | "ascii";
export type CodeStyle = "fill" | "outline" | "bar" | "pane" | "crt" | "alert" | "window";
export type HeadingRule = "single" | "double" | "none";
export type ChromeStyle = "line" | "band" | "plain" | "double";
export type ThemeKind = "pro" | "hacker";
export type ThemeEffect =
  | "none"
  | "scanline"
  | "grid"
  | "hex"
  | "slash"
  | "glitch"
  | "stamp"
  | "frame"
  | "window"
  | "crt";
export type ThemeMarker = "plain" | "prompt" | "dollar" | "hash" | "plus" | "colon" | "chevron";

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
  /** Window title or stamp text. Professional themes leave this unset. */
  ornament?: string;
  /** Second accent for a screen-only gradient. Professional themes leave this unset. */
  glow?: string;
};

type ThemePaint = Omit<ReportTheme, "kind" | "effect" | "marker">;

function formal(theme: ThemePaint): ReportTheme {
  return { kind: "pro", effect: "none", marker: "plain", ...theme };
}

type TerminalPaint = Omit<ReportTheme, "kind">;

function terminal(theme: TerminalPaint): ReportTheme {
  return { kind: "hacker", ...theme };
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
    bodyFont: "mono",
    headingFont: "mono",
    cover: "crt",
    caption: "plain",
    table: "zebra",
    code: "pane",
    headingRule: "none",
    chrome: "plain",
    effect: "scanline",
    marker: "prompt",
    ink: "#d8ffe6",
    muted: "#8fd9a8",
    accent: "#5dff8a",
    accentInk: "#04210f",
    paper: "#07140c",
    band: "#04110a",
    bandInk: "#e7ffef",
    rule: "#1f6b3a",
    tableHead: "#123522",
    tableLine: "#1d5a36",
    codeBg: "#020a06",
    codeInk: "#b6ffc9",
    link: "#7dffa8",
  }),
  terminal({
    id: "amber-crt",
    name: "Amber CRT",
    bodyFont: "mono",
    headingFont: "mono",
    cover: "window",
    caption: "dots",
    table: "ascii",
    code: "crt",
    headingRule: "none",
    chrome: "line",
    effect: "scanline",
    marker: "dollar",
    ornament: "AMBER.CRT",
    ink: "#ffe0a8",
    muted: "#e2b56a",
    accent: "#ffb000",
    accentInk: "#1c1208",
    paper: "#1c1208",
    band: "#140e06",
    bandInk: "#ffe7c2",
    rule: "#8a5a20",
    tableHead: "#2a1c0e",
    tableLine: "#a56b28",
    codeBg: "#100c06",
    codeInk: "#ffcc66",
    link: "#ffc14d",
  }),
  terminal({
    id: "phosphor-mono",
    name: "Phosphor Mono",
    bodyFont: "mono",
    headingFont: "mono",
    cover: "centered",
    caption: "plain",
    table: "ascii",
    code: "outline",
    headingRule: "none",
    chrome: "plain",
    effect: "grid",
    marker: "dollar",
    ink: "#0c2418",
    muted: "#2c5a44",
    accent: "#0b6e3c",
    accentInk: "#f3fff7",
    paper: "#f4faf6",
    band: "#0c2418",
    bandInk: "#d8ffe8",
    rule: "#b7d4c4",
    tableHead: "#e5f4ec",
    tableLine: "#0c2418",
    codeBg: "#f4faf6",
    codeInk: "#0c2418",
    link: "#0b6e3c",
  }),
  terminal({
    id: "neon-circuit",
    name: "Neon Circuit",
    bodyFont: "sans",
    headingFont: "mono",
    cover: "frame",
    caption: "badge",
    table: "neon",
    code: "pane",
    headingRule: "none",
    chrome: "band",
    effect: "hex",
    marker: "colon",
    glow: "#22d3ee",
    ink: "#f3e9ff",
    muted: "#d2b8f4",
    accent: "#e879f9",
    accentInk: "#1a0520",
    paper: "#100818",
    band: "#160a24",
    bandInk: "#f8e7ff",
    rule: "#6d28d9",
    tableHead: "#241433",
    tableLine: "#a855f7",
    codeBg: "#07040e",
    codeInk: "#f0d8ff",
    link: "#f0abfc",
  }),
  terminal({
    id: "redline-hex",
    name: "Redline Hex",
    bodyFont: "sans",
    headingFont: "mono",
    cover: "slash",
    caption: "rule",
    table: "zebra",
    code: "alert",
    headingRule: "single",
    chrome: "line",
    effect: "hex",
    marker: "hash",
    ink: "#1f1214",
    muted: "#6e3a3e",
    accent: "#9f1239",
    accentInk: "#fff5f6",
    paper: "#fbf6f6",
    band: "#3f0a16",
    bandInk: "#ffd6de",
    rule: "#e4c8cc",
    tableHead: "#f8e4e6",
    tableLine: "#d4a8ae",
    codeBg: "#fff5f5",
    codeInk: "#1f1214",
    link: "#9f1239",
  }),
  terminal({
    id: "ice-terminal",
    name: "Ice Terminal",
    bodyFont: "serif",
    headingFont: "mono",
    cover: "split",
    caption: "dots",
    table: "open",
    code: "window",
    headingRule: "none",
    chrome: "line",
    effect: "grid",
    marker: "chevron",
    ink: "#0e2430",
    muted: "#3a5d6c",
    accent: "#0f5f73",
    accentInk: "#f3fbfd",
    paper: "#f3f8fb",
    band: "#082833",
    bandInk: "#d7f4ff",
    rule: "#c5d8e2",
    tableHead: "#e4f1f6",
    tableLine: "#b7cdd6",
    codeBg: "#f7fbfd",
    codeInk: "#0e2430",
    link: "#0f5f73",
  }),
  terminal({
    id: "violet-wire",
    name: "Violet Wire",
    bodyFont: "sans",
    headingFont: "mono",
    cover: "band",
    caption: "badge",
    table: "zebra",
    code: "pane",
    headingRule: "none",
    chrome: "plain",
    effect: "glitch",
    marker: "plus",
    glow: "#67e8f9",
    ink: "#f4e9ff",
    muted: "#d4b8f8",
    accent: "#d8b4fe",
    accentInk: "#1e1030",
    paper: "#140c1e",
    band: "#1c1030",
    bandInk: "#f7edff",
    rule: "#7e5aad",
    tableHead: "#241636",
    tableLine: "#a78bfa",
    codeBg: "#0c0814",
    codeInk: "#edd5ff",
    link: "#e9d5ff",
  }),
  terminal({
    id: "copper-trace",
    name: "Copper Trace",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "ledger",
    caption: "italic",
    table: "grid",
    code: "window",
    headingRule: "double",
    chrome: "double",
    effect: "grid",
    marker: "plain",
    ink: "#2a1c14",
    muted: "#6b4e3d",
    accent: "#9a3412",
    accentInk: "#fff8f4",
    paper: "#faf6f1",
    band: "#4a2414",
    bandInk: "#ffe4c8",
    rule: "#e4d2c4",
    tableHead: "#f6ebe3",
    tableLine: "#d7c2b0",
    codeBg: "#fffaf6",
    codeInk: "#2a1c14",
    link: "#9a3412",
  }),
  terminal({
    id: "emerald-shell",
    name: "Emerald Shell",
    bodyFont: "sans",
    headingFont: "mono",
    cover: "window",
    caption: "rule",
    table: "band",
    code: "pane",
    headingRule: "single",
    chrome: "line",
    effect: "scanline",
    marker: "dollar",
    ornament: "emerald@oscp:~",
    ink: "#06281a",
    muted: "#1f5c40",
    accent: "#047857",
    accentInk: "#f0fdf6",
    paper: "#f3faf6",
    band: "#042016",
    bandInk: "#c8ffe4",
    rule: "#b7dcc8",
    tableHead: "#e5f6ec",
    tableLine: "#b7dcc8",
    codeBg: "#03140c",
    codeInk: "#b6ffd4",
    link: "#047857",
  }),
  terminal({
    id: "cobalt-prompt",
    name: "Cobalt Prompt",
    bodyFont: "sans",
    headingFont: "mono",
    cover: "inverse",
    caption: "rule",
    table: "zebra",
    code: "bar",
    headingRule: "single",
    chrome: "line",
    effect: "grid",
    marker: "prompt",
    ink: "#101a2e",
    muted: "#3d4f6c",
    accent: "#1e3a8a",
    accentInk: "#f5f8ff",
    paper: "#f4f7fc",
    band: "#0c1e4a",
    bandInk: "#e4ecff",
    rule: "#d0dae8",
    tableHead: "#e4ecf8",
    tableLine: "#c5d0e0",
    codeBg: "#eef3fb",
    codeInk: "#101a2e",
    link: "#1e3a8a",
  }),
  terminal({
    id: "lime-console",
    name: "Lime Console",
    bodyFont: "mono",
    headingFont: "mono",
    cover: "stamp",
    caption: "badge",
    table: "neon",
    code: "fill",
    headingRule: "none",
    chrome: "plain",
    effect: "stamp",
    marker: "hash",
    ornament: "OSCP",
    ink: "#1a240c",
    muted: "#4a5c22",
    accent: "#3f6212",
    accentInk: "#f7fee7",
    paper: "#f7fbea",
    band: "#1a2e0c",
    bandInk: "#e4ffb0",
    rule: "#d5e4b4",
    tableHead: "#eaf3d4",
    tableLine: "#c5d6a4",
    codeBg: "#f3f8e4",
    codeInk: "#1a240c",
    link: "#3f6212",
  }),
  terminal({
    id: "magenta-ops",
    name: "Magenta Ops",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "frame",
    caption: "badge",
    table: "open",
    code: "alert",
    headingRule: "single",
    chrome: "line",
    effect: "frame",
    marker: "colon",
    ink: "#2a101c",
    muted: "#7a3050",
    accent: "#9d174d",
    accentInk: "#fff5f9",
    paper: "#fff5fa",
    band: "#3b0a22",
    bandInk: "#ffd6e8",
    rule: "#f0d0de",
    tableHead: "#fce8f1",
    tableLine: "#e4c0d0",
    codeBg: "#fff7fb",
    codeInk: "#2a101c",
    link: "#9d174d",
  }),
  terminal({
    id: "carbon-terminal",
    name: "Carbon Terminal",
    bodyFont: "serif",
    headingFont: "serif",
    cover: "rule",
    caption: "plain",
    table: "grid",
    code: "outline",
    headingRule: "single",
    chrome: "double",
    effect: "stamp",
    marker: "plain",
    ornament: "SECRET",
    ink: "#1c1612",
    muted: "#5c4e42",
    accent: "#9f1239",
    accentInk: "#fff6f6",
    paper: "#f7f1e4",
    band: "#4a1218",
    bandInk: "#fff1f1",
    rule: "#e6d9c8",
    tableHead: "#f3e7d6",
    tableLine: "#d9cbb8",
    codeBg: "#fffaf3",
    codeInk: "#1c1612",
    link: "#9f1239",
  }),
  terminal({
    id: "aurora-grid",
    name: "Aurora Grid",
    bodyFont: "serif",
    headingFont: "sans",
    cover: "slash",
    caption: "dots",
    table: "neon",
    code: "fill",
    headingRule: "single",
    chrome: "line",
    effect: "hex",
    marker: "chevron",
    glow: "#6d28d9",
    ink: "#102228",
    muted: "#3a5c62",
    accent: "#0f766e",
    accentInk: "#f0fdfa",
    paper: "#f4fbfa",
    band: "#042f2e",
    bandInk: "#ccfbf1",
    rule: "#cce8e4",
    tableHead: "#e4f6f4",
    tableLine: "#b7d9d4",
    codeBg: "#f0fafa",
    codeInk: "#102228",
    link: "#0f766e",
  }),
  terminal({
    id: "signal-orange",
    name: "Signal Orange",
    bodyFont: "sans",
    headingFont: "sans",
    cover: "band",
    caption: "badge",
    table: "band",
    code: "alert",
    headingRule: "single",
    chrome: "band",
    effect: "slash",
    marker: "plus",
    ink: "#2a160c",
    muted: "#7a4528",
    accent: "#c2410c",
    accentInk: "#fff7ed",
    paper: "#fff8f2",
    band: "#ff8a1a",
    bandInk: "#1c0e06",
    rule: "#f0d8c4",
    tableHead: "#ffedd5",
    tableLine: "#e8c8a8",
    codeBg: "#fff7ed",
    codeInk: "#2a160c",
    link: "#c2410c",
  }),
  terminal({
    id: "console-strict",
    name: "Console Strict",
    bodyFont: "mono",
    headingFont: "mono",
    cover: "inverse",
    caption: "plain",
    table: "ascii",
    code: "outline",
    headingRule: "double",
    chrome: "double",
    effect: "none",
    marker: "hash",
    ink: "#141414",
    muted: "#3f3f3f",
    accent: "#14532d",
    accentInk: "#f0fdf4",
    paper: "#ffffff",
    band: "#1a1a1a",
    bandInk: "#f5f5f5",
    rule: "#d0d0d0",
    tableHead: "#f2f2f2",
    tableLine: "#141414",
    codeBg: "#ffffff",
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
  return `<span class="${cls}"><svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="1.6" y="1.6" width="28.8" height="28.8" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="13" cy="16" r="3.1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.1 16H25.2M21.2 16v3.3M24.4 16v2.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg><span>${brandLinkHtml()}</span></span>`;
}

export function brandLockup(logoSrc: string | null, large: boolean): string {
  if (!logoSrc) return kerberosMark(large);
  const cls = large ? "lockup lockup-lg" : "lockup";
  return `<span class="${cls}"><img class="logo" alt="" src="${logoSrc}" /><span>${brandLinkHtml()}</span></span>`;
}

function stack(font: ReportFont): string {
  if (font === "serif") return SERIF;
  if (font === "mono") return MONO;
  return SANS;
}

export function headingMarker(marker: ThemeMarker): string {
  switch (marker) {
    case "prompt":
      return "> ";
    case "dollar":
      return "$ ";
    case "hash":
      return "# ";
    case "plus":
      return "[+] ";
    case "colon":
      return ":: ";
    case "chevron":
      return "\u00bb ";
    default:
      return "";
  }
}

function cssText(value: string): string {
  return value.replaceAll("\\", "").replaceAll('"', "");
}

export function themeDocumentCss(theme: ReportTheme): string {
  const heading = stack(theme.headingFont);
  const body = stack(theme.bodyFont);
  const ornament = cssText(theme.ornament || "OSCP");
  const glow = theme.glow || theme.accent;
  const hexStroke = theme.accent.replace("#", "%23");
  const hexUrl = `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='32' viewBox='0 0 28 32'><path fill='none' stroke='${hexStroke}' stroke-width='1.2' d='M14 1l12 7v14L14 29 2 22V8z'/></svg>")`;
  const markerCss = (["prompt", "dollar", "hash", "plus", "colon", "chevron"] as const)
    .map((marker) => {
      const glyph = cssText(headingMarker(marker));
      return `.marker-${marker} h2::before, .marker-${marker} h3::before { content: "${glyph}"; }`;
    })
    .join("\n    ");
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
    .kind-hacker h3 { color: ${theme.accent}; }
    ${markerCss}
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
    a.brand-link, a.brand-link:visited { color: inherit; text-decoration: none; }
    a.brand-link:hover, a.brand-link:focus-visible { text-decoration: underline; text-underline-offset: 0.2em; }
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
    .table-neon table.findings th {
      background: ${theme.accent};
      color: ${theme.accentInk};
      border-color: ${theme.accent};
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .table-zebra table.findings tbody tr:nth-child(even) td { background: ${theme.tableHead}; }
    .table-ascii table.findings { font-family: ${MONO}; border: 2px solid ${theme.ink}; }
    .table-ascii table.findings th, .table-ascii table.findings td { border: 1px solid ${theme.ink}; }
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
    .kind-hacker .prose {
      font-family: ${body};
      font-size: 11.5pt;
      line-height: 1.55;
      color: ${theme.ink};
      background: transparent;
      border: 0;
      padding: 0;
    }
    .code-pane pre {
      background: ${theme.codeBg};
      color: ${theme.codeInk};
      border: 1px solid color-mix(in srgb, ${theme.codeInk} 45%, transparent);
      border-radius: 8px;
      padding: 0.8rem 0.9rem;
    }
    .code-crt pre {
      background: ${theme.codeBg};
      color: ${theme.codeInk};
      border: 3px solid ${theme.accent};
      border-radius: 14px;
      box-shadow: inset 0 0 28px color-mix(in srgb, ${theme.accent} 28%, transparent);
      padding: 0.85rem 0.95rem;
    }
    .code-alert pre {
      background: ${theme.codeBg};
      color: ${theme.codeInk};
      border: 0;
      border-left: 8px solid ${theme.accent};
      border-radius: 0;
    }
    .code-window pre {
      background: ${theme.codeBg};
      color: ${theme.codeInk};
      border: 3px double ${theme.accent};
      padding: 0.75rem 0.85rem;
    }
    .kind-hacker .cover { position: relative; }
    .kind-hacker .flavor {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
      overflow: hidden;
    }
    .kind-hacker .cover > :not(.flavor) { position: relative; z-index: 1; }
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
    .cap-dots figcaption {
      display: inline-block;
      border-bottom: 1px dotted ${theme.accent};
      color: ${theme.ink};
      padding-bottom: 0.08rem;
    }
    .kind-hacker:not(.cap-italic) figcaption { font-family: ${MONO}; font-style: normal; }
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
    .kind-hacker .cover { min-height: 46vh; padding-top: 3.5vh; }
    .kind-hacker img:not(.logo) { background: #fff; padding: 0.2rem; }
    .kind-hacker .cover-crt,
    .kind-hacker .cover-frame,
    .kind-hacker .cover-window,
    .kind-hacker .cover-inverse,
    .kind-hacker .cover-slash,
    .kind-hacker .cover-stamp,
    .effect-hex .cover,
    .effect-slash .cover { position: relative; }
    .effect-hex .cover::before,
    .effect-slash .cover::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
    }
    .effect-hex .cover > *,
    .effect-slash .cover > * { position: relative; z-index: 1; }
    .effect-hex .cover::before {
      background-image: ${hexUrl};
      background-size: 28px 32px;
      opacity: 0.45;
    }
    .effect-slash .cover::before {
      background: repeating-linear-gradient(
        -45deg,
        transparent 0 12px,
        color-mix(in srgb, ${theme.ink} 28%, transparent) 12px 18px
      );
      -webkit-mask-image: linear-gradient(90deg, transparent 0 52%, #000 78%);
      mask-image: linear-gradient(90deg, transparent 0 52%, #000 78%);
    }
    .effect-glitch h1 { text-shadow: 3px 0 ${glow}, -3px 0 ${theme.accent}; }
    .kind-hacker .cover-crt {
      background: ${theme.band};
      color: ${theme.bandInk};
      min-height: 52vh;
      padding: 2.2rem 1.5rem 1.6rem;
      border: 12px solid #2c2824;
      border-radius: 28px;
      box-shadow: inset 0 0 70px color-mix(in srgb, ${theme.accent} 32%, transparent);
    }
    .kind-hacker .cover-crt h1 {
      color: ${theme.bandInk};
      text-shadow: 0 0 14px ${theme.accent};
      letter-spacing: 0.06em;
    }
    .kind-hacker .cover-crt .kicker,
    .kind-hacker .cover-crt .meta th,
    .kind-hacker .cover-crt .meta td { color: ${theme.bandInk}; }
    .kind-hacker .cover-window {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      min-height: 52vh;
      padding: 0 0 1.3rem;
      background: ${theme.band};
      color: ${theme.bandInk};
      border: 3px solid #2a2a2a;
      border-radius: 12px;
      overflow: hidden;
    }
    .kind-hacker .cover-window::after {
      content: "\\25CF   \\25CF   \\25CF      ${ornament}";
      order: -1;
      display: block;
      position: relative;
      z-index: 1;
      background: color-mix(in srgb, ${theme.band} 55%, #000);
      color: ${theme.bandInk};
      font-family: ${MONO};
      font-size: 9pt;
      letter-spacing: 0.12em;
      padding: 0.48rem 0.9rem;
    }
    .kind-hacker .cover-window > * { position: relative; z-index: 1; padding: 0.35rem 1.2rem 0; }
    .kind-hacker .cover-window h1,
    .kind-hacker .cover-window .kicker,
    .kind-hacker .cover-window .meta th,
    .kind-hacker .cover-window .meta td { color: ${theme.bandInk}; }
    .kind-hacker .cover-inverse {
      background: ${theme.band};
      color: ${theme.bandInk};
      min-height: 52vh;
      padding: 2.4rem 1.5rem 1.6rem;
      border-bottom: 8px solid ${theme.accent};
    }
    .kind-hacker .cover-inverse h1,
    .kind-hacker .cover-inverse .kicker,
    .kind-hacker .cover-inverse .meta th,
    .kind-hacker .cover-inverse .meta td { color: ${theme.bandInk}; }
    .kind-hacker .cover-frame {
      min-height: 50vh;
      padding: 2rem 1.4rem 1.4rem;
      border: 4px solid ${theme.accent};
      outline: 2px solid ${theme.accent};
      outline-offset: 7px;
      box-shadow: 0 0 0 1px color-mix(in srgb, ${theme.accent} 50%, transparent), 0 0 28px color-mix(in srgb, ${glow} 55%, transparent);
    }
    .kind-hacker .cover-slash { min-height: 50vh; overflow: hidden; }
    .kind-hacker .cover-slash::after {
      content: "";
      position: absolute;
      top: -18%;
      right: -8%;
      width: 34%;
      height: 140%;
      background: linear-gradient(165deg, ${theme.accent}, ${glow});
      transform: rotate(16deg);
      z-index: 0;
    }
    .kind-hacker .cover-slash > * { position: relative; z-index: 1; max-width: 68%; }
    .kind-hacker .cover-stamp { min-height: 48vh; padding-right: 7.5rem; }
    .kind-hacker .cover-stamp::after {
      content: "${ornament}";
      position: absolute;
      top: 4vh;
      right: 0.4rem;
      z-index: 1;
      border: 4px solid ${theme.accent};
      color: ${theme.accent};
      font-family: ${MONO};
      font-weight: 800;
      letter-spacing: 0.22em;
      font-size: 14pt;
      line-height: 1;
      padding: 0.45rem 0.55rem;
      transform: rotate(12deg);
      background: color-mix(in srgb, ${theme.paper} 82%, transparent);
    }
    .kind-hacker .cover-centered {
      border: 2px dashed ${theme.accent};
      padding: 2rem 1.2rem 1.4rem;
      min-height: 48vh;
    }
    .kind-hacker .cover-centered h1::after {
      content: " \\2588";
      color: ${theme.accent};
    }
    .kind-hacker .cover-split {
      border: 1px solid ${theme.accent};
      border-left: 12px solid ${theme.accent};
      padding: 1.5rem 1.2rem;
      min-height: 46vh;
      background: linear-gradient(180deg, color-mix(in srgb, ${theme.accent} 14%, ${theme.paper}), ${theme.paper} 46%);
    }
    .kind-hacker .cover-ledger {
      background: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent 27px,
        color-mix(in srgb, ${theme.accent} 35%, transparent) 28px
      );
      padding-bottom: 1.2rem;
    }
    /* Base terminal markup inside step text. Per-theme rules restyle these classes. */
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
    .code-bar pre.term,
    .code-pane pre.term,
    .code-crt pre.term,
    .code-alert pre.term,
    .code-window pre.term {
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
      .kind-hacker, .kind-hacker .cover, .kind-hacker .letterhead, .kind-hacker .colophon {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .effect-scanline .cover::before,
      .effect-scanline .letterhead::before,
      .effect-grid .cover::before,
      .effect-grid .letterhead::before,
      .effect-hex .cover::before,
      .effect-slash .cover::before { display: none; }
      .effect-glitch h1,
      .kind-hacker .cover-crt h1 { text-shadow: none; }
      .kind-hacker .cover-crt,
      .kind-hacker .cover-frame,
      .code-crt pre { box-shadow: none; }
      .kind-hacker .cover-slash::after { background: ${theme.accent}; }
      .kind-hacker .cover-split,
      .kind-hacker .cover-ledger { background: none; }
    }
    ${theme.kind === "hacker" ? terminalFlavorCss(theme) : ""}
  `;
}
