import { KERBEROS_SECURITY_URL } from "./brand.ts";
import { pdfFlavorLabel } from "./report-theme-flavor.ts";
import {
  BRAND_CONFIDENTIAL,
  BRAND_KICKER,
  BRAND_NAME,
  headingMarker,
  pdfBodyFont,
  pdfColor,
  pdfHeadingFont,
  resolveTheme,
} from "./report-theme.ts";
import { exportBlocks, figureCaption, figureMap, flagRows, hostKindIndex, hostLabel, hostStarted, hostTitle, httpUrl, normaliseOsid, privescPlaceholder, reachedLabel, reportReferences, scoreCaveat, stepsForExport, type ExamReport, type HostReport, type WalkStep } from "./report-model.ts";
import { parseTermText, termHasMarkup, type TermRun } from "./report-term.ts";

export type JpegShot = { jpeg: Uint8Array; w: number; h: number };

const PAGE_W = 595;
const PAGE_H = 842;
const LEFT = 54;
const RIGHT = 541;
const CONTENT_W = RIGHT - LEFT;
const WIDTHS: Record<string, number> = {
  " ": 278, "!": 278, '"': 355, "#": 556, $: 556, "%": 889, "&": 667, "'": 191,
  "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556, "8": 556, "9": 556,
  ":": 278, ";": 278, "<": 584, "=": 584, ">": 584, "?": 556, "@": 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833,
  N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  "[": 278, "\\": 278, "]": 278, "^": 469, _: 556, "`": 333,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833,
  n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  "{": 334, "|": 260, "}": 334, "~": 584,
};

type Font = "F1" | "F2" | "F3" | "F4";

function normalize(input: string): string {
  const mapped = input
    .replaceAll("\u2014", "-")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201c", '"')
    .replaceAll("\u201d", '"')
    .replaceAll("\u2026", "...")
    .replaceAll("\u00a0", " ");
  let out = "";
  for (const ch of mapped) {
    if ((ch.codePointAt(0) ?? 0) <= 0xff) out += ch;
  }
  return out;
}

function textWidth(text: string, size: number, mono: boolean): number {
  if (mono) return text.length * size * 0.6;
  let width = 0;
  for (const ch of text) width += ((WIDTHS[ch] ?? 500) * size) / 1000;
  return width;
}

function fit(text: string, size: number, max: number): string {
  const full = normalize(text);
  if (max <= 0) return "";
  if (textWidth(full, size, false) <= max) return full;
  const mark = "...";
  let shown = full;
  while (shown.length > 0 && textWidth(shown + mark, size, false) > max) shown = shown.slice(0, -1);
  if (!shown) return textWidth(mark, size, false) <= max ? mark : "";
  return shown + mark;
}

function wrap(text: string, size: number, mono: boolean, max: number): string[] {
  const lines: string[] = [];
  for (const raw of normalize(text).split("\n")) {
    if (!raw.trim()) {
      lines.push("");
      continue;
    }
    let cur = "";
    for (const word of raw.split(/(\s+)/)) {
      if (!word) continue;
      if (textWidth(cur + word, size, mono) <= max) {
        cur += word;
        continue;
      }
      if (cur.trim()) lines.push(cur.replace(/\s+$/, ""));
      const piece = word.replace(/^\s+/, "");
      if (textWidth(piece, size, mono) <= max) {
        cur = piece;
        continue;
      }
      let chunk = "";
      for (const ch of piece) {
        if (textWidth(chunk + ch, size, mono) > max && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      cur = chunk;
    }
    lines.push(cur.replace(/\s+$/, ""));
  }
  return lines.length ? lines : [""];
}

type TermPiece = { text: string; code: boolean };

function wrapTermPieces(pieces: TermPiece[], size: number, max: number): TermPiece[][] {
  const tokens: TermPiece[] = [];
  for (const piece of pieces) {
    for (const part of piece.text.split(/(\s+)/)) {
      if (part) tokens.push({ text: part, code: piece.code });
    }
  }
  const lines: TermPiece[][] = [];
  let line: TermPiece[] = [];
  let width = 0;

  function pushLine() {
    while (line.length) {
      const last = line[line.length - 1];
      const trimmed = last.text.replace(/\s+$/, "");
      if (trimmed === last.text) break;
      if (!trimmed) line.pop();
      else last.text = trimmed;
    }
    lines.push(line);
    line = [];
    width = 0;
  }

  function add(text: string, code: boolean) {
    if (!text) return;
    const last = line[line.length - 1];
    if (last && last.code === code) last.text += text;
    else line.push({ text, code });
    width += textWidth(text, size, true);
  }

  for (const token of tokens) {
    const tokenWidth = textWidth(token.text, size, true);
    if (/^\s+$/.test(token.text)) {
      if (!line.length || width + tokenWidth <= max) {
        if (tokenWidth <= max) add(token.text, token.code);
      }
      continue;
    }
    if (line.length && width + tokenWidth > max) pushLine();
    if (tokenWidth <= max) {
      add(token.text, token.code);
      continue;
    }
    let chunk = "";
    for (const ch of token.text) {
      if (textWidth(chunk + ch, size, true) > max && chunk) {
        add(chunk, token.code);
        pushLine();
        chunk = ch;
      } else chunk += ch;
    }
    if (chunk) add(chunk, token.code);
  }
  if (line.length || !lines.length) pushLine();
  return lines;
}

function layoutTermLines(runs: TermRun[], size: number, max: number): TermPiece[][] {
  const source: TermPiece[][] = [[]];
  function push(text: string, code: boolean) {
    const normalized = normalize(text);
    if (!normalized) return;
    const row = source[source.length - 1];
    const last = row[row.length - 1];
    if (last && last.code === code) last.text += normalized;
    else row.push({ text: normalized, code });
  }
  for (const run of runs) {
    const parts = run.text.split("\n");
    parts.forEach((part, index) => {
      if (index > 0) source.push([]);
      push(part, run.type === "code");
    });
  }
  const lines: TermPiece[][] = [];
  for (const row of source) {
    if (!row.length) lines.push([]);
    else lines.push(...wrapTermPieces(row, size, max));
  }
  return lines.length ? lines : [[]];
}

function reportHasTermLabel(report: ExamReport): boolean {
  for (const host of report.hosts) {
    const phases = [host.enumerationSteps, host.footholdSteps, host.privescSteps];
    for (const steps of phases) {
      for (const step of steps) {
        for (const block of exportBlocks(step)) {
          if (block.kind !== "text") continue;
          const body = block.text.trim();
          if (!body || !termHasMarkup(body)) continue;
          if (parseTermText(body).some((segment) => segment.type === "fence" && segment.info)) return true;
        }
      }
    }
  }
  return false;
}

function pdfString(text: string): string {
  let out = "(";
  for (const ch of normalize(text)) {
    const code = ch.charCodeAt(0);
    if (code === 40 || code === 41 || code === 92) out += `\\${ch}`;
    else if (code < 32 || code > 126) out += `\\${code.toString(8).padStart(3, "0")}`;
    else out += ch;
  }
  return `${out})`;
}

function enc(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

type PageImage = { name: string; jpeg: Uint8Array; w: number; h: number; ref: number };
type PageLink = { url: string; x: number; y: number; w: number; h: number };
type Page = { cmds: string[]; images: PageImage[]; links: PageLink[] };

function validJpeg(shot: JpegShot | undefined): shot is JpegShot {
  return Boolean(
    shot &&
      shot.jpeg &&
      shot.jpeg.length > 4 &&
      shot.jpeg[0] === 0xff &&
      shot.jpeg[1] === 0xd8 &&
      Number.isFinite(shot.w) &&
      Number.isFinite(shot.h) &&
      shot.w > 0 &&
      shot.h > 0,
  );
}

function mixPdf(hex: string, toward: string, towardShare: number): string {
  const parts = (value: string) => {
    const n = Number.parseInt(value.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const from = parts(hex);
  const to = parts(toward);
  return from
    .map((channel, index) => ((channel * (1 - towardShare) + to[index] * towardShare) / 255).toFixed(3))
    .join(" ");
}

export function buildReportPdf(report: ExamReport, shots: Map<string, JpegShot>): Uint8Array {
  const theme = resolveTheme(report.theme);
  const numbers = figureMap(report);
  const ink = pdfColor(theme.ink);
  const muted = pdfColor(theme.muted);
  const accent = pdfColor(theme.accent);
  const paper = pdfColor(theme.paper);
  const band = pdfColor(theme.band);
  const bandInk = pdfColor(theme.bandInk);
  const tableHead = pdfColor(theme.tableHead);
  const tableLine = pdfColor(theme.tableLine);
  const codeBg = pdfColor(theme.codeBg);
  const codeInk = pdfColor(theme.codeInk);
  const link = pdfColor(theme.link);
  const courierBoldIsHeading = pdfHeadingFont(theme) === "Courier-Bold";
  const embedTermBold = !courierBoldIsHeading && reportHasTermLabel(report);
  const accentInk = pdfColor(theme.accentInk);
  const logo = report.logoId ? shots.get(report.logoId) : undefined;
  const logoOk = validJpeg(logo);
  const captionFont: Font = theme.kind === "hacker" ? "F3" : "F1";
  const captionMono = theme.kind === "hacker";
  const pages: Page[] = [];
  let y = 0;

  function decor(target: Page, x: number, bottom: number, w: number, h: number, ground: string) {
    if (w < 12 || h < 12) return;
    const top = bottom + h;
    if (theme.effect === "scanline") {
      const stroke = mixPdf(theme.accent, ground, 0.82);
      const cmds = [`${stroke} RG`, "0.35 w"];
      for (let row = bottom + 6; row < top - 2; row += 6) {
        cmds.push(`${x.toFixed(2)} ${row.toFixed(2)} m ${(x + w).toFixed(2)} ${row.toFixed(2)} l S`);
      }
      target.cmds.push(...cmds);
      return;
    }
    if (theme.effect === "grid" || theme.effect === "hex") {
      const stroke = mixPdf(theme.accent, ground, 0.82);
      const cmds = [`${stroke} RG`, "0.35 w"];
      const step = theme.effect === "hex" ? 24 : 18;
      for (let row = bottom + step; row < top - 2; row += step) {
        cmds.push(`${x.toFixed(2)} ${row.toFixed(2)} m ${(x + w).toFixed(2)} ${row.toFixed(2)} l S`);
      }
      for (let col = x + step; col < x + w - 2; col += step) {
        cmds.push(`${col.toFixed(2)} ${bottom.toFixed(2)} m ${col.toFixed(2)} ${top.toFixed(2)} l S`);
      }
      target.cmds.push(...cmds);
      return;
    }
    if (theme.effect === "slash" && h >= 80) {
      const stroke = mixPdf(theme.ink, ground, 0.72);
      const cmds = [`${stroke} RG`, "0.5 w"];
      for (let i = 1; i <= 4; i += 1) {
        const x1 = x + (w * i) / 5;
        cmds.push(`${x1.toFixed(2)} ${bottom.toFixed(2)} m ${(x1 + h * 0.35).toFixed(2)} ${top.toFixed(2)} l S`);
      }
      target.cmds.push(...cmds);
    }
  }

  function page(): Page {
    const next: Page = { cmds: [], images: [], links: [] };
    pages.push(next);
    const n = pages.length;
    next.cmds.push(`${paper} rg`, `0 0 ${PAGE_W} ${PAGE_H} re f`);
    const headerColor = theme.chrome === "band" ? bandInk : muted;
    if (theme.chrome === "band") {
      next.cmds.push(`${band} rg`, `0 796 ${PAGE_W} 46 re f`);
    }
    decor(next, 0, 798, PAGE_W, 44, theme.chrome === "band" ? theme.band : theme.paper);
    let textX = LEFT;
    if (logoOk && logo) {
      const mark = 14;
      const dw = Math.min(mark, (logo.w * mark) / logo.h);
      const dh = (logo.h * dw) / logo.w;
      next.images.push({ name: "Logo", jpeg: logo.jpeg, w: Math.round(logo.w), h: Math.round(logo.h), ref: 0 });
      next.cmds.push("q", `${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${LEFT} ${(812 - dh).toFixed(2)} cm`, "/Logo Do", "Q");
      textX = LEFT + dw + 6;
    }
    next.cmds.push(`${headerColor} rg`, "BT", "/F2 9 Tf", `1 0 0 1 ${textX} 812 Tm`, `${pdfString(BRAND_NAME)} Tj`, "ET");
    next.links.push({ url: KERBEROS_SECURITY_URL, x: textX, y: 810, w: textWidth(BRAND_NAME, 9, false), h: 12 });
    const id = fit(normaliseOsid(report.osid), 9, 140);
    const idW = textWidth(id, 9, false);
    const idX = Math.max(textX + 120, RIGHT - idW);
    next.cmds.push(`${headerColor} rg`, "BT", "/F1 9 Tf", `1 0 0 1 ${idX.toFixed(2)} 812 Tm`, `${pdfString(id)} Tj`, "ET");
    if (theme.chrome === "line" || theme.chrome === "double") {
      next.cmds.push(`${accent} RG`, "0.8 w", `${LEFT} 804 m ${RIGHT} 804 l S`);
      if (theme.chrome === "double") next.cmds.push(`${LEFT} 801 m ${RIGHT} 801 l S`);
    }
    const pageLabel = `Page ${n}`;
    const pageW = textWidth(pageLabel, 9, false);
    if (theme.chrome === "band") next.cmds.push(`${band} rg`, `0 0 ${PAGE_W} 42 re f`);
    decor(next, 0, 0, PAGE_W, 40, theme.chrome === "band" ? theme.band : theme.paper);
    next.cmds.push(`${headerColor} rg`, "BT", "/F1 8 Tf", `1 0 0 1 ${LEFT} 28 Tm`, `${pdfString(BRAND_CONFIDENTIAL)} Tj`, "ET");
    next.links.push({ url: KERBEROS_SECURITY_URL, x: LEFT, y: 26, w: textWidth(BRAND_NAME, 8, false), h: 11 });
    next.cmds.push(`${headerColor} rg`, "BT", "/F1 8 Tf", `1 0 0 1 ${(RIGHT - pageW).toFixed(2)} 28 Tm`, `${pdfString(pageLabel)} Tj`, "ET");
    if (theme.chrome === "line" || theme.chrome === "double") {
      next.cmds.push(`${accent} RG`, "0.8 w", `${LEFT} 40 m ${RIGHT} 40 l S`);
      if (theme.chrome === "double") next.cmds.push(`${LEFT} 43 m ${RIGHT} 43 l S`);
    }
    next.cmds.push(`${ink} rg`);
    y = theme.chrome === "band" ? 776 : 786;
    return next;
  }

  function cur(): Page {
    return pages[pages.length - 1] ?? page();
  }

  function need(height: number) {
    if (!pages.length || y - height < 52) page();
  }

  function line(text: string, font: Font, size: number, mono: boolean, color = ink) {
    const rows = wrap(text, size, mono, CONTENT_W);
    for (const row of rows) {
      need(size + 4);
      y -= size;
      if (row) {
        cur().cmds.push(`${color} rg`, "BT", `/${font} ${size} Tf`, `1 0 0 1 ${LEFT} ${y.toFixed(2)} Tm`, `${pdfString(row)} Tj`, "ET");
      }
      y -= 4;
    }
  }

  function gap(n: number) {
    y -= n;
  }

  function paragraph(text: string, font: Font, size: number, mono: boolean, leading: number, color = ink) {
    const lines = wrap(text.trim() ? text : "Not recorded.", size, mono, CONTENT_W);
    for (const row of lines) {
      need(leading);
      y -= leading;
      if (row) {
        cur().cmds.push(`${color} rg`, "BT", `/${font} ${size} Tf`, `1 0 0 1 ${LEFT} ${y.toFixed(2)} Tm`, `${pdfString(row)} Tj`, "ET");
      }
    }
  }

  function heading(text: string, size: number, before: number) {
    const prefix = theme.marker !== "plain" && size >= 12 ? headingMarker(theme.marker) : "";
    const shown = `${prefix}${text}`;
    const mono = theme.headingFont === "mono";
    need(before + size + 16);
    gap(before);
    line(shown, "F2", size, mono, size >= 16 ? accent : ink);
    if (size >= 16 && theme.headingRule !== "none") {
      const ruleY = y + 2;
      cur().cmds.push(
        `${accent} RG`,
        theme.headingRule === "double" ? "1.1 w" : "0.6 w",
        `${LEFT} ${ruleY.toFixed(2)} m ${RIGHT} ${ruleY.toFixed(2)} l S`,
      );
      if (theme.headingRule === "double") {
        cur().cmds.push(`${LEFT} ${(ruleY - 3).toFixed(2)} m ${RIGHT} ${(ruleY - 3).toFixed(2)} l S`);
        y -= 4;
      }
    }
  }

  function prose(text: string, empty: string) {
    const body = text.trim() || empty;
    if (!body) return;
    const lines = wrap(body, 9, true, CONTENT_W - 16);
    const glyph = theme.kind === "hacker" ? pdfColor(theme.codeInk) : ink;
    let index = 0;
    while (index < lines.length) {
      if (y - 24 < 52) page();
      const fit = Math.max(1, Math.floor((y - 52 - 12) / 12));
      const slice = lines.slice(index, index + fit);
      const height = slice.length * 12 + 12;
      const top = y;
      const bottom = y - height;
      if (theme.code !== "outline") {
        cur().cmds.push(`${codeBg} rg`, `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re f`);
      }
      if (theme.code === "bar") {
        cur().cmds.push(`${accent} rg`, `${LEFT} ${bottom.toFixed(2)} 3 ${height.toFixed(2)} re f`);
      } else if (theme.code === "alert") {
        cur().cmds.push(`${accent} rg`, `${LEFT} ${bottom.toFixed(2)} 7 ${height.toFixed(2)} re f`);
      } else if (theme.code === "window") {
        cur().cmds.push(`${accent} RG`, "1.3 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
        cur().cmds.push("0.5 w", `${(LEFT + 3).toFixed(2)} ${(bottom + 3).toFixed(2)} ${(CONTENT_W - 6).toFixed(2)} ${(height - 6).toFixed(2)} re S`);
      } else if (theme.code === "crt") {
        cur().cmds.push(`${accent} RG`, "1.6 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
      } else if (theme.code === "pane") {
        cur().cmds.push(`${accent} RG`, "0.6 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
      } else {
        cur().cmds.push(`${tableLine} RG`, "0.4 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
      }
      slice.forEach((row, rowIndex) => {
        if (!row) return;
        const baseline = top - 14 - rowIndex * 12;
        cur().cmds.push(`${glyph} rg`, "BT", "/F3 9 Tf", `1 0 0 1 ${LEFT + 8} ${baseline.toFixed(2)} Tm`, `${pdfString(row)} Tj`, "ET");
      });
      y = bottom - 8;
      index += slice.length;
    }
  }

  function bodyCopy(text: string, empty: string) {
    if (theme.kind !== "hacker") {
      prose(text, empty);
      return;
    }
    const body = text.trim() || empty;
    if (!body) return;
    paragraph(body, "F1", 11, theme.bodyFont === "mono", 15);
  }

  function paintFence(info: string, text: string) {
    const label = info.trim();
    const labelLines = label ? wrap(label, 8, true, CONTENT_W - 16) : [];
    const bodyLines = wrap(text, 9, true, CONTENT_W - 16);
    const rows = [
      ...labelLines.map((line) => ({ text: line, label: true })),
      ...bodyLines.map((line) => ({ text: line, label: false })),
    ];
    if (!rows.length) rows.push({ text: "", label: false });
    let index = 0;
    while (index < rows.length) {
      if (y - 24 < 52) page();
      const fit = Math.max(1, Math.floor((y - 52 - 12) / 12));
      const slice = rows.slice(index, index + fit);
      const height = slice.length * 12 + 12;
      const top = y;
      const bottom = y - height;
      cur().cmds.push(`${codeBg} rg`, `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re f`);
      cur().cmds.push(`${accent} rg`, `${LEFT} ${bottom.toFixed(2)} 3 ${height.toFixed(2)} re f`);
      cur().cmds.push(`${accent} RG`, "0.8 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
      slice.forEach((row, rowIndex) => {
        if (!row.text) return;
        const baseline = top - 14 - rowIndex * 12;
        if (row.label) {
          const font: Font = courierBoldIsHeading ? "F2" : "F4";
          cur().cmds.push(
            `${accent} rg`,
            "BT",
            `/${font} 8 Tf`,
            `1 0 0 1 ${LEFT + 8} ${baseline.toFixed(2)} Tm`,
            `${pdfString(row.text)} Tj`,
            "ET",
          );
        } else {
          cur().cmds.push(
            `${codeInk} rg`,
            "BT",
            "/F3 9 Tf",
            `1 0 0 1 ${LEFT + 8} ${baseline.toFixed(2)} Tm`,
            `${pdfString(row.text)} Tj`,
            "ET",
          );
        }
      });
      y = bottom - 8;
      index += slice.length;
    }
  }

  function paintProseRuns(runs: TermRun[]) {
    const joined = runs.map((run) => run.text).join("");
    if (!joined.trim()) return;
    if (runs.every((run) => run.type === "text")) {
      prose(joined, "");
      return;
    }
    const lines = layoutTermLines(runs, 9, CONTENT_W - 16);
    const inlineBg = mixPdf(theme.codeBg, theme.accent, 0.18);
    let index = 0;
    while (index < lines.length) {
      if (y - 24 < 52) page();
      const fit = Math.max(1, Math.floor((y - 52 - 12) / 12));
      const slice = lines.slice(index, index + fit);
      const height = slice.length * 12 + 12;
      const top = y;
      const bottom = y - height;
      if (theme.code !== "outline") {
        cur().cmds.push(`${codeBg} rg`, `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re f`);
      }
      if (theme.code === "bar") {
        cur().cmds.push(`${accent} rg`, `${LEFT} ${bottom.toFixed(2)} 3 ${height.toFixed(2)} re f`);
      } else {
        cur().cmds.push(`${tableLine} RG`, "0.4 w", `${LEFT} ${bottom.toFixed(2)} ${CONTENT_W} ${height.toFixed(2)} re S`);
      }
      slice.forEach((pieces, rowIndex) => {
        if (!pieces.length) return;
        const baseline = top - 14 - rowIndex * 12;
        let cursor = LEFT + 8;
        for (const piece of pieces) {
          if (!piece.text) continue;
          const width = textWidth(piece.text, 9, true);
          if (piece.code) {
            cur().cmds.push(
              `${inlineBg} rg`,
              `${cursor.toFixed(2)} ${(baseline - 2).toFixed(2)} ${Math.max(width, 1).toFixed(2)} 11 re f`,
            );
          }
          cur().cmds.push(
            `${piece.code ? codeInk : ink} rg`,
            "BT",
            "/F3 9 Tf",
            `1 0 0 1 ${cursor.toFixed(2)} ${baseline.toFixed(2)} Tm`,
            `${pdfString(piece.text)} Tj`,
            "ET",
          );
          cursor += width;
        }
      });
      y = bottom - 8;
      index += slice.length;
    }
  }

  function paintText(text: string) {
    const body = text.trim();
    if (!body) return;
    if (!termHasMarkup(body)) {
      prose(body, "");
      return;
    }
    for (const segment of parseTermText(body)) {
      if (segment.type === "fence") paintFence(segment.info, segment.text);
      else paintProseRuns(segment.runs);
    }
  }

  function meta(label: string, value: string) {
    const onSlab = theme.cover === "band" || theme.cover === "crt" || theme.cover === "inverse" || theme.cover === "window";
    const color = onSlab ? bandInk : ink;
    const rows = wrap(value.trim() || "Not recorded", 11, false, CONTENT_W - 110);
    for (let i = 0; i < rows.length; i += 1) {
      need(16);
      y -= 14;
      if (i === 0) {
        cur().cmds.push(`${color} rg`, "BT", "/F2 11 Tf", `1 0 0 1 ${LEFT} ${y.toFixed(2)} Tm`, `${pdfString(label)} Tj`, "ET");
      }
      cur().cmds.push(`${color} rg`, "BT", "/F1 11 Tf", `1 0 0 1 ${LEFT + 110} ${y.toFixed(2)} Tm`, `${pdfString(rows[i])} Tj`, "ET");
    }
  }

  function wrapTable(header: string[], rows: string[][], cols: number[]) {
    function paint(cells: string[], headerRow: boolean, rowIndex: number) {
      const wrapped = cells.map((cell, index) =>
        wrap(cell, 8, theme.table === "ascii", Math.max(8, cols[index] - 8)),
      );
      const lines = Math.max(1, ...wrapped.map((item) => item.length));
      const rowH = lines * 11 + 8;
      need(rowH + 2);
      y -= rowH;
      const neon = theme.table === "band" || theme.table === "neon";
      const headerFill = neon ? accent : tableHead;
      const headerInk = neon ? accentInk : ink;
      if (theme.table === "zebra" && !headerRow && rowIndex % 2 === 1) {
        cur().cmds.push(`${tableHead} rg`, `${LEFT} ${y.toFixed(2)} ${CONTENT_W} ${rowH.toFixed(2)} re f`);
      }
      if (headerRow || theme.table !== "open") {
        if (headerRow) {
          cur().cmds.push(`${headerFill} rg`, `${LEFT} ${y.toFixed(2)} ${CONTENT_W} ${rowH.toFixed(2)} re f`);
        }
      }
      const heavy = theme.table === "ascii" ? "1.1 w" : "0.4 w";
      if (theme.table === "open") {
        cur().cmds.push(`${tableLine} RG`, "0.4 w", `${LEFT} ${y.toFixed(2)} m ${RIGHT} ${y.toFixed(2)} l S`);
      } else {
        cur().cmds.push(
          `${theme.table === "ascii" ? ink : tableLine} RG`,
          heavy,
          `${LEFT} ${y.toFixed(2)} ${CONTENT_W} ${rowH.toFixed(2)} re S`,
        );
        let edge = LEFT;
        for (const width of cols.slice(0, -1)) {
          edge += width;
          cur().cmds.push(`${edge.toFixed(2)} ${y.toFixed(2)} m ${edge.toFixed(2)} ${(y + rowH).toFixed(2)} l S`);
        }
      }
      let x = LEFT;
      wrapped.forEach((cellLines, index) => {
        cellLines.forEach((row, lineIndex) => {
          if (!row) return;
          const baseline = y + rowH - 12 - lineIndex * 11;
          const font: Font = theme.table === "ascii" ? "F3" : headerRow ? "F2" : "F1";
          cur().cmds.push(
            `${headerRow ? headerInk : ink} rg`,
            "BT",
            `/${font} 8 Tf`,
            `1 0 0 1 ${(x + 3).toFixed(2)} ${baseline.toFixed(2)} Tm`,
            `${pdfString(row)} Tj`,
            "ET",
          );
        });
        x += cols[index];
      });
    }
    paint(header, true, 0);
    rows.forEach((row, index) => paint(row, false, index));
    gap(8);
  }

  function linkLine(title: string, rawUrl: string) {
    const safe = httpUrl(rawUrl);
    const label = title.trim();
    if (label) paragraph(label, "F1", 11, false, 14);
    const shown = safe ?? rawUrl.trim();
    if (!shown) return;
    const lines = wrap(shown, 10, false, CONTENT_W);
    for (const row of lines) {
      need(14);
      y -= 12;
      const width = Math.min(CONTENT_W, textWidth(row, 10, false));
      if (safe) cur().links.push({ url: safe, x: LEFT, y: y - 2, w: Math.max(8, width), h: 12 });
      cur().cmds.push(
        safe ? `${link} rg` : `${ink} rg`,
        "BT",
        "/F1 10 Tf",
        `1 0 0 1 ${LEFT} ${y.toFixed(2)} Tm`,
        `${pdfString(row)} Tj`,
        "ET",
      );
      if (safe && width > 0) {
        cur().cmds.push(
          `${link} RG`,
          "0.6 w",
          `${LEFT} ${(y - 1).toFixed(2)} m ${(LEFT + width).toFixed(2)} ${(y - 1).toFixed(2)} l S`,
        );
      }
      y -= 3;
    }
    gap(4);
  }

  function image(shot: JpegShot, caption: string, figure: number) {
    const label = figureCaption(figure, caption);
    if (!validJpeg(shot)) {
      missingFigure(caption, figure);
      return;
    }
    const iw = Math.max(1, Math.round(shot.w));
    const ih = Math.max(1, Math.round(shot.h));
    let dw = CONTENT_W;
    let dh = (ih * dw) / iw;
    if (!Number.isFinite(dh) || dh <= 0) {
      missingFigure(caption, figure);
      return;
    }
    const captionRows = wrap(label, 9, captionMono, CONTENT_W);
    const kept = Math.min(8, Math.max(1, captionRows.length));
    const captionH = 4 + kept * 13 + 6;
    const maxH = Math.min(360, Math.max(120, 734 - captionH));
    if (dh > maxH) {
      dh = maxH;
      dw = (iw * dh) / ih;
    }
    if (y - (dh + captionH) < 52) page();
    const room = y - 52 - captionH;
    if (room > 40 && dh > room) {
      dh = room;
      dw = Math.min(CONTENT_W, (iw * dh) / ih);
    }
    y -= dh;
    const name = `Im${figure}`;
    const x = LEFT + Math.max(0, (CONTENT_W - dw) / 2);
    cur().images.push({ name, jpeg: shot.jpeg, w: iw, h: ih, ref: 0 });
    cur().cmds.push("q", `${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm`, `/${name} Do`, "Q");
    const rows = wrap(label, 9, captionMono, CONTENT_W);
    gap(4);
    if (theme.caption === "rule") {
      cur().cmds.push(`${accent} rg`, `${LEFT} ${(y - 2).toFixed(2)} 2 12 re f`);
    }
    if (theme.caption === "dots") {
      cur().cmds.push(`${accent} RG`, "[1 1.6] 0 d", "0.8 w", `${LEFT} ${(y - 1).toFixed(2)} m ${RIGHT} ${(y - 1).toFixed(2)} l S`, "[] 0 d");
    }
    for (const row of rows.slice(0, 8)) {
      y -= 9;
      if (row) {
        const inset = theme.caption === "rule" ? LEFT + 8 : LEFT;
        cur().cmds.push(`${muted} rg`, "BT", `/${captionFont} 9 Tf`, `1 0 0 1 ${inset} ${y.toFixed(2)} Tm`, `${pdfString(row)} Tj`, "ET");
      }
      y -= 4;
    }
    gap(6);
    for (const row of rows.slice(8)) line(row, captionFont, 9, captionMono, muted);
  }

  function missingFigure(caption: string, figure: number) {
    line(figureCaption(figure, caption, true), captionFont, 9, captionMono, muted);
    gap(6);
  }

  function shotLine(id: string, caption: string) {
    const figure = numbers.get(id) ?? 0;
    const file = shots.get(id);
    if (!file) {
      missingFigure(caption, figure);
      return;
    }
    image(file, caption, figure);
  }

  function phase(numberTitle: string, intro: string, steps: WalkStep[], empty: string) {
    heading(numberTitle, 12, 8);
    const visible = stepsForExport(steps);
    if (intro.trim()) bodyCopy(intro, "");
    else if (!visible.length) bodyCopy("", empty);
    visible.forEach((step, index) => {
      heading(`Step ${index + 1}`, 11, 6);
      for (const block of exportBlocks(step)) {
        if (block.kind === "text") paintText(block.text);
        else if (block.kind === "code") {
          const head = [block.label.trim(), block.language.trim()].filter(Boolean).join(" · ");
          if (head) line(head, theme.kind === "hacker" ? "F3" : "F1", 9, theme.kind === "hacker", theme.kind === "hacker" ? muted : "0.25 0.25 0.25");
          if (block.code.trim()) prose(block.code, "");
        } else if (block.kind === "shot") shotLine(block.shotId, block.caption);
        else linkLine(block.title, block.url);
      }
    });
  }

  function hostBlock(host: HostReport, number: string) {
    const index = hostKindIndex(report.hosts, host);
    heading(`${number} ${hostTitle(host, index)}`, 13, 12);
    paragraph(`Reached: ${reachedLabel(host)}.`, "F1", 11, theme.bodyFont === "mono", 14);
    phase(`${number}.1 Service enumeration`, host.enumeration, host.enumerationSteps, "Not recorded.");
    heading(`${number}.2 Vulnerability`, 12, 8);
    bodyCopy(
      [host.vulnName.trim() && `Name: ${host.vulnName.trim()}`, host.severity.trim() && `Severity: ${host.severity.trim()}`, host.vulnExplanation.trim()].filter(Boolean).join("\n"),
      "Not recorded.",
    );
    phase(`${number}.3 Initial access`, host.foothold, host.footholdSteps, "Not recorded.");
    phase(`${number}.4 Privilege escalation`, host.privesc, host.privescSteps, privescPlaceholder(host));
    heading(`${number}.5 Exploit code`, 12, 8);
    prose(
      [host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`, host.exploitCode.trim() && `Modified code:\n${host.exploitCode.trim()}`, host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`].filter(Boolean).join("\n\n"),
      "Not recorded.",
    );
    heading(`${number}.6 Fix`, 12, 8);
    bodyCopy(host.fix, "Not recorded.");
    heading(`${number}.7 Proof`, 12, 8);
    paragraph(`local.txt: ${host.localFlag.trim() || "Not obtained."}`, "F1", 11, false, 14);
    paragraph(`proof.txt: ${host.proofFlag.trim() || "Not obtained."}`, "F1", 11, false, 14);
    if (host.shots.length) {
      heading("Proof and other evidence", 11, 6);
      for (const shot of host.shots) shotLine(shot.id, shot.caption);
    }
  }

  function coverLine(text: string, font: Font, size: number, color: string, center: boolean, linkUrl?: string) {
    const shown = normalize(text);
    const mono = font === "F3" || (font === "F2" && theme.headingFont === "mono");
    const width = textWidth(shown, size, mono);
    const x = center ? LEFT + Math.max(0, (CONTENT_W - width) / 2) : LEFT;
    need(size + 8);
    y -= size;
    cur().cmds.push(`${color} rg`, "BT", `/${font} ${size} Tf`, `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`, `${pdfString(shown)} Tj`, "ET");
    if (linkUrl) cur().links.push({ url: linkUrl, x, y: y - 2, w: Math.max(8, width), h: size + 3 });
    y -= 6;
  }

  function coverLogo() {
    if (!logoOk || !logo) return;
    let dw = 120;
    let dh = (logo.h * dw) / logo.w;
    if (dh > 48) {
      dh = 48;
      dw = (logo.w * dh) / logo.h;
    }
    const center = theme.cover === "centered";
    const x = center ? LEFT + Math.max(0, (CONTENT_W - dw) / 2) : LEFT;
    if (y - dh < 52) return;
    y -= dh;
    if (!cur().images.some((item) => item.name === "Logo")) {
      cur().images.push({
        name: "Logo",
        jpeg: logo.jpeg,
        w: Math.round(logo.w),
        h: Math.round(logo.h),
        ref: 0,
      });
    }
    cur().cmds.push("q", `${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm`, "/Logo Do", "Q");
    y -= 10;
  }

  page();
  gap(theme.cover === "ledger" ? 36 : 48);
  if (theme.cover === "band") {
    const top = y + 18;
    const height = 300;
    const bottom = top - height;
    cur().cmds.push(`${band} rg`, `${LEFT - 12} ${bottom.toFixed(2)} ${CONTENT_W + 24} ${height} re f`);
    decor(cur(), LEFT - 12, bottom, CONTENT_W + 24, height, theme.band);
  } else if (theme.cover === "crt" || theme.cover === "inverse" || theme.cover === "window") {
    const height = theme.cover === "inverse" ? 280 : 320;
    const top = y + 18;
    const bottom = top - height;
    cur().cmds.push(`${band} rg`, `${LEFT - 12} ${bottom.toFixed(2)} ${CONTENT_W + 24} ${height} re f`);
    if (theme.cover === "crt") {
      cur().cmds.push("0.173 0.157 0.141 RG", "6 w", `${LEFT - 12} ${bottom.toFixed(2)} ${CONTENT_W + 24} ${height} re S`);
    }
    if (theme.cover === "window") {
      const barBottom = top - 16;
      cur().cmds.push(`0.145 0.145 0.145 rg`, `${LEFT - 12} ${barBottom.toFixed(2)} ${CONTENT_W + 24} 16 re f`);
      const label = (theme.ornament || "tty").replace(/[^\x20-\x7e]/g, "");
      cur().cmds.push(`${bandInk} rg`, "BT", "/F3 8 Tf", `1 0 0 1 ${LEFT.toFixed(2)} ${(barBottom + 4).toFixed(2)} Tm`, `${pdfString(`o  o  o   ${label}`)} Tj`, "ET");
      y -= 18;
    }
    if (theme.effect === "scanline" || theme.effect === "grid" || theme.effect === "hex" || theme.effect === "slash") {
      decor(cur(), LEFT - 12, bottom, CONTENT_W + 24, height, theme.band);
    }
    if (theme.cover === "inverse") {
      cur().cmds.push(`${accent} rg`, `${LEFT - 12} ${bottom.toFixed(2)} ${CONTENT_W + 24} 6 re f`);
    }
  } else if (theme.effect === "scanline" || theme.effect === "grid" || theme.effect === "hex" || theme.effect === "slash") {
    const height = 170;
    decor(cur(), LEFT, y - height, CONTENT_W, height, theme.paper);
  }
  if (theme.cover === "rule") {
    cur().cmds.push(`${accent} rg`, `${LEFT - 10} ${(y - 150).toFixed(2)} 3 158 re f`);
  }
  if (theme.cover === "ledger") {
    cur().cmds.push(`${accent} RG`, "1.2 w", `${LEFT} ${y.toFixed(2)} m ${RIGHT} ${y.toFixed(2)} l S`);
    cur().cmds.push(`${LEFT} ${(y - 3).toFixed(2)} m ${RIGHT} ${(y - 3).toFixed(2)} l S`);
    y -= 16;
  }
  if (theme.cover === "frame") {
    cur().cmds.push(`${accent} RG`, "2 w", `${LEFT - 6} ${(y - 230).toFixed(2)} ${CONTENT_W + 12} 246 re S`);
    cur().cmds.push("0.7 w", `${LEFT - 12} ${(y - 236).toFixed(2)} ${CONTENT_W + 24} 258 re S`);
  }
  if (theme.cover === "slash") {
    const top = y + 12;
    const bottom = y - 210;
    cur().cmds.push(`${accent} rg`, `${RIGHT.toFixed(2)} ${top.toFixed(2)} m ${RIGHT.toFixed(2)} ${bottom.toFixed(2)} l ${(RIGHT - 86).toFixed(2)} ${top.toFixed(2)} l f`);
  }
  if (theme.cover === "stamp") {
    const label = (theme.ornament || "OSCP").replace(/[^\x20-\x7e]/g, "");
    cur().cmds.push(`${accent} RG`, "1.5 w", `${(RIGHT - 72).toFixed(2)} ${(y - 6).toFixed(2)} 70 20 re S`);
    cur().cmds.push(`${accent} rg`, "BT", "/F3 10 Tf", `1 0 0 1 ${(RIGHT - 64).toFixed(2)} ${(y - 1).toFixed(2)} Tm`, `${pdfString(label)} Tj`, "ET");
  }
  coverLogo();
  if (theme.kind === "hacker") {
    const tag = pdfFlavorLabel(theme.id);
    cur().cmds.push(`${band} rg`, `${LEFT.toFixed(2)} ${(y - 2).toFixed(2)} 78 13 re f`);
    cur().cmds.push(`${bandInk} rg`, "BT", "/F3 8 Tf", `1 0 0 1 ${(LEFT + 5).toFixed(2)} ${(y + 1).toFixed(2)} Tm`, `${pdfString(tag)} Tj`, "ET");
    y -= 18;
  }
  const onSlab = theme.cover === "band" || theme.cover === "crt" || theme.cover === "inverse" || theme.cover === "window";
  const coverInk = onSlab ? bandInk : ink;
  const coverMuted = onSlab ? bandInk : muted;
  const centered = theme.cover === "centered";
  coverLine(BRAND_KICKER, theme.headingFont === "mono" ? "F3" : "F1", 11, coverMuted, centered, KERBEROS_SECURITY_URL);
  coverLine("OSCP Exam Report", "F2", 22, coverInk, centered);
  gap(10);
  meta("Student", report.name);
  meta("OSID", normaliseOsid(report.osid));
  meta("Email", report.email);
  meta("Exam date", report.examDate);
  meta("Report date", report.reportDate);

  page();
  const started = report.hosts.filter(hostStarted);
  const flags = flagRows(report);
  if (flags.length) {
    heading("Flags", 16, 4);
    wrapTable(
      ["Host", "IP", "Type", "local.txt", "proof.txt"],
      flags.map((row) => [row.host, row.ip, row.type, row.local, row.proof]),
      [96, 78, 78, 117, 118],
    );
  }
  heading("1. Introduction", 16, flags.length ? 10 : 4);
  bodyCopy(report.intro, "Not recorded.");
  heading("2. High-level summary", 16, 14);
  bodyCopy(report.summary, "Not recorded.");
  heading("3. Recommendations", 16, 14);
  bodyCopy(report.recommendations, started.some((host) => host.fix.trim()) ? "" : "Not recorded.");
  for (const host of started) {
    if (!host.fix.trim()) continue;
    const index = hostKindIndex(report.hosts, host);
    paragraph(`${hostLabel(host, index)} - ${host.fix.trim()}`, "F1", 11, theme.bodyFont === "mono", 14);
  }

  heading("4. Methodologies", 16, 14);
  bodyCopy(report.methodologies, "Not recorded.");

  heading("5. Independent challenges", 16, 14);
  const stand = started.filter((host) => host.kind === "standalone");
  if (!stand.length) bodyCopy("", "No standalone host is included.");
  stand.forEach((host, index) => hostBlock(host, `5.${index + 1}`));

  heading("6. Active Directory", 16, 14);
  heading("6.1 Domain", 12, 8);
  const domainText = [report.domain.trim() && `Domain: ${report.domain.trim()}`, report.adUser.trim() && `Starting credential: ${report.adUser.trim()}`, report.adNarrative.trim()]
    .filter(Boolean)
    .join("\n");
  bodyCopy(domainText, "Not recorded.");
  const ad = started.filter((host) => host.kind === "ad");
  if (!ad.length) bodyCopy("", "No Active Directory host is included.");
  ad.forEach((host, index) => hostBlock(host, `6.${index + 2}`));

  heading("7. Appendix: proof of concept code", 16, 14);
  const poc = started
    .flatMap((host) => {
      if (!host.exploitCode.trim() && !host.exploitUrl.trim()) return [];
      const index = hostKindIndex(report.hosts, host);
      return [[hostLabel(host, index), [host.exploitUrl.trim() && `Original: ${host.exploitUrl.trim()}`, host.exploitCode.trim(), host.exploitChanges.trim() && `Changes: ${host.exploitChanges.trim()}`].filter(Boolean).join("\n\n")].join("\n")];
    })
    .concat(report.pocAppendix.trim() ? [report.pocAppendix.trim()] : [])
    .join("\n\n");
  prose(poc, "Not recorded.");

  heading("8. Scoring note", 16, 14);
  bodyCopy(report.rawPoints, "Not recorded.");
  paragraph(scoreCaveat(report.examDate), "F1", 11, theme.bodyFont === "mono", 14);
  const refs = reportReferences(report);
  if (refs.length) {
    heading("9. References", 16, 14);
    for (const ref of refs) {
      paragraph(ref.host, "F2", 11, false, 14);
      linkLine(ref.title, ref.url);
    }
  }

  const fonts = [
    enc(`<< /Type /Font /Subtype /Type1 /BaseFont /${pdfBodyFont(theme)} /Encoding /WinAnsiEncoding >>`),
    enc(`<< /Type /Font /Subtype /Type1 /BaseFont /${pdfHeadingFont(theme)} /Encoding /WinAnsiEncoding >>`),
    enc("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"),
  ];
  if (embedTermBold) {
    fonts.push(enc("<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"));
  }
  const fontRes = `/F1 3 0 R /F2 4 0 R /F3 5 0 R${embedTermBold ? " /F4 6 0 R" : ""}`;
  const firstPageObj = 3 + fonts.length;
  const pageObjs: Uint8Array[] = [];
  const contentObjs: Uint8Array[] = [];
  const imageObjs: Uint8Array[] = [];
  let nextId = firstPageObj + pages.length * 2;
  for (const item of pages) {
    for (const image of item.images) {
      image.ref = nextId;
      nextId += 1;
      const header = enc(`<< /Type /XObject /Subtype /Image /Width ${image.w} /Height ${image.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>\nstream\n`);
      const footer = enc("\nendstream");
      imageObjs.push(concat([header, image.jpeg, footer]));
    }
  }
  pages.forEach((item, index) => {
    const contentId = firstPageObj + 1 + index * 2;
    const xobjects = item.images.map((image) => `/${image.name} ${image.ref} 0 R`).join(" ");
    const annots = item.links
      .map(
        (link) =>
          `<< /Type /Annot /Subtype /Link /Rect [${link.x.toFixed(2)} ${link.y.toFixed(2)} ${(link.x + link.w).toFixed(2)} ${(link.y + link.h).toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI ${pdfString(link.url)} >> >>`,
      )
      .join(" ");
    const dict = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << ${fontRes} >> /XObject << ${xobjects} >> >> ${annots ? `/Annots [${annots}] ` : ""}/Contents ${contentId} 0 R >>`;
    pageObjs.push(enc(dict));
    const stream = item.cmds.join("\n");
    const streamBytes = enc(stream);
    contentObjs.push(concat([enc(`<< /Length ${streamBytes.length} >>\nstream\n`), streamBytes, enc("\nendstream")]));
  });

  const kids = pages.map((_, index) => `${firstPageObj + index * 2} 0 R`).join(" ");
  const objects: Uint8Array[] = [
    enc("<< /Type /Catalog /Pages 2 0 R >>"),
    enc(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`),
    ...fonts,
  ];
  pages.forEach((_, index) => {
    objects.push(pageObjs[index], contentObjs[index]);
  });
  objects.push(...imageObjs);

  const header = enc("%PDF-1.4\n");
  const chunks: Uint8Array[] = [header];
  const offsets = [0];
  let pos = header.length;
  objects.forEach((obj, index) => {
    offsets.push(pos);
    const lead = enc(`${index + 1} 0 obj\n`);
    const tail = enc("\nendobj\n");
    chunks.push(lead, obj, tail);
    pos += lead.length + obj.length + tail.length;
  });
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) xref += `${offsets[i].toString().padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF`;
  chunks.push(enc(xref));
  return concat(chunks);
}
