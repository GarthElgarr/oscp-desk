import assert from "node:assert/strict";
import test from "node:test";
import {
  INSTALL_PACKAGES,
  INSTALL_TOOL_LABELS,
  KERBRUTE_PATH,
  TOOL_CHECKS,
  kerbruteAsset,
  kerbruteInstallScript,
  kerbruteUrl,
  manualInstallCommand,
} from "./install-tools.ts";

test("kerbrute is not an apt package but is still labelled and checked", () => {
  assert.equal((INSTALL_PACKAGES as readonly string[]).includes("kerbrute"), false);
  assert.ok(INSTALL_TOOL_LABELS.includes("kerbrute"));
  assert.ok(TOOL_CHECKS.some((check) => check.label === "kerbrute" && "bin" in check && check.bin === "kerbrute"));
});

test("kerbruteAsset maps uname -m to a v1.0.3 release asset and skips arm", () => {
  assert.equal(kerbruteAsset("x86_64"), "kerbrute_linux_amd64");
  assert.equal(kerbruteAsset("amd64\n"), "kerbrute_linux_amd64");
  assert.equal(kerbruteAsset("i686"), "kerbrute_linux_386");
  assert.equal(kerbruteAsset("aarch64"), null);
  assert.equal(kerbruteAsset("arm64"), null);
  assert.equal(kerbruteUrl("kerbrute_linux_amd64"), "https://github.com/ropnop/kerbrute/releases/download/v1.0.3/kerbrute_linux_amd64");
});

test("manualInstallCommand downloads the release binary and does not apt-install kerbrute", () => {
  const command = manualInstallCommand();
  const aptPart = command.split(" && ").find((part) => part.includes("apt-get install"));
  assert.ok(aptPart);
  assert.doesNotMatch(aptPart, /\bkerbrute\b/);
  assert.ok(command.includes("https://github.com/ropnop/kerbrute/releases/download/v1.0.3/$a"));
  assert.ok(command.includes("a=kerbrute_linux_amd64"));
  assert.ok(command.includes(KERBRUTE_PATH));
  assert.match(command, /chmod 0755/);
  assert.match(command, /gzip -dkf \/usr\/share\/wordlists\/rockyou\.txt\.gz/);
  assert.equal(command.includes(kerbruteInstallScript()), true);
  assert.equal(kerbruteInstallScript().includes("'"), false);
});
