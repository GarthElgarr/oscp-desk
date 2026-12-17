import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  FRAGMENT_LIFE_MS,
  FRAGMENT_SLOTS,
  MAX_LIVE_FRAGMENTS,
  SPAWN_GAP_MS,
  TRANSFER_FRAGMENTS,
  canSpawnFragment,
  fragmentLife,
  nextSpawnDelay,
  pickFragment,
  pickSlot,
  shouldAnimateTransferMenace,
} from "./transfer-menace.ts";

test("reduced motion freezes the transfer menace", () => {
  assert.equal(shouldAnimateTransferMenace(true), false);
  assert.equal(shouldAnimateTransferMenace(false), true);
  assert.equal(
    canSpawnFragment({ count: 0, hidden: false, visible: true, reducedMotion: true }),
    false,
  );
  assert.equal(
    canSpawnFragment({ count: 0, hidden: false, visible: true, reducedMotion: false }),
    true,
  );
});

test("code scraps stay capped and pause off-screen or in the background", () => {
  assert.equal(MAX_LIVE_FRAGMENTS, 3);
  assert.equal(
    canSpawnFragment({ count: 3, hidden: false, visible: true, reducedMotion: false }),
    false,
  );
  assert.equal(
    canSpawnFragment({ count: 2, hidden: false, visible: true, reducedMotion: false }),
    true,
  );
  assert.equal(
    canSpawnFragment({ count: 0, hidden: true, visible: true, reducedMotion: false }),
    false,
  );
  assert.equal(
    canSpawnFragment({ count: 0, hidden: false, visible: false, reducedMotion: false }),
    false,
  );
});

test("spawn timing stays inside the brief", () => {
  assert.equal(
    nextSpawnDelay(() => 0),
    SPAWN_GAP_MS.min,
  );
  assert.ok(nextSpawnDelay(() => 0.999) <= SPAWN_GAP_MS.max);
  assert.ok(nextSpawnDelay(() => 0.999) >= SPAWN_GAP_MS.min);
  assert.equal(
    fragmentLife(() => 0),
    FRAGMENT_LIFE_MS.min,
  );
  assert.ok(fragmentLife(() => 1) <= FRAGMENT_LIFE_MS.max);
  assert.deepEqual(SPAWN_GAP_MS, { min: 2000, max: 4000 });
  assert.deepEqual(FRAGMENT_LIFE_MS, { min: 1500, max: 3000 });
});

test("fragments are short fictional placeholders", () => {
  assert.ok(TRANSFER_FRAGMENTS.length >= 4);
  const blob = TRANSFER_FRAGMENTS.join("\n");
  for (const snippet of TRANSFER_FRAGMENTS) {
    const count = snippet.split("\n").length;
    assert.ok(count >= 5 && count <= 12, `line count ${count}`);
  }
  assert.match(blob, /10\.x\.x\.x/);
  assert.match(blob, /<user>/);
  assert.match(blob, /<pass>/);
  assert.match(blob, /0xDEADBEEF/i);
  assert.doesNotMatch(blob, /\b(?:\d{1,3}\.){3}\d{1,3}\b/);
  assert.doesNotMatch(blob, /flag\{/i);
  assert.doesNotMatch(blob, /\bOS\{/);
  assert.doesNotMatch(blob, /\.htb\b/i);
  assert.doesNotMatch(blob, /\.offsec\b/i);
  assert.doesNotMatch(blob, /BEGIN [A-Z ]*PRIVATE KEY/);
  assert.doesNotMatch(blob, /eyJ[A-Za-z0-9_-]{10,}/);
  assert.doesNotMatch(blob, /password\s*=\s*"(?!<pass>)/);
  assert.equal(
    pickFragment(() => 0),
    TRANSFER_FRAGMENTS[0],
  );
  assert.equal(
    pickFragment(() => 0.999),
    TRANSFER_FRAGMENTS[TRANSFER_FRAGMENTS.length - 1],
  );
});

test("slots avoid ones already on screen", () => {
  const used = FRAGMENT_SLOTS.slice(0, FRAGMENT_SLOTS.length - 1);
  assert.equal(
    pickSlot(() => 0, used),
    FRAGMENT_SLOTS[FRAGMENT_SLOTS.length - 1],
  );
  assert.equal(
    pickSlot(() => 0, []),
    FRAGMENT_SLOTS[0],
  );
  assert.equal(
    pickSlot(() => 0, [...FRAGMENT_SLOTS]),
    FRAGMENT_SLOTS[0],
  );
});

test("the menace layer is decorative and the transfer form stays mounted", () => {
  const view = readFileSync(new URL("../components/transfer-menace.tsx", import.meta.url), "utf8");
  const lib = readFileSync(new URL("./transfer-menace.ts", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/uploads-panel.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(view, /aria-hidden="true"/);
  assert.match(view, /pointer-events-none/);
  assert.match(view, /className="xfer-hud pointer-events-none/);
  assert.match(view, /shouldAnimateTransferMenace/);
  assert.match(view, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(view, /HackerWatcher|xfer-watcher|gazeOffset|headTilt/);
  assert.doesNotMatch(lib, /gazeOffset|headTilt|GAZE_MAX|HEAD_TILT_MAX/);
  assert.match(panel, /<TransferMenace>/);
  assert.match(panel, /id="panel-uploads"/);
  assert.match(
    panel,
    /transferPortWarning\(port, \{ port: listing\.hostPort, listening: listing\.hostOk \}\)/,
  );
  assert.match(css, /@keyframes xfer-pulse/);
  assert.match(css, /@keyframes xfer-frag/);
  assert.match(css, /\.xfer-hud \{[\s\S]*pointer-events: none;/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.xfer-frag \{\s*\n\s*opacity: 0;/);
  assert.match(css, /\.xfer-band,\s*\n\s*\.xfer-sweep \{\s*\n\s*display: none;/);
  assert.doesNotMatch(view, /xfer-arc|ElectricArcs/);
  assert.doesNotMatch(css, /xfer-arc/);
  assert.doesNotMatch(css, /xfer-watcher|xfer-eyes|xfer-head|first-child::before/);
});
