export type Point = { x: number; y: number };

export type Size = { width: number; height: number };

/** Top-left origin. Width and height are positive when the rect can be encoded. */
export type CropRect = { x: number; y: number; width: number; height: number };

function finite(value: number): boolean {
  return Number.isFinite(value);
}

function finitePoint(point: Point): boolean {
  return finite(point.x) && finite(point.y);
}

function finiteRect(rect: CropRect): boolean {
  return finite(rect.x) && finite(rect.y) && finite(rect.width) && finite(rect.height);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function positiveSize(size: Size): boolean {
  return finite(size.width) && finite(size.height) && size.width >= 1 && size.height >= 1;
}

/** Axis-aligned rect from two corners, in either order. A click with no movement is null. */
export function rectFromPoints(a: Point, b: Point): CropRect | null {
  if (!finitePoint(a) || !finitePoint(b)) return null;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const width = Math.abs(b.x - a.x);
  const height = Math.abs(b.y - a.y);
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

/**
 * Overlap of `rect` with the image. Null when the image is empty, the rect is empty
 * or non-finite, or the overlap has no area.
 */
export function clampCropRect(image: Size, rect: CropRect): CropRect | null {
  if (!positiveSize(image) || !finiteRect(rect)) return null;
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x0 = clamp(rect.x, 0, image.width);
  const y0 = clamp(rect.y, 0, image.height);
  const x1 = clamp(rect.x + rect.width, 0, image.width);
  const y1 = clamp(rect.y + rect.height, 0, image.height);
  const width = x1 - x0;
  const height = y1 - y0;
  if (width <= 0 || height <= 0) return null;
  return { x: x0, y: y0, width, height };
}

/**
 * Integer source pixels inside the image. An overlap thinner than one pixel is rejected.
 * Partial pixels round outward, then the result is clipped so it cannot leave the image.
 */
export function integerCropRect(image: Size, rect: CropRect): CropRect | null {
  const clamped = clampCropRect(image, rect);
  if (!clamped || clamped.width < 1 || clamped.height < 1) return null;
  const maxX = Math.floor(image.width);
  const maxY = Math.floor(image.height);
  if (maxX < 1 || maxY < 1) return null;
  const x = Math.max(0, Math.min(maxX, Math.floor(clamped.x)));
  const y = Math.max(0, Math.min(maxY, Math.floor(clamped.y)));
  const right = Math.max(x, Math.min(maxX, Math.ceil(clamped.x + clamped.width)));
  const bottom = Math.max(y, Math.min(maxY, Math.ceil(clamped.y + clamped.height)));
  const width = right - x;
  const height = bottom - y;
  if (width < 1 || height < 1) return null;
  return { x, y, width, height };
}

/** Rubber-band rect inside `bounds`. Null when the drag is empty or misses the bounds. */
export function selectionFromDrag(bounds: Size, start: Point, end: Point): CropRect | null {
  const raw = rectFromPoints(start, end);
  if (!raw) return null;
  return clampCropRect(bounds, raw);
}

/**
 * Map a drag on the displayed image into integer source pixels.
 * `start` and `end` use the same origin as `displayed`: the top-left of the image element.
 */
export function cropRectForImage(
  image: Size,
  displayed: Size,
  start: Point,
  end: Point,
): CropRect | null {
  const band = selectionFromDrag(displayed, start, end);
  if (!band || !positiveSize(displayed) || !positiveSize(image)) return null;
  const scaleX = image.width / displayed.width;
  const scaleY = image.height / displayed.height;
  if (!finite(scaleX) || !finite(scaleY)) return null;
  return integerCropRect(image, {
    x: band.x * scaleX,
    y: band.y * scaleY,
    width: band.width * scaleX,
    height: band.height * scaleY,
  });
}

/** Largest size that fits `image` inside `frame`, keeping the aspect ratio. */
export function fittedSize(image: Size, frame: Size): Size | null {
  if (!positiveSize(image) || !positiveSize(frame)) return null;
  const scale = Math.min(frame.width / image.width, frame.height / image.height);
  if (!finite(scale) || scale <= 0) return null;
  return {
    width: Math.max(1, Math.floor(image.width * scale)),
    height: Math.max(1, Math.floor(image.height * scale)),
  };
}
