import assert from "node:assert/strict";
import test from "node:test";
import {
  FOLDER_PICKER_FALLBACK,
  SCREEN_CAPTURE_UNSUPPORTED,
  SCREENSHOT_CROP_CANCELLED,
  captureFailureMessage,
  directoryStep,
  isDirectoryHandle,
  isUserCancel,
  sanitiseFileToken,
  shotJpegName,
  shotSaveMode,
  shotTimestamp,
} from "./report-shot-file.ts";

test("screenshot filenames keep the report base, the host, and a timestamp", () => {
  const stamp = shotTimestamp(new Date("2026-12-14T21:34:05.007Z"));
  assert.equal(stamp, "20261214-213405007");
  assert.equal(
    shotJpegName("OSCP-OS-12345-Exam-Report", "DC01", stamp),
    "OSCP-OS-12345-Exam-Report-DC01-20261214-213405007.jpg",
  );
  assert.equal(
    shotJpegName("OSCP-OS-12345-Exam-Report", "192.0.2.10", stamp),
    "OSCP-OS-12345-Exam-Report-192.0.2.10-20261214-213405007.jpg",
  );
  assert.equal(
    shotJpegName("OSCP-OS-12345-Exam-Report", "AD host 1", stamp),
    "OSCP-OS-12345-Exam-Report-AD-host-1-20261214-213405007.jpg",
  );
});

test("a host token cannot add a path or an empty name", () => {
  assert.equal(sanitiseFileToken("  ../../etc/passwd  "), "etc-passwd");
  assert.equal(sanitiseFileToken("host:1/2"), "host-1-2");
  assert.equal(sanitiseFileToken("..."), "");
  assert.equal(sanitiseFileToken(""), "");
  assert.equal(shotJpegName("", "  ", ""), "OSCP-Exam-Report-host-shot.jpg");
  const name = shotJpegName("OSCP-OS-1-Exam-Report", "../x", "1");
  assert.equal(name.includes("/"), false);
  assert.equal(name.includes("\\"), false);
  assert.equal(name.endsWith(".jpg"), true);
});

test("folder save falls back to a download when the picker is missing", () => {
  assert.equal(shotSaveMode(true), "directory");
  assert.equal(shotSaveMode(false), "download");
  assert.match(FOLDER_PICKER_FALLBACK, /downloaded instead/);
  assert.match(SCREEN_CAPTURE_UNSUPPORTED, /cannot capture the screen/);
});

test("a saved folder is reused only while readwrite stays granted", () => {
  assert.equal(directoryStep(false, true, "granted"), "use");
  assert.equal(directoryStep(false, true, "prompt"), "request");
  assert.equal(directoryStep(false, true, "denied"), "request");
  assert.equal(directoryStep(false, true, "missing"), "pick");
  assert.equal(directoryStep(false, false, "granted"), "pick");
  assert.equal(directoryStep(true, true, "granted"), "pick");
});

test("only a directory handle with a name is remembered", () => {
  const handle = { kind: "directory", name: "shots", getFileHandle: () => undefined };
  assert.equal(isDirectoryHandle(handle), true);
  assert.equal(isDirectoryHandle({ kind: "file", name: "a.jpg", getFileHandle: () => undefined }), false);
  assert.equal(isDirectoryHandle({ kind: "directory", name: "shots" }), false);
  assert.equal(isDirectoryHandle(null), false);
  assert.equal(isDirectoryHandle("shots"), false);
});

test("cancelling the screen picker is a friendly error", () => {
  const denied = new DOMException("Permission denied", "NotAllowedError");
  const aborted = new DOMException("The user aborted a request.", "AbortError");
  assert.equal(isUserCancel(denied), true);
  assert.equal(isUserCancel(aborted), true);
  assert.equal(captureFailureMessage(denied), "Screen capture was cancelled.");
  assert.equal(captureFailureMessage(aborted), "Screen capture was cancelled.");
  assert.equal(captureFailureMessage(new Error(SCREEN_CAPTURE_UNSUPPORTED)), SCREEN_CAPTURE_UNSUPPORTED);
  assert.equal(captureFailureMessage("nope"), "Could not capture the screen.");
  assert.match(SCREENSHOT_CROP_CANCELLED, /cancelled/);
  assert.match(SCREENSHOT_CROP_CANCELLED, /No screenshot was added/);
});
