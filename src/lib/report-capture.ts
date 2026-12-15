import { integerCropRect, type CropRect } from "./report-crop.ts";
import { SCREEN_CAPTURE_UNSUPPORTED, isUserCancel, shotTimestamp } from "./report-shot-file.ts";

const JPEG_QUALITY = 0.92;

export type ScreenshotCropChoice =
  { action: "use"; rect: CropRect } | { action: "cancel" } | { action: "retake" };

/** True when this page can open the screen or window picker. */
export function screenCaptureAvailable(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function"
  );
}

/**
 * One JPEG of the region chosen on a screen or window the user picks.
 * The share stops as soon as the frame is grabbed, then `choose` shows the crop.
 * Null means the crop was cancelled and nothing should be added.
 */
export async function captureScreenshot(
  choose: (bitmap: ImageBitmap) => Promise<ScreenshotCropChoice>,
): Promise<File | null> {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media || typeof media.getDisplayMedia !== "function") {
    throw new Error(SCREEN_CAPTURE_UNSUPPORTED);
  }

  let bitmap: ImageBitmap | null = null;
  try {
    while (true) {
      try {
        const next = await grabDisplayBitmap(media);
        const previous = bitmap;
        bitmap = next;
        previous?.close();
      } catch (error) {
        if (bitmap && isUserCancel(error)) {
          // Retake was cancelled in the share picker. Keep the frame already grabbed.
        } else {
          throw error;
        }
      }
      if (!bitmap) throw new Error("The screen capture had no picture.");
      const choice = await choose(bitmap);
      if (choice.action === "retake") continue;
      if (choice.action === "cancel") return null;
      const blob = await cropToJpeg(bitmap, choice.rect);
      return new File([blob], `screenshot-${shotTimestamp(new Date())}.jpg`, {
        type: "image/jpeg",
      });
    }
  } finally {
    bitmap?.close();
  }
}

async function grabDisplayBitmap(media: MediaDevices): Promise<ImageBitmap> {
  const stream = await media.getDisplayMedia({ video: true });
  try {
    const track = stream.getVideoTracks()[0];
    if (!track) throw new Error("The screen capture had no picture.");
    const bitmap = await oneFrame(track);
    if (bitmap.width < 1 || bitmap.height < 1) {
      bitmap.close();
      throw new Error("The captured frame was empty.");
    }
    return bitmap;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

async function cropToJpeg(bitmap: ImageBitmap, rect: CropRect): Promise<Blob> {
  const crop = integerCropRect({ width: bitmap.width, height: bitmap.height }, rect);
  if (!crop) throw new Error("Select a region to keep.");
  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read the captured frame.");
  ctx.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((value) => resolve(value), "image/jpeg", JPEG_QUALITY);
  });
  if (!blob) throw new Error("Could not encode the screenshot.");
  return blob;
}

async function oneFrame(track: MediaStreamTrack): Promise<ImageBitmap> {
  if (typeof ImageCapture === "function") {
    try {
      return await new ImageCapture(track).grabFrame();
    } catch {
      // Display capture often rejects grabFrame. A video element still has the frame.
    }
  }
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  video.style.position = "fixed";
  video.style.left = "-10000px";
  document.body.appendChild(video);
  try {
    await video.play();
    if (video.videoWidth < 1) {
      await new Promise<void>((resolve) => {
        video.addEventListener("loadeddata", () => resolve(), { once: true });
        window.setTimeout(resolve, 1500);
      });
    }
    return await createImageBitmap(video);
  } finally {
    video.pause();
    video.srcObject = null;
    video.remove();
  }
}
