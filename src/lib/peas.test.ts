import assert from "node:assert/strict";
import test from "node:test";
import { STANDARD_UPLOADS, peasBytesOk, peasHostOk, pickAsset } from "./peas.ts";
import { TRANSFER_PRESETS } from "./transfer-plan.ts";

test("GitHub and Sysinternals hosts are accepted", () => {
  assert.equal(peasHostOk("https://github.com/peass-ng/PEASS-ng/releases/latest/download/linpeas.sh"), true);
  assert.equal(peasHostOk("https://objects.githubusercontent.com/github-production-release-asset-1/linpeas.sh"), true);
  assert.equal(peasHostOk("https://release-assets.githubusercontent.com/accesschk.exe"), true);
  assert.equal(peasHostOk("https://api.github.com/repos/jpillora/chisel/releases/latest"), true);
  assert.equal(peasHostOk("https://live.sysinternals.com/accesschk.exe"), true);
  assert.equal(peasHostOk("https://download.sysinternals.com/files/SysinternalsSuite.zip"), true);
  assert.equal(peasHostOk("https://example.com/linpeas.sh"), false);
  assert.equal(peasHostOk("http://github.com/linpeas.sh"), false);
  assert.equal(peasHostOk("http://live.sysinternals.com/accesschk.exe"), false);
  assert.equal(peasHostOk("https://evil.live.sysinternals.com/accesschk.exe"), false);
  assert.equal(peasHostOk("https://live.sysinternals.com.evil.example/accesschk.exe"), false);
  assert.equal(peasHostOk("https://github.com.evil.example/linpeas.sh"), false);
  assert.equal(peasHostOk("https://not-sysinternals.com/accesschk.exe"), false);
});

test("accesschk.exe is a standard upload and is not fetched by this test", () => {
  const item = STANDARD_UPLOADS.find((row) => row.name === "accesschk.exe");
  assert.ok(item);
  if (!item) return;
  assert.equal(item.pack, "raw");
  if (item.pack !== "raw") return;
  assert.equal(item.url, "https://live.sysinternals.com/accesschk.exe");
  assert.equal(peasHostOk(item.url), true);
  const exe = new Uint8Array(80);
  exe[0] = 0x4d;
  exe[1] = 0x5a;
  assert.equal(peasBytesOk("accesschk.exe", 9000, exe), true);
});

test("an HTML page is not saved as a transfer file", () => {
  const html = new TextEncoder().encode("<!DOCTYPE html><html>");
  assert.equal(peasBytesOk("linpeas.sh", 9000, html), false);
  assert.equal(peasBytesOk("winPEASx64.exe", 9000, html), false);
  assert.equal(peasBytesOk("chisel_agent", 9000, html), false);
  const script = new Uint8Array(80);
  script[0] = 0x23;
  assert.equal(peasBytesOk("linpeas.sh", 9000, script), true);
  const exe = new Uint8Array(80);
  exe[0] = 0x4d;
  exe[1] = 0x5a;
  assert.equal(peasBytesOk("chisel_agent.exe", 9000, exe), true);
  assert.equal(peasBytesOk("ligolo_agent.exe", 9000, exe), true);
  assert.equal(peasBytesOk("SharpHound.exe", 9000, exe), true);
  assert.equal(peasBytesOk("SharpHound.exe", 9000, html), false);
  const elf = new Uint8Array(80);
  elf.set([0x7f, 0x45, 0x4c, 0x46]);
  assert.equal(peasBytesOk("chisel_agent", 9000, elf), true);
  assert.equal(peasBytesOk("ligolo_agent", 9000, elf), true);
  assert.equal(peasBytesOk("linpeas.sh", 20, script), false);
});

test("release assets are the 64-bit client or agent, not the proxy", () => {
  const chisel = ["chisel_1.12.0_linux_amd64.gz", "chisel_1.12.0_windows_amd64.zip", "chisel_1.12.0_linux_arm64.gz"];
  assert.equal(pickAsset(chisel, "^chisel_[0-9][0-9.]*_linux_amd64\\.gz$"), "chisel_1.12.0_linux_amd64.gz");
  assert.equal(pickAsset(chisel, "^chisel_[0-9][0-9.]*_windows_amd64\\.zip$"), "chisel_1.12.0_windows_amd64.zip");
  const ligolo = ["ligolo-ng_agent_0.9.2_linux_amd64.tar.gz", "ligolo-ng_proxy_0.9.2_linux_amd64.tar.gz", "ligolo-ng_agent_0.9.2_windows_amd64.zip"];
  assert.equal(pickAsset(ligolo, "^ligolo-ng_agent_[0-9][0-9.]*_linux_amd64\\.tar\\.gz$"), "ligolo-ng_agent_0.9.2_linux_amd64.tar.gz");
  assert.equal(pickAsset(ligolo, "^ligolo-ng_agent_[0-9][0-9.]*_linux_386\\.tar\\.gz$"), null);
});

test("Ligolo and Chisel uploads keep their release assets and use unambiguous names", () => {
  const names = STANDARD_UPLOADS.map((row) => row.name);
  assert.deepEqual(names, [
    "linpeas.sh",
    "winPEASx64.exe",
    "accesschk.exe",
    "chisel_agent",
    "chisel_agent.exe",
    "pspy64",
    "GodPotato-NET4.exe",
    "SharpHound.exe",
    "ligolo_agent",
    "ligolo_agent.exe",
  ]);
  const served = new Set<string>(names);
  for (const old of ["chisel", "chisel.exe", "agent", "agent.exe"]) {
    assert.equal(served.has(old), false);
  }

  const chiselLinux = STANDARD_UPLOADS.find((row) => row.name === "chisel_agent");
  assert.ok(chiselLinux);
  assert.equal(chiselLinux?.pack, "gzip");
  if (!chiselLinux || chiselLinux.pack !== "gzip") return;
  assert.equal(chiselLinux.repo, "jpillora/chisel");
  assert.equal(chiselLinux.asset, "^chisel_[0-9][0-9.]*_linux_amd64\\.gz$");

  const chiselWindows = STANDARD_UPLOADS.find((row) => row.name === "chisel_agent.exe");
  assert.ok(chiselWindows);
  assert.equal(chiselWindows?.pack, "zip");
  if (!chiselWindows || chiselWindows.pack !== "zip") return;
  assert.equal(chiselWindows.repo, "jpillora/chisel");
  assert.equal(chiselWindows.asset, "^chisel_[0-9][0-9.]*_windows_amd64\\.zip$");

  const ligoloLinux = STANDARD_UPLOADS.find((row) => row.name === "ligolo_agent");
  assert.ok(ligoloLinux);
  assert.equal(ligoloLinux?.pack, "tar");
  if (!ligoloLinux || ligoloLinux.pack !== "tar") return;
  assert.equal(ligoloLinux.repo, "nicocha30/ligolo-ng");
  assert.equal(ligoloLinux.asset, "^ligolo-ng_agent_[0-9][0-9.]*_linux_amd64\\.tar\\.gz$");

  const ligoloWindows = STANDARD_UPLOADS.find((row) => row.name === "ligolo_agent.exe");
  assert.ok(ligoloWindows);
  assert.equal(ligoloWindows?.pack, "zip");
  if (!ligoloWindows || ligoloWindows.pack !== "zip") return;
  assert.equal(ligoloWindows.repo, "nicocha30/ligolo-ng");
  assert.equal(ligoloWindows.asset, "^ligolo-ng_agent_[0-9][0-9.]*_windows_amd64\\.zip$");

  assert.deepEqual(
    TRANSFER_PRESETS.filter((item) => item.id === "chisel" || item.id === "chisel-win").map((item) => [item.id, item.file]),
    [
      ["chisel", "chisel_agent"],
      ["chisel-win", "chisel_agent.exe"],
    ],
  );
  assert.deepEqual(
    TRANSFER_PRESETS.filter((item) => item.id === "sharphound").map((item) => [item.id, item.file]),
    [["sharphound", "SharpHound.exe"]],
  );
});

test("SharpHound.exe is the non-debug Windows zip from the latest release", () => {
  const item = STANDARD_UPLOADS.find((row) => row.name === "SharpHound.exe");
  assert.ok(item);
  assert.equal(item?.pack, "zip");
  if (!item || item.pack !== "zip") return;
  assert.equal(item.repo, "SpecterOps/SharpHound");
  assert.equal(item.asset, "^SharpHound_v[0-9][0-9.]*_windows_x86\\.zip$");

  const latest = [
    "SharpHound_v2.18.0+debug_windows_x86.zip",
    "SharpHound_v2.18.0+debug_windows_x86.zip.sha256",
    "SharpHound_v2.18.0_windows_x86.zip",
    "SharpHound_v2.18.0_windows_x86.zip.sha256",
    "version.txt",
  ];
  assert.equal(pickAsset(latest, item.asset), "SharpHound_v2.18.0_windows_x86.zip");
  assert.equal(pickAsset(["SharpHound_v2.18.0+debug_windows_x86.zip", "version.txt"], item.asset), null);
  assert.equal(
    pickAsset(
      ["SharpHound_v2.17.1_windows_x86.zip", "SharpHound_v2.17.1+debug_windows_x86.zip"],
      item.asset,
    ),
    "SharpHound_v2.17.1_windows_x86.zip",
  );

  const exe = new Uint8Array(80);
  exe[0] = 0x4d;
  exe[1] = 0x5a;
  assert.equal(peasBytesOk("SharpHound.exe", 1_371_648, exe), true);
  assert.equal(peasBytesOk("SharpHound.exe", 200, exe), false);
});
