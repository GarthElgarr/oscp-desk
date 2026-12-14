import { SCREEN_CAPTURE_UNSUPPORTED, shotTimestamp } from "./report-shot-file.ts";

/** True when this page can open the screen or window picker. */
export function screenCaptureAvailable(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
}

/** One JPEG frame from a screen or window the user picks. Tracks are stopped before this returns. */
export async function captureScreenshot(): Promise<File> {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media || typeof media.getDisplayMedia !== "function") {
    throw new Error(SCREEN_CAPTURE_UNSUPPORTED);
  }
  const stream = await media.getDisplayMedia({ video: true });
  try {
    const blob = await frameToJpeg(stream);
    return new File([blob], `screenshot-${shotTimestamp(new Date())}.jpg`, { type: "image/jpeg" });
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

async function frameToJpeg(stream: MediaStream): Promise<Blob> {
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error("The screen capture had no picture.");
  const bitmap = await oneFrame(track);
  try {
    if (bitmap.width < 1 || bitmap.height < 1) throw new Error("The captured frame was empty.");
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not read the captured frame.");
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), "image/jpeg", 0.92);
    });
    if (!blob) throw new Error("Could not encode the screenshot.");
    return blob;
  } finally {
    bitmap.close();
  }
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
