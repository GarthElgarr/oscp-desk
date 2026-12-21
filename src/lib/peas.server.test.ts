import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { peasBytesOk } from "./peas.ts";
import { unpack } from "./peas.server.ts";

const run = promisify(execFile);

function peBytes(size = 9000): Buffer {
  const bytes = Buffer.alloc(size, 0);
  bytes[0] = 0x4d;
  bytes[1] = 0x5a;
  return bytes;
}

async function zipWith(entries: { name: string; data: Buffer }[]): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "oscp-zip-"));
  try {
    const spec = path.join(dir, "entries.json");
    const archive = path.join(dir, "archive.zip");
    await writeFile(
      spec,
      JSON.stringify(entries.map((entry) => ({ name: entry.name, data: entry.data.toString("base64") }))),
    );
    await run("python3", [
      "-c",
      `
import json, sys, zipfile, base64
entries = json.load(open(sys.argv[1]))
with zipfile.ZipFile(sys.argv[2], "w") as z:
    for entry in entries:
        z.writestr(entry["name"], base64.b64decode(entry["data"]))
`,
      spec,
      archive,
    ]);
    return await readFile(archive);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("zip unpack keeps SharpHound.exe and drops the other release files", async () => {
  const exe = peBytes(12_000);
  const archive = await zipWith([
    { name: "SharpHound.exe", data: exe },
    { name: "SharpHound.exe.config", data: Buffer.from("<configuration />") },
    { name: "SharpHound.pdb", data: Buffer.alloc(5000, 1) },
    { name: "SharpHound.ps1", data: Buffer.from("# collector") },
  ]);
  const unpacked = await unpack("zip", archive, "SharpHound.exe");
  assert.ok(Buffer.isBuffer(unpacked));
  if (!Buffer.isBuffer(unpacked)) return;
  assert.equal(unpacked.equals(exe), true);
  assert.equal(peasBytesOk("SharpHound.exe", unpacked.length, unpacked.subarray(0, 80)), true);
});

test("zip unpack finds SharpHound.exe in a subdirectory and matches case", async () => {
  const exe = peBytes(11_000);
  const nested = await zipWith([
    { name: "release/SharpHound.exe", data: exe },
    { name: "release/SharpHound.pdb", data: Buffer.alloc(5000, 2) },
  ]);
  const fromDir = await unpack("zip", nested, "SharpHound.exe");
  assert.ok(Buffer.isBuffer(fromDir));
  if (!Buffer.isBuffer(fromDir)) return;
  assert.equal(fromDir.equals(exe), true);

  const lowered = await zipWith([{ name: "sharphound.exe", data: exe }]);
  const fromCase = await unpack("zip", lowered, "SharpHound.exe");
  assert.ok(Buffer.isBuffer(fromCase));
  if (!Buffer.isBuffer(fromCase)) return;
  assert.equal(fromCase.equals(exe), true);
});

test("zip unpack ignores path traversal and still takes a single renamed binary", async () => {
  const exe = peBytes(10_000);
  const sneaky = await zipWith([
    { name: "../SharpHound.exe", data: Buffer.from("not-the-binary") },
    { name: "SharpHound.exe", data: exe },
    { name: "SharpHound.pdb", data: Buffer.alloc(5000, 3) },
  ]);
  const unpacked = await unpack("zip", sneaky, "SharpHound.exe");
  assert.ok(Buffer.isBuffer(unpacked));
  if (!Buffer.isBuffer(unpacked)) return;
  assert.equal(unpacked.equals(exe), true);

  const traversalOnly = await zipWith([{ name: "../SharpHound.exe", data: exe }]);
  const blocked = await unpack("zip", traversalOnly, "SharpHound.exe");
  assert.equal(typeof blocked, "string");

  const chisel = await zipWith([{ name: "chisel.exe", data: exe }]);
  const renamed = await unpack("zip", chisel, "chisel_agent.exe");
  assert.ok(Buffer.isBuffer(renamed));
  if (!Buffer.isBuffer(renamed)) return;
  assert.equal(renamed.equals(exe), true);
});
