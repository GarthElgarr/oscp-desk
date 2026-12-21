import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pickAsset, STANDARD_UPLOADS } from "./peas.ts";
import {
  DEFAULT_PIVOT_ARCH,
  PIVOT_AGENT_ARCHES,
  PIVOT_AGENT_NAMES,
  defaultPivotArch,
  isPivotAgent,
  normalizePivotArch,
  normalizePivotArchConfig,
  pivotAssetPattern,
} from "./pivot-arch.ts";
import { pivotArchConfigPath, readPivotArch, writePivotArch } from "./pivot-arch.server.ts";

const CHISEL_ASSETS = [
  "chisel_1.12.0_checksums.txt",
  "chisel_1.12.0_darwin_amd64.gz",
  "chisel_1.12.0_linux_386.deb",
  "chisel_1.12.0_linux_386.gz",
  "chisel_1.12.0_linux_amd64.deb",
  "chisel_1.12.0_linux_amd64.gz",
  "chisel_1.12.0_linux_arm64.gz",
  "chisel_1.12.0_linux_armv5.gz",
  "chisel_1.12.0_linux_armv6.gz",
  "chisel_1.12.0_linux_armv7.gz",
  "chisel_1.12.0_windows_386.zip",
  "chisel_1.12.0_windows_amd64.zip",
  "chisel_1.12.0_windows_arm64.zip",
];

const LIGOLO_ASSETS = [
  "ligolo-ng_agent_0.9.3_darwin_amd64.tar.gz",
  "ligolo-ng_agent_0.9.3_linux_amd64.tar.gz",
  "ligolo-ng_agent_0.9.3_linux_arm64.tar.gz",
  "ligolo-ng_agent_0.9.3_linux_armv6.tar.gz",
  "ligolo-ng_agent_0.9.3_linux_armv7.tar.gz",
  "ligolo-ng_agent_0.9.3_windows_amd64.zip",
  "ligolo-ng_agent_0.9.3_windows_arm64.zip",
  "ligolo-ng_proxy_0.9.3_linux_amd64.tar.gz",
  "ligolo-ng_proxy_0.9.3_linux_arm64.tar.gz",
  "ligolo-ng_proxy_0.9.3_windows_amd64.zip",
];

test("pivot agents default to amd64 and keep the served file names", () => {
  assert.equal(DEFAULT_PIVOT_ARCH, "amd64");
  assert.deepEqual(defaultPivotArch(), {
    chisel_agent: "amd64",
    "chisel_agent.exe": "amd64",
    ligolo_agent: "amd64",
    "ligolo_agent.exe": "amd64",
  });
  assert.deepEqual(PIVOT_AGENT_NAMES, [
    "chisel_agent",
    "chisel_agent.exe",
    "ligolo_agent",
    "ligolo_agent.exe",
  ]);
  for (const name of [
    "linpeas.sh",
    "winPEASx64.exe",
    "accesschk.exe",
    "pspy64",
    "GodPotato-NET4.exe",
    "SharpHound.exe",
  ]) {
    assert.equal(isPivotAgent(name), false);
    assert.equal(pivotAssetPattern(name, "amd64"), null);
    assert.equal(pivotAssetPattern(name, "arm64"), null);
  }
});

test("the amd64 asset patterns stay the ones on the standard uploads", () => {
  for (const item of STANDARD_UPLOADS) {
    if (item.pack === "raw" || !isPivotAgent(item.name)) {
      assert.equal(isPivotAgent(item.name), false);
      continue;
    }
    assert.equal(isPivotAgent(item.name), true);
    assert.equal(item.asset, pivotAssetPattern(item.name, "amd64"));
  }
});

test("each published architecture maps to one release asset and rejects the others", () => {
  const expect: Record<string, Record<string, string>> = {
    chisel_agent: {
      amd64: "chisel_1.12.0_linux_amd64.gz",
      "386": "chisel_1.12.0_linux_386.gz",
      arm64: "chisel_1.12.0_linux_arm64.gz",
      armv5: "chisel_1.12.0_linux_armv5.gz",
      armv6: "chisel_1.12.0_linux_armv6.gz",
      armv7: "chisel_1.12.0_linux_armv7.gz",
    },
    "chisel_agent.exe": {
      amd64: "chisel_1.12.0_windows_amd64.zip",
      "386": "chisel_1.12.0_windows_386.zip",
      arm64: "chisel_1.12.0_windows_arm64.zip",
    },
    ligolo_agent: {
      amd64: "ligolo-ng_agent_0.9.3_linux_amd64.tar.gz",
      arm64: "ligolo-ng_agent_0.9.3_linux_arm64.tar.gz",
      armv6: "ligolo-ng_agent_0.9.3_linux_armv6.tar.gz",
      armv7: "ligolo-ng_agent_0.9.3_linux_armv7.tar.gz",
    },
    "ligolo_agent.exe": {
      amd64: "ligolo-ng_agent_0.9.3_windows_amd64.zip",
      arm64: "ligolo-ng_agent_0.9.3_windows_arm64.zip",
    },
  };
  for (const agent of PIVOT_AGENT_ARCHES) {
    const assets = agent.name.startsWith("chisel") ? CHISEL_ASSETS : LIGOLO_ASSETS;
    for (const arch of agent.arches) {
      const pattern = pivotAssetPattern(agent.name, arch.id);
      assert.ok(pattern);
      assert.equal(pickAsset(assets, pattern ?? ""), expect[agent.name]?.[arch.id]);
    }
  }
  assert.equal(pivotAssetPattern("ligolo_agent", "386"), null);
  assert.equal(pivotAssetPattern("ligolo_agent", "armv5"), null);
  assert.equal(pivotAssetPattern("ligolo_agent.exe", "386"), null);
  assert.equal(pivotAssetPattern("ligolo_agent.exe", "armv7"), null);
  assert.equal(pivotAssetPattern("chisel_agent.exe", "armv7"), null);
  assert.equal(pivotAssetPattern("chisel_agent.exe", "armv5"), null);
  for (const name of PIVOT_AGENT_NAMES) assert.equal(pivotAssetPattern(name, "arm"), null);
  assert.equal(
    pickAsset(CHISEL_ASSETS, pivotAssetPattern("chisel_agent", "arm64") ?? ""),
    "chisel_1.12.0_linux_arm64.gz",
  );
  assert.equal(
    pickAsset(CHISEL_ASSETS, pivotAssetPattern("chisel_agent", "armv6") ?? ""),
    "chisel_1.12.0_linux_armv6.gz",
  );
  assert.notEqual(
    pickAsset(LIGOLO_ASSETS, pivotAssetPattern("ligolo_agent", "amd64") ?? ""),
    "ligolo-ng_proxy_0.9.3_linux_amd64.tar.gz",
  );
});

test("an unpublished or unknown architecture falls back to amd64", () => {
  assert.equal(normalizePivotArch("chisel_agent", "armv7"), "armv7");
  assert.equal(normalizePivotArch("chisel_agent.exe", "386"), "386");
  assert.equal(normalizePivotArch("ligolo_agent", "arm64"), "arm64");
  assert.equal(normalizePivotArch("ligolo_agent.exe", "arm64"), "arm64");
  assert.equal(normalizePivotArch("ligolo_agent", "386"), "amd64");
  assert.equal(normalizePivotArch("ligolo_agent.exe", "armv7"), "amd64");
  assert.equal(normalizePivotArch("chisel_agent.exe", "armv5"), "amd64");
  assert.equal(normalizePivotArch("chisel_agent", "arm"), "amd64");
  assert.equal(normalizePivotArch("chisel_agent", 64), "amd64");
  assert.equal(normalizePivotArch("linpeas.sh", "arm64"), "amd64");
  assert.deepEqual(
    normalizePivotArchConfig({
      chisel_agent: "armv7",
      "chisel_agent.exe": "386",
      ligolo_agent: "nope",
      "ligolo_agent.exe": "arm64",
      "linpeas.sh": "arm64",
    }),
    {
      chisel_agent: "armv7",
      "chisel_agent.exe": "386",
      ligolo_agent: "amd64",
      "ligolo_agent.exe": "arm64",
    },
  );
  assert.deepEqual(normalizePivotArchConfig(null), defaultPivotArch());
  assert.deepEqual(normalizePivotArchConfig("amd64"), defaultPivotArch());
});

test("pivot architectures persist in the env-selected config and ignore a bad file", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "oscp-pivot-arch-"));
  const configPath = path.join(home, "pivot-arch.json");
  const previous = process.env.OSCP_PIVOT_ARCH_CONFIG;
  process.env.OSCP_PIVOT_ARCH_CONFIG = configPath;
  try {
    assert.equal(pivotArchConfigPath(), configPath);
    assert.deepEqual(await readPivotArch(), defaultPivotArch());
    const saved = await writePivotArch({
      chisel_agent: "arm64",
      "chisel_agent.exe": "386",
      ligolo_agent: "armv6",
      "ligolo_agent.exe": "not-a-real-arch",
    });
    assert.deepEqual(saved, {
      chisel_agent: "arm64",
      "chisel_agent.exe": "386",
      ligolo_agent: "armv6",
      "ligolo_agent.exe": "amd64",
    });
    assert.deepEqual(await readPivotArch(), saved);
    const raw = await readFile(configPath, "utf8");
    assert.match(raw, /"chisel_agent": "arm64"/);
    assert.doesNotMatch(raw, /linpeas/);
    assert.equal((await stat(configPath)).mode & 0o777, 0o600);
    const { writeFile } = await import("node:fs/promises");
    await writeFile(configPath, "{", { mode: 0o600 });
    assert.deepEqual(await readPivotArch(), defaultPivotArch());
  } finally {
    if (previous === undefined) delete process.env.OSCP_PIVOT_ARCH_CONFIG;
    else process.env.OSCP_PIVOT_ARCH_CONFIG = previous;
    await rm(home, { recursive: true, force: true });
  }
});

test("the default pivot config path is gitignored", () => {
  const previous = process.env.OSCP_PIVOT_ARCH_CONFIG;
  delete process.env.OSCP_PIVOT_ARCH_CONFIG;
  try {
    assert.equal(path.basename(pivotArchConfigPath()), "pivot-arch.json");
    assert.equal(path.basename(path.dirname(pivotArchConfigPath())), "data");
  } finally {
    if (previous !== undefined) process.env.OSCP_PIVOT_ARCH_CONFIG = previous;
  }
  const ignore = readFileSync(new URL("../../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^data\/pivot-arch\.json$/m);
  const panel = readFileSync(new URL("../components/uploads-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /PIVOT_AGENT_ARCHES/);
  assert.match(panel, /LINUX AGENTS/);
  assert.match(panel, /WINDOWS AGENTS/);
  assert.match(panel, /set-pivot-arch/);
  assert.match(panel, /Update standard files/);
});
