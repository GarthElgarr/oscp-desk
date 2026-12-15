import type { ReportTheme } from "./report-theme.ts";

const MONO = 'Consolas, "Courier New", monospace';

const PDF_LABEL: Record<string, string> = {
  "matrix-phosphor": "MATRIX",
  "amber-crt": "CRT",
  "phosphor-mono": "ASCII",
  "neon-circuit": "NEON",
  "redline-hex": "HEXDUMP",
  "ice-terminal": "RADAR",
  "violet-wire": "GLITCH",
  "copper-trace": "TRACE",
  "emerald-shell": "TTY",
  "cobalt-prompt": "BIOS",
  "lime-console": "ARCADE",
  "magenta-ops": "WANTED",
  "carbon-terminal": "SECRET",
  "aurora-grid": "AURORA",
  "signal-orange": "HAZARD",
  "console-strict": "PHRACK",
};

export function pdfFlavorLabel(id: string): string {
  return PDF_LABEL[id] ?? "TERM";
}

function cssPre(text: string): string {
  return text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\A ");
}

function svgUrl(svg: string): string {
  return `url("data:image/svg+xml,${svg.replaceAll("#", "%23").replaceAll(" ", "%20")}")`;
}

function matrixRain(): string {
  const glyphs = "01ABCDEF";
  let body = "";
  for (let col = 0; col < 10; col += 1) {
    for (let row = 0; row < 24; row += 1) {
      const ch = glyphs[(col * 5 + row * 3) % glyphs.length];
      const opacity = (0.2 + ((row + col) % 5) * 0.16).toFixed(2);
      body += `<text x='${col * 14}' y='${14 + row * 15}' fill='%235dff8a' fill-opacity='${opacity}' font-family='monospace' font-size='13'>${ch}</text>`;
    }
  }
  return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='140' height='360'>${body}</svg>`);
}

const ASCII_BANNER = cssPre(`#   # #### ####  ####  #### ####  ###  ###
#  #  #    #   # #   # #    #   # #  # #  #
###   ###  ####  ####  ###  ####  #  #  #
#  #  #    #  #  #  #  #    #  #  #     #
#   # #### #   # ####  #### #   # ### ###
                 SECURITY`);

const HEX_DUMP = cssPre(`0000  4b 65 72 62  Kerb
0004  65 72 6f 73  eros
0008  20 53 65 63   Sec
000c  75 72 69 74  urit
0010  79 00 0a 3e  y..>
0014  20 69 64 0a   id.
0018  77 68 6f 61  whoa
001c  6d 69 0a 00  mi..`);

function chip(theme: ReportTheme, extra: string): string {
  return `
    /* ${theme.id} command chrome */
    .kind-hacker code.inline-code { font-family: ${MONO}; ${extra} }
    .kind-hacker pre.term { font-family: ${MONO}; ${extra} }
    .kind-hacker pre.term .term-label {
      font-family: ${MONO};
      color: inherit;
      background: transparent;
      border: 0;
      box-shadow: none;
      text-shadow: none;
      letter-spacing: 0.08em;
      font-weight: 650;
    }
  `;
}

function flavor(theme: ReportTheme): string {
  const ink = theme.ink;
  const accent = theme.accent;
  const paper = theme.paper;
  const band = theme.band;
  const bandInk = theme.bandInk;
  const codeBg = theme.codeBg;
  const codeInk = theme.codeInk;
  switch (theme.id) {
    case "matrix-phosphor":
      return `
        /* flavor-matrix-phosphor matrix-rain */
        .kind-hacker .cover-crt {
          background-color: ${band};
          background-image: ${matrixRain()};
          background-size: 140px 360px;
          animation: matrix-rain 7s linear infinite;
        }
        .cover > :not(.flavor) {
          background: color-mix(in srgb, ${band} 92%, black);
          box-shadow: 0 0 18px color-mix(in srgb, ${accent} 35%, transparent);
          padding: 0.35rem 0.7rem;
        }
        .cover h1 { text-shadow: 0 0 8px ${accent}, 0 0 22px ${accent}; }
        h2 { text-shadow: 0 0 8px color-mix(in srgb, ${accent} 70%, transparent); }
        @keyframes matrix-rain { to { background-position: 0 360px; } }
        ${chip(theme, `background: ${codeBg}; color: ${codeInk}; border: 1px solid ${accent}; box-shadow: 0 0 10px color-mix(in srgb, ${accent} 55%, transparent);`)}
      `;
    case "amber-crt":
      return `
        /* flavor-amber-crt crt-vignette */
        .kind-hacker .cover-window {
          border-radius: 64px 64px 48px 48px / 22px 22px 28px 28px;
          box-shadow:
            inset 0 0 90px rgba(0, 0, 0, 0.72),
            inset 0 0 16px ${accent},
            0 0 28px color-mix(in srgb, ${accent} 45%, transparent);
        }
        .flavor {
          z-index: 2;
          background: radial-gradient(ellipse at center, transparent 52%, rgba(0, 0, 0, 0.62) 100%);
        }
        .cover h1, .cover .kicker {
          text-shadow: 0 0 6px ${codeInk}, 0 0 16px ${accent};
        }
        h2 { text-shadow: 0 0 8px color-mix(in srgb, ${accent} 80%, transparent); }
        ${chip(theme, `background: ${codeBg}; color: ${codeInk}; border: 3px solid ${accent}; border-radius: 12px; box-shadow: inset 0 0 16px color-mix(in srgb, ${accent} 40%, transparent);`)}
      `;
    case "phosphor-mono":
      return `
        /* flavor-phosphor-mono ascii-banner */
        .kind-hacker .flavor {
          position: relative;
          inset: auto;
          overflow: visible;
          height: auto;
          z-index: 1;
          margin: 0 0 0.8rem;
          color: ${accent};
          font-family: ${MONO};
          width: max-content;
          max-width: 100%;
          margin-left: auto;
          margin-right: auto;
          font-size: 10.5pt;
          line-height: 1.05;
          letter-spacing: 0;
          white-space: pre;
          text-align: left;
        }
        .flavor::before { content: "${ASCII_BANNER}"; display: block; text-align: left; }
        .cover-centered { border-style: solid; }
        h2 { letter-spacing: 0.12em; }
        ${chip(theme, `background: transparent; color: ${ink}; border: 0; border-bottom: 1px dashed ${accent}; border-radius: 0; padding: 0 0.15em;`)}
      `;
    case "neon-circuit":
      return `
        /* flavor-neon-circuit neon-frame */
        .kind-hacker .cover-frame {
          box-shadow:
            0 0 0 2px #22d3ee,
            0 0 0 7px ${paper},
            0 0 0 9px ${accent},
            0 0 22px ${accent},
            0 0 42px #22d3ee;
        }
        .flavor {
          background:
            linear-gradient(#22d3ee, #22d3ee) 8% 18% / 28% 2px no-repeat,
            linear-gradient(#22d3ee, #22d3ee) 36% 18% / 2px 46% no-repeat,
            linear-gradient(${accent}, ${accent}) 70% 30% / 22% 2px no-repeat,
            linear-gradient(${accent}, ${accent}) 70% 30% / 2px 40% no-repeat,
            radial-gradient(circle, #22d3ee 3px, transparent 4px) 8% 18% / 12px 12px no-repeat,
            radial-gradient(circle, ${accent} 3px, transparent 4px) 36% 64% / 12px 12px no-repeat,
            radial-gradient(circle, #22d3ee 3px, transparent 4px) 92% 70% / 12px 12px no-repeat;
          opacity: 0.85;
        }
        .cover > :not(.flavor) {
          background: color-mix(in srgb, ${paper} 88%, transparent);
          padding: 0.3rem 0.55rem;
        }
        h2 { text-shadow: 0 0 10px ${accent}; }
        ${chip(theme, `background: ${codeBg}; color: ${codeInk}; border: 1px solid #22d3ee; box-shadow: 0 0 10px ${accent};`)}
      `;
    case "redline-hex":
      return `
        /* flavor-redline-hex hex-dump */
        .kind-hacker.flavor-redline-hex .cover > .flavor { max-width: none; width: auto; inset: 0; }
        .kind-hacker.flavor-redline-hex .cover > :not(.flavor) { margin-left: 8.6rem; max-width: calc(100% - 9rem); }
        .kind-hacker .flavor { z-index: 2; overflow: visible; }
        .flavor::before {
          content: "${HEX_DUMP}";
          position: absolute;
          top: 0;
          bottom: 0;
          left: 0;
          width: 7.4rem;
          padding: 0.8rem 0.35rem;
          background: #2a0c10;
          color: #ffd0d0;
          font-family: ${MONO};
          font-size: 8pt;
          line-height: 1.45;
          white-space: pre;
        }
        h2 { border-left: 8px solid ${accent}; padding-left: 0.45rem; }
        ${chip(theme, `background: ${paper}; color: ${ink}; border: 0; border-left: 4px solid ${accent}; border-radius: 0;`)}
      `;
    case "ice-terminal":
      return `
        /* flavor-ice-terminal radar-sweep */
        .kind-hacker .flavor { z-index: 2; }
        .flavor::before {
          content: "";
          position: absolute;
          width: 280px;
          height: 280px;
          right: 4%;
          top: 6%;
          border-radius: 50%;
          border: 4px solid #0e7490;
          background:
            radial-gradient(circle, transparent 0 58%, rgba(14, 116, 144, 0.35) 59% 100%),
            repeating-radial-gradient(circle, transparent 0 34px, rgba(14, 116, 144, 0.7) 35px 37px),
            conic-gradient(from 0deg, transparent 0 300deg, rgba(14, 116, 144, 0.72) 360deg);
          animation: radar-sweep 4.5s linear infinite;
        }
        .flavor::after {
          content: "SONAR";
          position: absolute;
          right: 11%;
          top: 28%;
          color: #08343f;
          font-family: ${MONO};
          font-weight: 800;
          letter-spacing: 0.34em;
          font-size: 13pt;
        }
        .cover > :not(.flavor) { max-width: 68%; }
        h2 { border-left: 3px solid ${accent}; padding-left: 0.4rem; }
        @keyframes radar-sweep { to { transform: rotate(360deg); } }
        ${chip(theme, `background: transparent; color: ${ink}; border: 1px dotted ${accent}; border-radius: 0;`)}
      `;
    case "violet-wire":
      return `
        /* flavor-violet-wire glitch-title */
        .cover h1 {
          position: relative;
          text-shadow: 3px 0 #67e8f9, -3px 0 #ff4d6d;
          animation: glitch-title 2.8s infinite;
        }
        .cover h1::before,
        .cover h1::after {
          content: "OSCP Exam Report";
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
          overflow: hidden;
        }
        .cover h1::before {
          color: #67e8f9;
          transform: translate(-3px, 0);
          clip-path: inset(0 0 55% 0);
          opacity: 0.8;
        }
        .cover h1::after {
          content: "OSCP Exam Report";
          color: #ff4d6d;
          transform: translate(3px, 0);
          clip-path: inset(55% 0 0 0);
          opacity: 0.8;
        }
        h2 { text-shadow: 2px 0 #67e8f9, -2px 0 ${accent}; }
        @keyframes glitch-title {
          0%, 88%, 100% { transform: none; }
          90% { transform: translate(-3px, 1px) skewX(-6deg); }
          94% { transform: translate(3px, -1px) skewX(5deg); }
        }
        ${chip(theme, `background: ${codeBg}; color: ${codeInk}; border: 1px solid ${accent}; text-shadow: 1px 0 #67e8f9, -1px 0 #ff4d6d;`)}
      `;
    case "copper-trace":
      return `
        /* flavor-copper-trace pcb-traces */
        .flavor {
          background:
            linear-gradient(${accent}, ${accent}) 6% 22% / 34% 3px no-repeat,
            linear-gradient(${accent}, ${accent}) 40% 22% / 3px 58% no-repeat,
            linear-gradient(${accent}, ${accent}) 40% 80% / 28% 3px no-repeat,
            linear-gradient(${accent}, ${accent}) 72% 12% / 3px 40% no-repeat,
            radial-gradient(circle, ${accent} 4px, transparent 5px) 6% 22% / 16px 16px no-repeat,
            radial-gradient(circle, ${accent} 4px, transparent 5px) 40% 80% / 16px 16px no-repeat,
            radial-gradient(circle, ${accent} 4px, transparent 5px) 72% 12% / 16px 16px no-repeat;
          opacity: 0.55;
        }
        .flavor::after {
          content: "PCB REV A";
          position: absolute;
          right: 0.4rem;
          bottom: 0.5rem;
          font-family: ${MONO};
          font-size: 9pt;
          letter-spacing: 0.16em;
          color: ${accent};
        }
        h2 { letter-spacing: 0.04em; }
        ${chip(theme, `background: ${paper}; color: ${ink}; border: 3px double ${accent}; border-radius: 0;`)}
      `;
    case "emerald-shell":
      return `
        /* flavor-emerald-shell tty-window */
        .kind-hacker .cover-window { padding-top: 2.6rem; }
        .kind-hacker .cover-window::after { content: none; display: none; background: none; height: 0; padding: 0; }
        .kind-hacker .cover-window > .flavor {
          position: absolute;
          inset: 0;
          z-index: 5;
          padding: 0;
          overflow: visible;
          height: auto;
        }
        .flavor::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 2.15rem;
          background:
            radial-gradient(circle at 18px 50%, #ff5f57 6px, #ff5f57 6px, transparent 7px),
            radial-gradient(circle at 38px 50%, #febc2e 6px, #febc2e 6px, transparent 7px),
            radial-gradient(circle at 58px 50%, #28c840 6px, #28c840 6px, transparent 7px),
            linear-gradient(#243028, #243028);
        }
        .flavor::after {
          content: "emerald@oscp: ~";
          position: absolute;
          top: 0.42rem;
          left: 5.2rem;
          color: ${bandInk};
          font-family: ${MONO};
          font-size: 9pt;
          letter-spacing: 0.04em;
        }
        .cover h1::after {
          content: " \\2588";
          color: ${accent};
          animation: tty-blink 1.05s steps(1) infinite;
        }
        @keyframes tty-blink { 50% { opacity: 0; } }
        ${chip(theme, `background: #03140c; color: #b6ffd4; border: 1px solid #0d3d28; border-radius: 6px;`)}
      `;
    case "cobalt-prompt":
      return `
        /* flavor-cobalt-prompt bios-screen */
        .kind-hacker .cover-inverse {
          background: #0000aa;
          color: #f4f4f4;
          border: 3px solid #d0d0d0;
          box-shadow: inset 0 0 0 7px #0000aa, inset 0 0 0 9px #d0d0d0;
          font-family: ${MONO};
        }
        .cover-inverse h1,
        .cover-inverse .kicker,
        .cover-inverse .meta th,
        .cover-inverse .meta td { color: #f4f4f4; font-family: ${MONO}; }
        .cover-inverse .kicker::before { content: "SETUP UTILITY  \\B7  "; letter-spacing: 0.14em; }
        .letterhead { border-bottom: 6px solid #0000aa; }
        .kind-hacker.flavor-cobalt-prompt h2 {
          background: #0000aa;
          color: #f4f4f4;
          padding: 0.12rem 0.4rem;
          border: 0;
        }
        ${chip(theme, `background: #0000aa; color: #f4f4f4; border: 1px solid #d0d0d0; border-radius: 0;`)}
      `;
    case "lime-console":
      return `
        /* flavor-lime-console arcade-pixels */
        .cover, .letterhead, h2, pre, table.findings {
          border-radius: 0;
          box-shadow:
            4px 0 0 ${ink},
            -4px 0 0 ${ink},
            0 4px 0 ${ink},
            0 -4px 0 ${ink},
            4px 4px 0 ${accent},
            -4px 4px 0 ${ink},
            4px -4px 0 ${ink},
            -4px -4px 0 ${ink};
        }
        .cover { padding: 1.2rem 1rem 1rem; }
        .flavor { overflow: visible; }
        .flavor::before {
          content: "1UP   000100     HI  000500";
          position: absolute;
          top: 0.35rem;
          left: 0.5rem;
          right: 0.5rem;
          font-family: ${MONO};
          font-size: 10pt;
          letter-spacing: 0.14em;
          color: ${ink};
        }
        .cover { padding-top: 2.4rem; }
        h2, .cover h1 { text-transform: uppercase; letter-spacing: 0.14em; }
        ${chip(theme, `background: ${paper}; color: ${ink}; border-radius: 0; box-shadow: 3px 3px 0 ${ink};`)}
      `;
    case "magenta-ops":
      return `
        /* flavor-magenta-ops wanted-poster */
        .kind-hacker .cover-frame {
          background: #f4e2c4;
          border: 8px solid ${ink};
          outline: 2px dashed ${ink};
          outline-offset: -18px;
          box-shadow: none;
          text-align: center;
          color: ${ink};
        }
        .cover h1 { letter-spacing: 0.08em; text-transform: uppercase; }
        .flavor { overflow: visible; }
        .flavor::before {
          content: "WANTED";
          position: absolute;
          top: 0.2rem;
          left: 0;
          right: 0;
          text-align: center;
          font-family: ${MONO};
          font-weight: 800;
          font-size: 34pt;
          letter-spacing: 0.28em;
          color: ${accent};
          line-height: 1;
        }
        .flavor::after {
          content: "REWARD";
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0.4rem;
          text-align: center;
          font-family: ${MONO};
          letter-spacing: 0.42em;
          font-size: 12pt;
          color: ${ink};
        }
        .kind-hacker.flavor-magenta-ops .cover { padding-top: 5.4rem; padding-bottom: 2.4rem; }
        .cover .meta { margin-left: auto; margin-right: auto; }
        h2 { text-transform: uppercase; letter-spacing: 0.16em; font-weight: 750; }
        ${chip(theme, `background: transparent; color: ${ink}; border: 0; border-bottom: 2px solid ${accent}; border-radius: 0; letter-spacing: 0.04em;`)}
      `;
    case "carbon-terminal":
      return `
        /* flavor-carbon-terminal dossier-stamp */
        .cover { min-height: 52vh; padding-top: 1.2rem; }
        .flavor { overflow: visible; z-index: 2; }
        .flavor::before {
          content: "TOP SECRET";
          position: absolute;
          top: 0.2rem;
          right: 0.2rem;
          border: 4px solid ${accent};
          color: ${accent};
          font-family: ${MONO};
          font-weight: 800;
          font-size: 14pt;
          letter-spacing: 0.18em;
          padding: 0.35rem 0.45rem;
          transform: rotate(8deg);
          background: color-mix(in srgb, ${paper} 82%, white);
        }
        .flavor::after {
          content: "";
          position: absolute;
          right: 6%;
          top: 42%;
          width: 34%;
          height: 0.55rem;
          background: ${ink};
          box-shadow: 0 1.15rem 0 ${ink}, 0 2.3rem 0 ${ink};
        }
        .letterhead { border-bottom: 3px solid ${accent}; }
        h2::before { content: ""; }
        ${chip(theme, `background: ${paper}; color: ${ink}; border: 1px solid ${ink}; border-radius: 0;`)}
      `;
    case "aurora-grid":
      return `
        /* flavor-aurora-grid aurora-wash */
        .kind-hacker .cover-slash::after { display: none; }
        .cover {
          background: linear-gradient(125deg, #042f2e, #0f766e 35%, #5b21b6 70%, #042f2e);
          background-size: 240% 240%;
          animation: aurora-wash 12s ease infinite;
          color: #f3fffc;
          padding: 1.6rem 1.2rem;
        }
        .cover h1, .cover .kicker, .cover .meta th, .cover .meta td, .cover .wordmark, .cover .lockup {
          color: #f3fffc;
        }
        .cover > :not(.flavor) {
          background: rgba(4, 24, 28, 0.72);
          padding: 0.45rem 0.7rem;
          display: inline-block;
          max-width: 100%;
        }
        @keyframes aurora-wash {
          0% { background-position: 0% 40%; }
          50% { background-position: 100% 60%; }
          100% { background-position: 0% 40%; }
        }
        .kind-hacker.flavor-aurora-grid h2 { color: #5b21b6; }
        ${chip(theme, `background: #042f2e; color: #d8fff6; border: 1px solid #6d28d9; border-radius: 8px;`)}
      `;
    case "signal-orange":
      return `
        /* flavor-signal-orange hazard-tape */
        body::before {
          content: "";
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 6;
          border: 16px solid transparent;
          border-image: repeating-linear-gradient(-45deg, #1a1008 0 12px, #ff8a1a 12px 24px) 16;
        }
        .kind-hacker.flavor-signal-orange h2 {
          border-bottom: 10px solid transparent;
          border-image: repeating-linear-gradient(-45deg, #1a1008 0 8px, ${accent} 8px 16px) 10;
          padding-bottom: 0.2rem;
        }
        ${chip(theme, `background: ${paper}; color: ${ink}; border: 0; border-left: 8px solid ${accent}; box-shadow: inset 8px 0 0 #1a1008;`)}
      `;
    case "console-strict":
      return `
        /* flavor-console-strict phrack-zine */
        .kind-hacker .cover-inverse {
          background: ${paper};
          color: ${ink};
          border: 0;
          border-bottom: 1px solid ${ink};
          min-height: 0;
          padding: 0.4rem 0 1rem;
          text-align: left;
        }
        .cover-inverse h1, .cover-inverse .kicker, .cover-inverse .meta th, .cover-inverse .meta td {
          color: ${ink};
          font-weight: 450;
          letter-spacing: 0;
        }
        .kind-hacker .flavor { position: relative; inset: auto; overflow: visible; height: auto; z-index: 1; }
        .kind-hacker .cover-inverse h1,
        .kind-hacker .cover-inverse .kicker,
        .kind-hacker .cover-inverse .meta th,
        .kind-hacker .cover-inverse .meta td,
        .kind-hacker .cover-inverse .wordmark,
        .kind-hacker .cover-inverse .lockup { color: ${ink}; }
        .flavor::before {
          content: "PHRACK  \\B7  VOLUME 00  \\B7  ISSUE 00  \\B7  FILE 01 OF 01";
          display: block;
          font-family: ${MONO};
          font-size: 9pt;
          letter-spacing: 0.08em;
          border-top: 1px solid ${ink};
          border-bottom: 1px solid ${ink};
          padding: 0.25rem 0;
          margin-bottom: 0.8rem;
        }
        .letterhead, .colophon { font-family: ${MONO}; letter-spacing: 0.06em; }
        .kind-hacker.flavor-console-strict h2 {
          color: ${ink};
          font-weight: 450;
          letter-spacing: 0;
          border-bottom: 1px dashed ${ink};
        }
        .prose { text-align: justify; }
        ${chip(theme, `background: transparent; color: ${ink}; border: 0; border-bottom: 1px solid ${ink}; border-radius: 0; padding: 0 0.1em;`)}
      `;
    default:
      return "";
  }
}

const PRINT: Record<string, string> = {
  "matrix-phosphor": ".flavor { background: none !important; opacity: 0; } .cover h1, h2 { text-shadow: none; }",
  "amber-crt": ".cover-window { border-radius: 8px; box-shadow: none; } .flavor { background: none; } .cover h1 { text-shadow: none; }",
  "neon-circuit": ".cover-frame { box-shadow: none; } .flavor { opacity: 0.35; }",
  "ice-terminal": ".flavor::before { animation: none; opacity: 0.45; }",
  "violet-wire": ".cover h1, h2, code.inline-code, pre.term { text-shadow: none; animation: none; } .cover h1::before, .cover h1::after { content: none; }",
  "emerald-shell": ".cover h1::after { animation: none; opacity: 1; }",
  "aurora-grid": ".cover { animation: none; background: #042f2e; }",
  "signal-orange": "body::before { position: absolute; border: 6px solid #c2410c; border-image: none; } h2 { border-image: none; border-bottom: 4px solid #c2410c; }",
  "lime-console": ".cover, .letterhead, h2, pre, table.findings { box-shadow: none; border: 2px solid #1a240c; }",
};

export function terminalFlavorCss(theme: ReportTheme): string {
  const block = flavor(theme);
  if (!block) return "";
  return `
    ${block}
    @media (prefers-reduced-motion: reduce) {
      .flavor, .cover, .cover h1, h1::after, h2 { animation: none !important; }
    }
    @media print {
      .flavor, .cover, .cover h1, h2, .letterhead, code.inline-code, pre.term { animation: none !important; }
      ${PRINT[theme.id] ?? ""}
    }
  `;
}
