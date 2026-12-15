import assert from "node:assert/strict";
import test from "node:test";
import {
  clampCropRect,
  cropRectForImage,
  fittedSize,
  integerCropRect,
  rectFromPoints,
  selectionFromDrag,
} from "./report-crop.ts";

const image = { width: 100, height: 80 };

test("a rect inside the image is unchanged", () => {
  assert.deepEqual(clampCropRect(image, { x: 10, y: 20, width: 30, height: 40 }), {
    x: 10,
    y: 20,
    width: 30,
    height: 40,
  });
  assert.deepEqual(integerCropRect(image, { x: 0, y: 0, width: 100, height: 80 }), {
    x: 0,
    y: 0,
    width: 100,
    height: 80,
  });
});

test("a rect is clamped to the image and a miss is rejected", () => {
  assert.deepEqual(clampCropRect(image, { x: -20, y: -5, width: 40, height: 25 }), {
    x: 0,
    y: 0,
    width: 20,
    height: 20,
  });
  assert.deepEqual(clampCropRect(image, { x: 90, y: 70, width: 50, height: 50 }), {
    x: 90,
    y: 70,
    width: 10,
    height: 10,
  });
  assert.equal(clampCropRect(image, { x: 200, y: 200, width: 10, height: 10 }), null);
  assert.equal(clampCropRect(image, { x: -10, y: 0, width: 10, height: 10 }), null);
  assert.equal(clampCropRect(image, { x: 100, y: 0, width: 5, height: 5 }), null);
});

test("empty, zero-size, and non-finite selections are rejected", () => {
  assert.equal(clampCropRect(image, { x: 10, y: 10, width: 0, height: 10 }), null);
  assert.equal(clampCropRect(image, { x: 10, y: 10, width: 10, height: 0 }), null);
  assert.equal(clampCropRect(image, { x: 10, y: 10, width: -4, height: 10 }), null);
  assert.equal(clampCropRect(image, { x: Number.NaN, y: 0, width: 10, height: 10 }), null);
  assert.equal(
    clampCropRect(image, { x: 0, y: 0, width: Number.POSITIVE_INFINITY, height: 10 }),
    null,
  );
  assert.equal(
    clampCropRect({ width: 0, height: 80 }, { x: 0, y: 0, width: 10, height: 10 }),
    null,
  );
  assert.equal(
    clampCropRect({ width: -5, height: 80 }, { x: 0, y: 0, width: 10, height: 10 }),
    null,
  );
  assert.equal(integerCropRect(image, { x: 10, y: 10, width: 0.4, height: 10 }), null);
  assert.equal(rectFromPoints({ x: 4, y: 4 }, { x: 4, y: 9 }), null);
  assert.equal(rectFromPoints({ x: Number.NaN, y: 0 }, { x: 2, y: 2 }), null);
});

test("a reversed drag still selects the same region", () => {
  assert.deepEqual(rectFromPoints({ x: 30, y: 40 }, { x: 10, y: 5 }), {
    x: 10,
    y: 5,
    width: 20,
    height: 35,
  });
  const bounds = { width: 100, height: 50 };
  assert.deepEqual(selectionFromDrag(bounds, { x: 80, y: 40 }, { x: 20, y: 10 }), {
    x: 20,
    y: 10,
    width: 60,
    height: 30,
  });
  assert.deepEqual(selectionFromDrag(bounds, { x: -20, y: -20 }, { x: 1000, y: 1000 }), {
    x: 0,
    y: 0,
    width: 100,
    height: 50,
  });
  assert.equal(selectionFromDrag(bounds, { x: 200, y: 200 }, { x: 300, y: 300 }), null);
  assert.equal(selectionFromDrag(bounds, { x: 10, y: 10 }, { x: 10, y: 40 }), null);
});

test("partial pixels round outward and stay inside the image", () => {
  assert.deepEqual(integerCropRect(image, { x: 1.5, y: 2.5, width: 3.5, height: 4.5 }), {
    x: 1,
    y: 2,
    width: 4,
    height: 5,
  });
  assert.deepEqual(integerCropRect(image, { x: 98.5, y: 0, width: 1.5, height: 8 }), {
    x: 98,
    y: 0,
    width: 2,
    height: 8,
  });
  assert.equal(integerCropRect(image, { x: 99.5, y: 0, width: 1, height: 8 }), null);
});

test("a drag on the displayed image maps to source pixels", () => {
  const source = { width: 200, height: 100 };
  const displayed = { width: 100, height: 50 };
  assert.deepEqual(cropRectForImage(source, displayed, { x: 10, y: 10 }, { x: 40, y: 30 }), {
    x: 20,
    y: 20,
    width: 60,
    height: 40,
  });
  assert.deepEqual(cropRectForImage(source, displayed, { x: 40, y: 30 }, { x: 10, y: 10 }), {
    x: 20,
    y: 20,
    width: 60,
    height: 40,
  });
  assert.deepEqual(cropRectForImage(source, displayed, { x: -20, y: -20 }, { x: 500, y: 500 }), {
    x: 0,
    y: 0,
    width: 200,
    height: 100,
  });
  assert.equal(cropRectForImage(source, displayed, { x: 4, y: 4 }, { x: 4, y: 8 }), null);
  assert.equal(
    cropRectForImage(
      { width: 50, height: 50 },
      { width: 100, height: 100 },
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ),
    null,
  );
  assert.deepEqual(
    cropRectForImage(
      { width: 1920, height: 1080 },
      { width: 800, height: 450 },
      { x: 100, y: 50 },
      { x: 300, y: 150 },
    ),
    { x: 240, y: 120, width: 480, height: 240 },
  );
});

test("the preview fits inside the frame and keeps the aspect ratio", () => {
  assert.deepEqual(fittedSize({ width: 1920, height: 1080 }, { width: 800, height: 600 }), {
    width: 800,
    height: 450,
  });
  assert.deepEqual(fittedSize({ width: 100, height: 50 }, { width: 800, height: 600 }), {
    width: 800,
    height: 400,
  });
  assert.deepEqual(fittedSize({ width: 100, height: 200 }, { width: 800, height: 600 }), {
    width: 300,
    height: 600,
  });
  assert.deepEqual(fittedSize({ width: 800, height: 600 }, { width: 800, height: 600 }), {
    width: 800,
    height: 600,
  });
  assert.equal(fittedSize({ width: 0, height: 10 }, { width: 800, height: 600 }), null);
  assert.equal(fittedSize({ width: 100, height: 50 }, { width: 0, height: 600 }), null);
});
