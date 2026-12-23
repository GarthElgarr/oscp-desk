import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_COLOR_PRESETS,
  CARD_HEX_RE,
  cardColorPaint,
  isCardHex,
  normalizeCardHex,
} from "./card-color.ts";

test("hex colors normalize with or without a leading hash", () => {
  assert.equal(normalizeCardHex("#38bdf8"), "#38bdf8");
  assert.equal(normalizeCardHex("38BDF8"), "#38bdf8");
  assert.equal(normalizeCardHex("  #38BDF8  "), "#38bdf8");
  assert.equal(normalizeCardHex("#AABBCC"), "#aabbcc");
  assert.equal(isCardHex("#38bdf8"), true);
  assert.equal(CARD_HEX_RE.test("#38bdf8"), true);
});

test("invalid and CSS-injection color values are rejected", () => {
  assert.equal(normalizeCardHex(""), null);
  assert.equal(normalizeCardHex("#fff"), null);
  assert.equal(normalizeCardHex("#38bdf8ff"), null);
  assert.equal(normalizeCardHex("red"), null);
  assert.equal(normalizeCardHex("rgb(56, 189, 248)"), null);
  assert.equal(normalizeCardHex("#38bdf8; background: red"), null);
  assert.equal(normalizeCardHex("url(javascript:alert(1))"), null);
  assert.equal(normalizeCardHex("#gg0000"), null);
  assert.equal(normalizeCardHex(null), null);
  assert.equal(isCardHex("38bdf8"), false);
  assert.equal(cardColorPaint("#38bdf8; color: red"), null);
  assert.equal(cardColorPaint("expression(alert(1))"), null);
});

test("card paint uses the validated hex and keeps a translucent tint", () => {
  const paint = cardColorPaint("#38BDF8");
  assert.ok(paint);
  assert.equal(paint?.accent, "#38bdf8");
  assert.equal(paint?.border, "rgba(56, 189, 248, 0.42)");
  assert.equal(paint?.header, "rgba(56, 189, 248, 0.10)");
  assert.equal(CARD_COLOR_PRESETS.length >= 6, true);
  assert.equal(CARD_COLOR_PRESETS.length <= 8, true);
  for (const preset of CARD_COLOR_PRESETS) {
    assert.equal(normalizeCardHex(preset.hex), preset.hex);
  }
});
