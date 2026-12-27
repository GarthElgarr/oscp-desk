import assert from "node:assert/strict";
import { lstatSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { deskToken, guardNodeRequest } from "./api-guard.server.ts";
import {
  defaultNmapOutputDir,
  nmapOutputDir,
  readNmapOutputConfig,
  readNmapOutputState,
  resetNmapOutputFolder,
  setNmapOutputFolder,
  validateNmapOutputFolder,
} from "./nmap-output.server.ts";
import { listScanNames, nmapRequest, readScanXml } from "./nmap-scan.server.ts";

const SAMPLE_XML = `<?xml version="1.0"?>
<nmaprun>
  <host>
    <status state="up"/>
    <address addr="10.10.10.5" addrtype="ipv4"/>
    <ports>
      <port protocol="tcp" portid="80"><state state="open"/><service name="http"/></port>
    </ports>
  </host>
</nmaprun>
`;

test("the nmap output config is gitignored", () => {
  const ignore = readFileSync(new URL("../../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^data\/nmap-output-config\.json$/m);
});

test("folder validation rejects traversal, system dirs, and relative paths", () => {
  const relative = validateNmapOutputFolder("exam/box1/scans");
  const dots = validateNmapOutputFolder("/tmp/../etc");
  const nul = validateNmapOutputFolder("/tmp/a\0b");
  const root = validateNmapOutputFolder("/");
  const etc = validateNmapOutputFolder("/etc");
  const usr = validateNmapOutputFolder("/usr/local/share");
  const proc = validateNmapOutputFolder("/proc/self");
  const bin = validateNmapOutputFolder("/bin");
  assert.ok("error" in relative);
  assert.ok("error" in dots);
  assert.ok("error" in nul);
  assert.ok("error" in root);
  assert.ok("error" in etc);
  assert.ok("error" in usr);
  assert.ok("error" in proc);
  assert.ok("error" in bin);
  if ("error" in relative) assert.match(relative.error, /absolute path/);
  if ("error" in dots) assert.match(dots.error, /\.\./);
  if ("error" in nul) assert.match(nul.error, /NUL/);
  if ("error" in root) assert.match(root.error, /filesystem root/);
  if ("error" in etc) assert.match(etc.error, /system directory/);

  const tmp = validateNmapOutputFolder("/tmp/oscp-nmap-scans");
  assert.ok(!("error" in tmp));
  if (!("error" in tmp)) assert.equal(tmp.path, "/tmp/oscp-nmap-scans");

  const home = validateNmapOutputFolder("~/exam/box1/scans");
  assert.ok(!("error" in home));
  if (!("error" in home)) assert.equal(home.path, path.join(homedir(), "exam", "box1", "scans"));
});

test("saving a custom folder lists XML from that folder, and reset returns to scans/", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "oscp-nmap-out-"));
  const folder = path.join(home, "box1", "scans");
  const previous = process.env.OSCP_NMAP_OUTPUT_CONFIG;
  process.env.OSCP_NMAP_OUTPUT_CONFIG = path.join(home, "config.json");
  try {
    const unset = readNmapOutputState();
    assert.equal(unset.isCustom, false);
    assert.equal(unset.folder, defaultNmapOutputDir());
    assert.equal(unset.defaultFolder, defaultNmapOutputDir());
    assert.equal(nmapOutputDir(), defaultNmapOutputDir());

    const relative = setNmapOutputFolder("relative/scans");
    assert.ok("error" in relative);
    assert.equal(readNmapOutputConfig().folder, "");

    const saved = setNmapOutputFolder(folder);
    assert.ok(!("error" in saved));
    if ("error" in saved) return;
    assert.equal(saved.isCustom, true);
    assert.equal(saved.folder, folder);
    assert.equal((lstatSync(folder).mode & 0o777) === 0o700, true);
    assert.equal(readNmapOutputConfig().folder, folder);
    assert.equal((lstatSync(process.env.OSCP_NMAP_OUTPUT_CONFIG).mode & 0o777) === 0o600, true);

    writeFileSync(path.join(folder, "quick.xml"), SAMPLE_XML);
    writeFileSync(path.join(folder, "quick.nmap"), "Nmap scan report for 10.10.10.5\n");
    writeFileSync(path.join(folder, "notes.txt"), "ignore");
    assert.deepEqual(listScanNames(), ["quick"]);
    assert.equal(readScanXml("quick")?.includes("<nmaprun"), true);
    assert.equal(readScanXml("../quick"), null);

    const scan = nmapRequest({ profile: "quick", target: "10.10.10.5", name: "quick" });
    assert.ok(!("error" in scan));
    if (!("error" in scan)) {
      assert.equal(scan.args[scan.args.indexOf("-oA") + 1], path.join(folder, "quick"));
    }

    const tildeHome = path.join(home, "from-home");
    mkdirSync(tildeHome, { recursive: true });
    const previousHome = process.env.HOME;
    process.env.HOME = home;
    try {
      const fromTilde = setNmapOutputFolder("~/from-home");
      assert.ok(!("error" in fromTilde));
      if (!("error" in fromTilde)) assert.equal(fromTilde.folder, tildeHome);
    } finally {
      if (previousHome === undefined) delete process.env.HOME;
      else process.env.HOME = previousHome;
    }

    const cleared = resetNmapOutputFolder();
    assert.equal(cleared.isCustom, false);
    assert.equal(cleared.folder, defaultNmapOutputDir());
    assert.equal(readNmapOutputConfig().folder, "");
    assert.equal(listScanNames().includes("quick") && nmapOutputDir() === folder, false);
  } finally {
    if (previous === undefined) delete process.env.OSCP_NMAP_OUTPUT_CONFIG;
    else process.env.OSCP_NMAP_OUTPUT_CONFIG = previous;
    await rm(home, { recursive: true, force: true });
  }
});

test("the nmap API is loopback-only like the other desk routes", () => {
  const token = deskToken();
  const base = { url: "/api/nmap", listenPort: 81, contentType: undefined as string | undefined };
  assert.equal(guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token }), null);
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "127.0.0.1:81", origin: undefined, token: undefined })?.status,
    401,
  );
  assert.equal(
    guardNodeRequest({ ...base, method: "GET", host: "evil.example:81", origin: undefined, token })?.status,
    403,
  );
  assert.equal(
    guardNodeRequest({
      ...base,
      method: "POST",
      host: "10.10.14.5:81",
      origin: undefined,
      contentType: "application/json",
      token,
    })?.status,
    403,
  );
  assert.equal(
    guardNodeRequest({
      ...base,
      method: "POST",
      host: "127.0.0.1:81",
      origin: "http://evil.example:81",
      contentType: "application/json",
      token,
    })?.status,
    403,
  );
  const route = readFileSync(new URL("../routes/api/nmap.ts", import.meta.url), "utf8");
  assert.match(route, /readJsonBody/);
  assert.match(route, /setNmapOutputFolder/);
  assert.match(route, /resetNmapOutputFolder/);
  assert.match(route, /readNmapOutputState/);
});
