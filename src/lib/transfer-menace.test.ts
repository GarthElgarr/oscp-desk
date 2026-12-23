import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the transfer frame keeps a static glow and runs no timers", () => {
  const view = readFileSync(new URL("../components/transfer-menace.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/uploads-panel.tsx", import.meta.url), "utf8");
  const hud = readFileSync(new URL("../components/uploads-hud.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(view, /aria-hidden="true"/);
  assert.match(view, /pointer-events-none/);
  assert.match(view, /className="xfer-hud pointer-events-none/);
  assert.match(view, /xfer-halo/);
  assert.match(view, /xfer-corner/);
  assert.match(view, /xfer-scan/);
  assert.doesNotMatch(view, /setInterval|setTimeout|requestAnimationFrame/);
  assert.doesNotMatch(view, /useEffect|useState/);
  assert.doesNotMatch(view, /shouldAnimateTransferMenace|CodeFragments|pickFragment|TRANSFER_FRAGMENTS/);
  assert.doesNotMatch(view, /HackerWatcher|xfer-watcher|gazeOffset|headTilt/);
  assert.match(panel, /<TransferMenace>/);
  assert.match(panel, /<UploadsHud \/>/);
  assert.match(panel, /id="panel-uploads"/);
  assert.match(panel, /TUN0 ADDRESS/);
  assert.match(
    panel,
    /transferPortWarning\(port, \{ port: listing\.hostPort, listening: listing\.hostOk \}\)/,
  );
  assert.match(hud, /\/api\/system-stats/);
  assert.match(hud, /document\.hidden/);
  assert.match(hud, /visibilitychange/);
  assert.match(hud, /2000/);
  assert.match(hud, /Live/);
  assert.match(hud, /Pause/);
  assert.match(hud, /CPU/);
  assert.match(hud, /MEMORY/);
  assert.match(hud, /LOAD \/ SYS/);
  assert.match(hud, /xfer-grid/);
  assert.match(hud, /xfer-wave/);
  assert.match(hud, /xfer-bars/);
  assert.match(hud, /xfer-win-a/);
  assert.match(css, /\.xfer-halo \{/);
  assert.match(css, /\.xfer-menace::after \{[\s\S]*box-shadow:/);
  assert.match(css, /--xfer-cyan/);
  assert.match(css, /--xfer-green/);
  assert.match(css, /var\(--color-primary\)/);
  assert.match(css, /\.xfer-hud \{[\s\S]*pointer-events: none;/);
  assert.match(css, /\.xfer-live \{[\s\S]*pointer-events: auto;/);
  assert.doesNotMatch(view, /xfer-arc|ElectricFrame|ElectricArcs/);
  assert.doesNotMatch(css, /xfer-arc/);
  assert.doesNotMatch(css, /@keyframes\s+xfer-/);
  assert.doesNotMatch(css, /animation:\s*xfer-/);
  assert.doesNotMatch(css, /xfer-frag|xfer-sweep|xfer-pulse|xfer-watcher|xfer-eyes|xfer-head/);
  assert.doesNotMatch(hud, /@keyframes|requestAnimationFrame/);
});
