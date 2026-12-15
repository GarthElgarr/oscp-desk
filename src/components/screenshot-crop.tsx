import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import {
  cropRectForImage,
  fittedSize,
  selectionFromDrag,
  type CropRect,
  type Point,
  type Size,
} from "@/lib/report-crop";

export function ScreenshotCrop({
  bitmap,
  onConfirm,
  onRetake,
  onCancel,
}: {
  bitmap: ImageBitmap;
  onConfirm: (rect: CropRect) => void;
  onRetake: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ start: Point; current: Point } | null>(null);
  const doneRef = useRef(false);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const [frame, setFrame] = useState<Size>({ width: 0, height: 0 });
  const [band, setBand] = useState<CropRect | null>(null);
  const [imageCrop, setImageCrop] = useState<CropRect | null>(null);
  const [locked, setLocked] = useState(false);

  const fit = fittedSize({ width: bitmap.width, height: bitmap.height }, frame);
  const fitWidth = fit?.width ?? 0;
  const fitHeight = fit?.height ?? 0;

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (doneRef.current) return;
      doneRef.current = true;
      setLocked(true);
      onCancelRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setFrame((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    dragRef.current = null;
    setBand(null);
    setImageCrop(null);
  }, [bitmap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || fitWidth < 1 || fitHeight < 1) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0);
  }, [bitmap, fitWidth, fitHeight]);

  function finish(run: () => void) {
    if (doneRef.current) return;
    doneRef.current = true;
    setLocked(true);
    run();
  }

  function publish(start: Point, end: Point) {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const box = overlay.getBoundingClientRect();
    const displayed = { width: box.width, height: box.height };
    setBand(selectionFromDrag(displayed, start, end));
    setImageCrop(
      cropRectForImage({ width: bitmap.width, height: bitmap.height }, displayed, start, end),
    );
  }

  function localPoint(event: ReactPointerEvent<HTMLElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (locked || event.button !== 0) return;
    event.preventDefault();
    const start = localPoint(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { start, current: start };
    setBand(null);
    setImageCrop(null);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const current = localPoint(event);
    drag.current = current;
    publish(drag.start, current);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    publish(drag.start, localPoint(event));
  }

  const status = imageCrop
    ? `${imageCrop.width} × ${imageCrop.height}`
    : band
      ? "Drag a larger region."
      : "Drag to select a region.";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-3 sm:p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) finish(onCancel);
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="screenshot-crop-title"
        aria-describedby="screenshot-crop-hint"
        tabIndex={-1}
        className="flex max-h-full w-full max-w-5xl flex-col gap-3 overflow-y-auto rounded-lg border border-primary bg-surface p-4 outline-none"
      >
        <div>
          <p id="screenshot-crop-title" className="font-mono text-xs tracking-wide text-primary">
            CROP SCREENSHOT
          </p>
          <p id="screenshot-crop-hint" className="mt-1 text-sm text-muted">
            Drag a rectangle to trim the shared screen or window. Leave the prompt, the command, id
            or whoami, the IP, and the flag.
          </p>
        </div>
        <div
          ref={frameRef}
          className="flex h-[min(65vh,36rem)] items-center justify-center overflow-hidden rounded-lg border border-border bg-bg"
        >
          {fit ? (
            <div
              className="relative overflow-hidden"
              style={{ width: fit.width, height: fit.height }}
            >
              <canvas
                ref={canvasRef}
                width={bitmap.width}
                height={bitmap.height}
                aria-hidden="true"
                className="block h-full w-full"
              />
              <div
                ref={overlayRef}
                className="absolute inset-0 cursor-crosshair touch-none select-none"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {band ? (
                  <div
                    className="pointer-events-none absolute border-2 border-primary bg-primary/20"
                    style={{
                      left: band.x,
                      top: band.y,
                      width: band.width,
                      height: band.height,
                      boxShadow: "0 0 0 9999px rgb(16 20 16 / 0.55)",
                    }}
                  />
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
        <p className="text-xs text-muted" aria-live="polite">
          {status}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={locked || !imageCrop}
            onClick={() => {
              if (imageCrop) finish(() => onConfirm(imageCrop));
            }}
            className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg disabled:opacity-40"
          >
            Confirm
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => finish(onRetake)}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-fg disabled:opacity-40"
          >
            Retake
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => finish(onCancel)}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
