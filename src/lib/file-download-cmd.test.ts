import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  deskFileUrl,
  fileDownloadCommands,
  linuxFileDownloadCommand,
  originFileUrl,
  posixShellQuote,
  windowsCmdQuote,
  windowsFileDownloadCommand,
  FILE_HOST_COPY_SCRIPT,
} from "./transfer-plan.ts";

test("Linux and Windows download commands quote the URL and the save name", () => {
  const url = "http://192.0.2.10/sample.txt";
  assert.equal(linuxFileDownloadCommand(url, "sample.txt"), "curl -o '/tmp/sample.txt' 'http://192.0.2.10/sample.txt'");
  assert.equal(
    windowsFileDownloadCommand(url, "sample.txt"),
    'certutil -urlcache -split -f "http://192.0.2.10/sample.txt" "C:\\Users\\Public\\sample.txt"',
  );
  const nested = fileDownloadCommands("http://192.0.2.10:8080/custom/mine.txt", "dir/mine.txt");
  assert.equal(nested.linux, "curl -o '/tmp/mine.txt' 'http://192.0.2.10:8080/custom/mine.txt'");
  assert.equal(
    nested.windows,
    'certutil -urlcache -split -f "http://192.0.2.10:8080/custom/mine.txt" "C:\\Users\\Public\\mine.txt"',
  );
});

test("download command quoting survives spaces, quotes, and shell metacharacters", () => {
  assert.equal(posixShellQuote("sample.txt"), "'sample.txt'");
  assert.equal(posixShellQuote("a'b.txt"), `'a'\\''b.txt'`);
  assert.equal(windowsCmdQuote('a"b.txt'), '"a""b.txt"');
  const linux = linuxFileDownloadCommand("http://192.0.2.10/a&b.txt", "a&b.txt");
  assert.equal(linux, "curl -o '/tmp/a&b.txt' 'http://192.0.2.10/a&b.txt'");
  const windows = windowsFileDownloadCommand("http://192.0.2.10/a&b.txt", 'say "hi".txt');
  assert.equal(
    windows,
    'certutil -urlcache -split -f "http://192.0.2.10/a&b.txt" "C:\\Users\\Public\\say ""hi"".txt"',
  );
  const spaced = linuxFileDownloadCommand("http://192.0.2.10/my file.txt", "my file.txt");
  assert.equal(spaced, "curl -o '/tmp/my file.txt' 'http://192.0.2.10/my file.txt'");
});

test("file URLs follow the opened origin or the desk host and port", () => {
  assert.equal(originFileUrl("http://192.0.2.10", "/sample.txt"), "http://192.0.2.10/sample.txt");
  assert.equal(originFileUrl("http://192.0.2.10:8080", "/custom/sample.txt"), "http://192.0.2.10:8080/custom/sample.txt");
  assert.equal(originFileUrl("http://127.0.0.1", "/sample.txt"), "http://127.0.0.1/sample.txt");
  assert.equal(originFileUrl("http://192.0.2.10", "/a%26b.txt"), "http://192.0.2.10/a%26b.txt");
  assert.equal(originFileUrl("http://192.0.2.10", "https://evil.example/sample.txt"), null);
  assert.equal(originFileUrl("ftp://192.0.2.10", "/sample.txt"), null);
  assert.equal(deskFileUrl("192.0.2.10", "80", "sample.txt"), "http://192.0.2.10:80/sample.txt");
  assert.equal(deskFileUrl("192.0.2.10", "80", "custom/mine.txt"), "http://192.0.2.10:80/custom/mine.txt");
  assert.equal(deskFileUrl("192.0.2.10", "8080", "a&b.txt"), "http://192.0.2.10:8080/a%26b.txt");
  assert.equal(deskFileUrl("127.0.0.1", "80", "sample.txt"), null);
  assert.equal(deskFileUrl("192.0.2.10", "80", "../sample.txt"), null);
});

test("the file host copy script matches the TypeScript command builders", () => {
  const buttons: { attrs: Record<string, string>; title: string }[] = [];
  const document = {
    querySelectorAll(selector: string) {
      if (selector !== "button.copy-cmd") return [];
      return buttons.map((button) => ({
        getAttribute(name: string) {
          return button.attrs[name] ?? null;
        },
        setAttribute(name: string, value: string) {
          if (name === "title") button.title = value;
        },
      }));
    },
    addEventListener() {},
    createElement() {
      return {};
    },
    body: { appendChild() {}, removeChild() {} },
  };
  buttons.push({
    attrs: { "data-href": "/sample.txt", "data-name": "sample.txt", "data-os": "linux", "data-label": "Linux" },
    title: "",
  });
  buttons.push({
    attrs: { "data-href": "/a%26b.txt", "data-name": "a&b.txt", "data-os": "windows", "data-label": "Windows" },
    title: "",
  });
  vm.runInNewContext(FILE_HOST_COPY_SCRIPT, {
    window: { location: { origin: "http://192.0.2.10", protocol: "http:", host: "192.0.2.10" }, setTimeout() {} },
    document,
    navigator: {},
  });
  const linuxUrl = originFileUrl("http://192.0.2.10", "/sample.txt");
  const windowsUrl = originFileUrl("http://192.0.2.10", "/a%26b.txt");
  assert.ok(linuxUrl);
  assert.ok(windowsUrl);
  assert.equal(buttons[0]?.title, linuxFileDownloadCommand(linuxUrl, "sample.txt"));
  assert.equal(buttons[1]?.title, windowsFileDownloadCommand(windowsUrl, "a&b.txt"));
});

test("the file host copy script builds commands from the page origin", () => {
  assert.match(FILE_HOST_COPY_SCRIPT, /window\.location\.origin/);
  assert.match(FILE_HOST_COPY_SCRIPT, /navigator\.clipboard/);
  assert.match(FILE_HOST_COPY_SCRIPT, /execCommand\("copy"\)/);
  assert.match(FILE_HOST_COPY_SCRIPT, /curl -o /);
  assert.match(FILE_HOST_COPY_SCRIPT, /certutil -urlcache -split -f /);
  assert.match(FILE_HOST_COPY_SCRIPT, /Copied/);
  assert.doesNotMatch(FILE_HOST_COPY_SCRIPT, /innerHTML/);
  assert.doesNotMatch(FILE_HOST_COPY_SCRIPT, /eval\(/);
  assert.doesNotMatch(FILE_HOST_COPY_SCRIPT, /https?:\/\//);
  const panel = readFileSync(new URL("../components/uploads-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /fileDownloadCommands/);
  assert.match(panel, /deskFileUrl/);
  assert.match(panel, />Linux</);
  assert.match(panel, />Windows</);
  assert.match(panel, /execCommand\("copy"\)/);
  assert.match(panel, /Copied/);
});
