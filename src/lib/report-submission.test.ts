import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyExamFlags, parseExamFlags, setAdProof, setStandaloneFlag } from "./exam-flags.ts";
import { blankReport } from "./report-model.ts";
import {
  countWords,
  flagChecklist,
  reportCounts,
  submissionManifest,
  submissionReadme,
} from "./report-submission.ts";
import { buildZip, crc32, safeZipPath } from "./zip-store.ts";

test("an empty tracker lists all nine required flags as not captured", () => {
  const list = flagChecklist(emptyExamFlags());
  assert.equal(list.items.length, 9);
  assert.equal(list.captured, 0);
  assert.equal(list.required, 9);
  assert.equal(list.badge, "0 / 9 flags");
  assert.equal(list.complete, false);
  assert.ok(list.items.every((item) => !item.captured));
  assert.deepEqual(
    list.items.map((item) => `${item.host} ${item.flag}`),
    [
      "Standalone 1 local.txt",
      "Standalone 1 proof.txt",
      "Standalone 2 local.txt",
      "Standalone 2 proof.txt",
      "Standalone 3 local.txt",
      "Standalone 3 proof.txt",
      "AD · Foothold proof.txt",
      "AD · MS01 proof.txt",
      "AD · DC proof.txt",
    ],
  );
});

test("ticked tracker flags show as captured with the running total", () => {
  let tracker = emptyExamFlags();
  tracker = setStandaloneFlag(tracker, 0, "local", true);
  tracker = setStandaloneFlag(tracker, 0, "proof", true);
  tracker = setStandaloneFlag(tracker, 2, "proof", true);
  tracker = setAdProof(tracker, "dc", true);
  const list = flagChecklist(tracker);
  const captured = list.items.filter((item) => item.captured).map((item) => item.id);
  assert.deepEqual(captured, [
    "standalone-1-local",
    "standalone-1-proof",
    "standalone-3-proof",
    "ad-dc-proof",
  ]);
  assert.equal(list.captured, 4);
  assert.equal(list.standaloneCaptured, 3);
  assert.equal(list.adCaptured, 1);
  assert.equal(list.badge, "4 / 9 flags");
});

test("a pasted flag value counts as captured, and all nine reads complete", () => {
  const tracker = parseExamFlags({
    standalones: [
      { localValue: "aaaa", proofValue: "bbbb" },
      { local: true, proof: true },
      { local: true, proof: true },
    ],
    ad: [
      { id: "foothold", proof: true },
      { id: "ms01", proofValue: "cccc" },
      { id: "dc", proof: true },
    ],
  });
  assert.ok(tracker);
  const list = flagChecklist(tracker);
  assert.equal(list.captured, 9);
  assert.equal(list.complete, true);
  assert.equal(list.badge, "9 / 9 flags");
});

test("word count splits on any whitespace and ignores blanks", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   \n\t "), 0);
  assert.equal(countWords("one two\nthree   four"), 4);
});

test("a blank report counts its default intro and no screenshots", () => {
  const report = blankReport();
  const counts = reportCounts(report);
  assert.equal(counts.words, countWords(report.intro));
  assert.ok(counts.words > 10);
  assert.equal(counts.screenshots, 0);
  assert.equal(counts.screenshotsLoaded, null);
});

test("screenshots are counted once, and missing images are reported", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "192.0.2.10";
  host.enumeration = "Ran a port scan and found two services.";
  host.shots = [
    { id: "shot-a", caption: "local.txt" },
    { id: "shot-b", caption: "proof.txt" },
  ];
  host.footholdSteps = [
    {
      id: "step-1",
      text: "",
      shots: [],
      blocks: [
        { id: "b1", kind: "text", text: "Logged in over ssh" },
        { id: "b2", kind: "shot", shotId: "shot-a", caption: "same image again" },
        { id: "b3", kind: "shot", shotId: "shot-c", caption: "shell" },
      ],
    },
  ];
  const counts = reportCounts(report, new Set(["shot-a", "shot-c"]));
  assert.equal(counts.screenshots, 3);
  assert.equal(counts.screenshotsLoaded, 2);
  const base = countWords(report.intro);
  assert.equal(counts.words, base + countWords(host.ip) + 8 + 2 + 4 + 3 + 1);
});

test("the submission manifest handles the empty state", () => {
  const manifest = submissionManifest(blankReport(), "OSCP-OS-12345-Exam-Report", new Set());
  assert.equal(manifest.empty, true);
  assert.equal(manifest.includedShots, 0);
  assert.equal(manifest.zipName, "OSCP-OS-12345-Exam-Report-submission.zip");
  assert.deepEqual(manifest.reportFiles, [
    "OSCP-OS-12345-Exam-Report.pdf",
    "OSCP-OS-12345-Exam-Report.html",
    "OSCP-OS-12345-Exam-Report.md",
  ]);
  assert.match(manifest.note, /No screenshots yet/);
  assert.match(submissionReadme(manifest), /Screenshots: none yet/);
});

test("the submission manifest names screenshots by figure and flags missing images", () => {
  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "192.0.2.10";
  host.shots = [
    { id: "shot-a", caption: "local.txt on target" },
    { id: "shot-b", caption: "" },
  ];
  const manifest = submissionManifest(report, "OSCP-OS-12345-Exam-Report", new Set(["shot-a"]));
  assert.equal(manifest.empty, false);
  assert.equal(manifest.shots.length, 2);
  assert.equal(manifest.shots[0].path, "screenshots/figure-01-local-txt-on-target.jpg");
  assert.equal(manifest.shots[0].present, true);
  assert.equal(manifest.shots[1].path, "screenshots/figure-02.jpg");
  assert.equal(manifest.shots[1].present, false);
  assert.equal(manifest.includedShots, 1);
  assert.equal(manifest.missingShots, 1);
  assert.match(manifest.note, /1 of 2 screenshots/);
  const readme = submissionReadme(manifest);
  assert.match(readme, /screenshots\/figure-01-local-txt-on-target\.jpg/);
  assert.equal(readme.includes("figure-02.jpg"), false);
});

test("unsafe archive paths are rejected", () => {
  assert.equal(safeZipPath("../x"), null);
  assert.equal(safeZipPath("a/../../x"), null);
  assert.equal(safeZipPath("/abs"), "abs");
  assert.equal(safeZipPath("screenshots/figure-01.jpg"), "screenshots/figure-01.jpg");
});

test("crc32 matches the known check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("the ZIP writer produces an archive that unzip can read", () => {
  const encoder = new TextEncoder();
  const zip = buildZip([
    { path: "report.md", data: encoder.encode("# Report\n") },
    { path: "screenshots/figure-01.jpg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) },
    { path: "../escape.txt", data: encoder.encode("no") },
  ]);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  const dir = mkdtempSync(join(tmpdir(), "oscp-zip-"));
  const file = join(dir, "bundle.zip");
  writeFileSync(file, zip);
  const listing = execFileSync("unzip", ["-Z1", file], { encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(listing, ["report.md", "screenshots/figure-01.jpg"]);
  execFileSync("unzip", ["-tq", file]);
  execFileSync("unzip", ["-oq", file, "-d", dir]);
  assert.equal(readFileSync(join(dir, "report.md"), "utf8"), "# Report\n");
});
