import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import {
  CONNECTION_LOG_CAP,
  clearConnectionLog,
  clientIp,
  connectionLog,
  fileHostPostAllowed,
  isLocalFileHostViewer,
  recordConnection,
  serveFileRequest,
} from "./file-host.server.ts";
import { readFileHostConfig } from "./uploads.server.ts";

describe("file host index", { concurrency: false }, () => {
  test("a mapped IPv4 prefix is stripped, and only loopback may see the log", () => {
    assert.equal(clientIp("::ffff:192.0.2.8"), "192.0.2.8");
    assert.equal(clientIp("::FFFF:192.0.2.8"), "192.0.2.8");
    assert.equal(clientIp("::ffff:127.0.0.1"), "127.0.0.1");
    assert.equal(clientIp("::1"), "::1");
    assert.equal(clientIp("192.0.2.8"), "192.0.2.8");
    assert.equal(clientIp(undefined), "");
    assert.equal(isLocalFileHostViewer("127.0.0.1"), true);
    assert.equal(isLocalFileHostViewer("::1"), true);
    assert.equal(isLocalFileHostViewer("::ffff:127.0.0.1"), true);
    assert.equal(isLocalFileHostViewer("::ffff:192.0.2.8"), false);
    assert.equal(isLocalFileHostViewer("192.0.2.8"), false);
    assert.equal(isLocalFileHostViewer(undefined), false);
  });

  test("the connection log keeps the newest entries and drops the oldest", () => {
    clearConnectionLog();
    try {
      assert.equal(CONNECTION_LOG_CAP, 100);
      for (let i = 0; i < CONNECTION_LOG_CAP + 1; i++) {
        recordConnection({
          ip: `::ffff:192.0.2.${i % 200}`,
          at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
          method: i % 2 === 0 ? "GET" : "HEAD",
          path: `/n-${i}`,
          userAgent: i % 3 === 0 ? "" : "curl/8.0",
        });
      }
      const rows = connectionLog();
      assert.equal(rows.length, CONNECTION_LOG_CAP);
      assert.equal(rows[0]?.path, `/n-${CONNECTION_LOG_CAP}`);
      assert.equal(rows[0]?.method, "GET");
      assert.equal(rows[1]?.method, "HEAD");
      assert.equal(rows[0]?.ip, `192.0.2.${CONNECTION_LOG_CAP % 200}`);
      assert.equal(rows[0]?.ip.startsWith("::ffff:"), false);
      assert.equal(rows.at(-1)?.path, "/n-1");
      assert.equal(
        rows.some((row) => row.path === "/n-0"),
        false,
      );
    } finally {
      clearConnectionLog();
    }
  });

  test("local requests render the connection log and remote requests do not", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "oscp-file-host-"));
    const configDir = await mkdtemp(path.join(tmpdir(), "oscp-file-host-config-"));
    process.env.OSCP_UPLOADS = dir;
    process.env.OSCP_FILE_HOST_CONFIG = path.join(configDir, "config.json");
    clearConnectionLog();
    try {
      const empty = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "::ffff:192.0.2.20",
        userAgent: "curl/8.0",
      });
      assert.equal(empty.status, 200);
      assert.equal(empty.headers["x-oscp-files"], "1");
      assert.equal(empty.headers["cache-control"], "no-store");
      assert.equal(empty.headers["content-type"], "text/html; charset=utf-8");
      const emptyBody = String(empty.body);
      assert.match(emptyBody, /The folder is empty/);
      assert.match(emptyBody, /Kerberos Security/);
      assert.doesNotMatch(emptyBody, /<h2>Connections<\/h2>/);
      assert.doesNotMatch(emptyBody, /192\.0\.2\.20/);
      assert.equal(connectionLog()[0]?.ip, "192.0.2.20");
      assert.equal(connectionLog()[0]?.method, "GET");
      assert.equal(connectionLog()[0]?.path, "/");
      assert.equal(connectionLog()[0]?.userAgent, "curl/8.0");
      assert.equal(Number.isNaN(Date.parse(connectionLog()[0]?.at ?? "")), false);

      await writeFile(path.join(dir, "note.txt"), "hello");
      await writeFile(path.join(dir, "a&b.txt"), "amp");

      const downloaded = await serveFileRequest({
        method: "GET",
        url: "/note.txt",
        remoteAddress: "::ffff:192.0.2.21",
        userAgent: `"><img src=x onerror=alert(1)>`,
      });
      assert.equal(downloaded.status, 200);
      assert.equal(downloaded.headers["content-type"], "application/octet-stream");
      assert.equal(downloaded.headers["x-oscp-files"], "1");
      assert.equal(downloaded.headers["cache-control"], "no-store");
      assert.equal(downloaded.headers["content-disposition"], 'attachment; filename="note.txt"');
      assert.equal(downloaded.headers["content-length"], "5");
      assert.equal(Buffer.isBuffer(downloaded.body) ? downloaded.body.toString() : "", "hello");
      assert.equal(connectionLog()[0]?.ip, "192.0.2.21");
      assert.equal(connectionLog()[0]?.path, "/note.txt");

      const head = await serveFileRequest({
        method: "HEAD",
        url: "/note.txt",
        remoteAddress: "192.0.2.22",
        userAgent: undefined,
      });
      assert.equal(head.status, 200);
      assert.equal(head.body, undefined);
      assert.equal(head.headers["x-oscp-files"], "1");
      assert.equal(head.headers["cache-control"], "no-store");
      assert.equal(connectionLog()[0]?.method, "HEAD");
      assert.equal(connectionLog()[0]?.ip, "192.0.2.22");
      assert.equal(connectionLog()[0]?.userAgent, "");

      const missing = await serveFileRequest({
        method: "GET",
        url: "/missing.bin",
        remoteAddress: "::ffff:192.0.2.26",
        userAgent: "curl/8.0",
      });
      assert.equal(missing.status, 404);
      assert.equal(missing.body, "Not found");
      assert.equal(missing.headers["x-oscp-files"], "1");
      assert.equal(connectionLog()[0]?.ip, "192.0.2.26");
      assert.equal(connectionLog()[0]?.path, "/missing.bin");

      const remote = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "192.0.2.23",
        userAgent: "curl/8.0",
      });
      const remoteBody = String(remote.body);
      assert.match(remoteBody, /href="\/note\.txt"/);
      assert.match(remoteBody, /href="\/a%26b\.txt"/);
      assert.match(remoteBody, /a&amp;b\.txt/);
      assert.match(remoteBody, />download</);
      assert.match(remoteBody, />Linux</);
      assert.match(remoteBody, />Windows</);
      assert.match(remoteBody, /data-os="linux"/);
      assert.match(remoteBody, /data-os="windows"/);
      assert.match(remoteBody, /Kerberos Security/);
      assert.match(remoteBody, /<style>/);
      assert.doesNotMatch(remoteBody, /<h2>Connections<\/h2>/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.20/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.21/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.22/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.26/);
      assert.doesNotMatch(remoteBody, /<img/);
      assert.doesNotMatch(remoteBody, /<link\b/i);
      assert.match(remoteBody, /<script>/);
      assert.doesNotMatch(remoteBody, /<script\b[^>]*\bsrc\s*=/i);
      assert.match(remoteBody, /id="file-find"/);
      // The only absolute URL on the page is the Kerberos Security brand link.
      assert.equal(/https?:\/\//.test(remoteBody.replaceAll("https://kerberossecurity.co.uk", "")), false);

      const mappedLocal = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "::ffff:127.0.0.1",
        userAgent: "desk",
      });
      const localBody = String(mappedLocal.body);
      assert.match(localBody, /<h2>Connections<\/h2>/);
      assert.match(localBody, /192\.0\.2\.20/);
      assert.match(localBody, /192\.0\.2\.21/);
      assert.match(localBody, /192\.0\.2\.22/);
      assert.match(localBody, /192\.0\.2\.26/);
      assert.match(localBody, /127\.0\.0\.1/);
      assert.match(localBody, /\/note\.txt/);
      assert.match(localBody, /HEAD/);
      assert.match(localBody, /&lt;img/);
      assert.doesNotMatch(localBody, /::ffff:/);
      assert.doesNotMatch(localBody, /<img/);
      assert.match(localBody, /href="\/note\.txt"/);
      assert.match(localBody, /Kerberos Security/);

      const loopback = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "::1",
        userAgent: "desk",
      });
      assert.match(String(loopback.body), /<h2>Connections<\/h2>/);
      assert.match(String(loopback.body), /::1/);

      const plain = await serveFileRequest({
        method: "HEAD",
        url: "/",
        remoteAddress: "127.0.0.1",
        userAgent: "desk",
      });
      assert.equal(plain.status, 200);
      assert.equal(plain.body, undefined);
      assert.equal(plain.headers["cache-control"], "no-store");
      assert.equal(plain.headers["x-oscp-files"], "1");
      assert.equal(connectionLog()[0]?.method, "HEAD");
      assert.equal(connectionLog()[0]?.ip, "127.0.0.1");
      assert.equal(connectionLog()[0]?.path, "/");

      const before = connectionLog().length;
      const denied = await serveFileRequest({
        method: "POST",
        url: "/",
        remoteAddress: "192.0.2.24",
        userAgent: "nope",
        host: "127.0.0.1",
        origin: "http://127.0.0.1",
        secFetchSite: "same-origin",
        contentType: "application/x-www-form-urlencoded",
        contentLength: "10",
        body: Buffer.from("action=x"),
      });
      assert.equal(denied.status, 403);
      assert.equal(denied.body, "Forbidden");
      assert.equal(denied.headers["x-oscp-files"], "1");
      assert.equal(denied.headers["cache-control"], "no-store");
      assert.equal(connectionLog().length, before);

      const bad = await serveFileRequest({
        method: "GET",
        url: "/%",
        remoteAddress: "::ffff:192.0.2.25",
        userAgent: undefined,
      });
      assert.equal(bad.status, 400);
      assert.equal(bad.body, "Bad path");
      assert.equal(connectionLog()[0]?.ip, "192.0.2.25");
      assert.equal(connectionLog()[0]?.path, "/%");
    } finally {
      clearConnectionLog();
      delete process.env.OSCP_UPLOADS;
      delete process.env.OSCP_FILE_HOST_CONFIG;
      await rm(dir, { recursive: true, force: true });
      await rm(configDir, { recursive: true, force: true });
    }
  });

  test("a custom folder is saved, served, and hidden from remote viewers", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "oscp-file-host-home-"));
    const dir = path.join(home, "uploads");
    const custom = path.join(home, "transfer");
    const created = path.join(home, "made", "later");
    process.env.OSCP_UPLOADS = dir;
    process.env.OSCP_FILE_HOST_CONFIG = path.join(home, "config.json");
    clearConnectionLog();
    try {
      assert.equal(fileHostPostAllowed({ origin: undefined, secFetchSite: undefined, host: "127.0.0.1" }), true);
      assert.equal(fileHostPostAllowed({ origin: "", secFetchSite: "none", host: "127.0.0.1" }), true);
      assert.equal(fileHostPostAllowed({ origin: "http://127.0.0.1", secFetchSite: "same-origin", host: "127.0.0.1" }), true);
      assert.equal(fileHostPostAllowed({ origin: "http://localhost", secFetchSite: "same-origin", host: "localhost:80" }), true);
      assert.equal(fileHostPostAllowed({ origin: "http://[::1]", secFetchSite: "same-origin", host: "[::1]" }), true);
      assert.equal(fileHostPostAllowed({ origin: "http://evil.example", secFetchSite: "cross-site", host: "127.0.0.1" }), false);
      assert.equal(fileHostPostAllowed({ origin: "http://evil.example", secFetchSite: undefined, host: "127.0.0.1" }), false);
      assert.equal(fileHostPostAllowed({ origin: "http://evil.example", secFetchSite: "same-origin", host: "evil.example" }), false);
      assert.equal(fileHostPostAllowed({ origin: "http://127.0.0.1", secFetchSite: "cross-site", host: "127.0.0.1" }), false);
      assert.equal(fileHostPostAllowed({ origin: "http://127.0.0.1", secFetchSite: "same-site", host: "127.0.0.1" }), false);
      assert.equal(fileHostPostAllowed({ origin: "http://127.0.0.1:81", secFetchSite: "same-origin", host: "127.0.0.1" }), false);

      const relative = await postForm({ action: "set-folder", folder: "tmp/transfer" });
      assert.equal(relative.status, 400);
      assert.match(String(relative.body), /absolute path/);
      assert.equal((await readFileHostConfig()).customFolder, "");

      const nul = await postRaw(Buffer.from("action=set-folder&folder=%2Ftmp%2Fbad%00name"), "application/x-www-form-urlencoded");
      assert.equal(nul.status, 400);
      assert.match(String(nul.body), /NUL/);
      assert.equal((await readFileHostConfig()).customFolder, "");

      const root = await postForm({ action: "set-folder", folder: "/" });
      assert.equal(root.status, 400);
      assert.match(String(root.body), /filesystem root/);

      const saved = await postForm({ action: "set-folder", folder: created });
      assert.equal(saved.status, 303);
      assert.equal(saved.headers.location, "/");
      assert.equal(saved.headers["cache-control"], "no-store");
      const made = await lstat(created);
      assert.equal(made.isDirectory(), true);
      assert.equal((await readFileHostConfig()).customFolder, created);
      const stored = JSON.parse(await readFile(process.env.OSCP_FILE_HOST_CONFIG, "utf8")) as { customFolder: string };
      assert.equal(stored.customFolder, created);

      const moved = await postForm({ action: "set-folder", folder: custom });
      assert.equal(moved.status, 303);
      assert.equal((await readFileHostConfig()).customFolder, custom);

      await writeFile(path.join(dir, "note.txt"), "from-default");
      await writeFile(path.join(custom, "note.txt"), "from-custom");
      await writeFile(path.join(custom, "only-custom.txt"), "custom-only");
      await writeFile(path.join(custom, "a&b.txt"), "amp");
      const outside = path.join(home, "secret.txt");
      await writeFile(outside, "secret");
      await symlink(outside, path.join(custom, "link.txt"));
      await symlink(home, path.join(custom, "out"));

      const uploaded = await postFiles({ target: "custom" }, [{ name: "dropped.txt", bytes: Buffer.from("uploaded") }]);
      assert.equal(uploaded.status, 303);
      assert.equal(await readFile(path.join(custom, "dropped.txt"), "utf8"), "uploaded");
      await assert.rejects(readFile(path.join(dir, "dropped.txt"), "utf8"));

      const viaCustom = await serveFileRequest({
        method: "GET",
        url: "/custom/dropped.txt",
        remoteAddress: "192.0.2.30",
        userAgent: "wget",
      });
      assert.equal(viaCustom.status, 200);
      assert.equal(viaCustom.headers["x-oscp-files"], "1");
      assert.equal(viaCustom.headers["cache-control"], "no-store");
      assert.equal(Buffer.isBuffer(viaCustom.body) ? viaCustom.body.toString() : "", "uploaded");

      const viaFallback = await serveFileRequest({
        method: "GET",
        url: "/dropped.txt",
        remoteAddress: "192.0.2.31",
        userAgent: "curl/8.0",
      });
      assert.equal(Buffer.isBuffer(viaFallback.body) ? viaFallback.body.toString() : "", "uploaded");

      const collision = await serveFileRequest({
        method: "GET",
        url: "/note.txt",
        remoteAddress: "192.0.2.32",
        userAgent: "curl/8.0",
      });
      assert.equal(Buffer.isBuffer(collision.body) ? collision.body.toString() : "", "from-default");
      const customNote = await serveFileRequest({
        method: "GET",
        url: "/custom/note.txt",
        remoteAddress: "192.0.2.33",
        userAgent: "curl/8.0",
      });
      assert.equal(Buffer.isBuffer(customNote.body) ? customNote.body.toString() : "", "from-custom");

      const traversal = await serveFileRequest({
        method: "GET",
        url: "/custom/../../etc/passwd",
        remoteAddress: "192.0.2.34",
        userAgent: "curl/8.0",
      });
      assert.equal(traversal.status, 404);
      const encoded = await serveFileRequest({
        method: "GET",
        url: "/custom/%2e%2e/%2e%2e/etc/passwd",
        remoteAddress: "192.0.2.35",
        userAgent: "curl/8.0",
      });
      assert.equal(encoded.status, 404);
      const link = await serveFileRequest({
        method: "GET",
        url: "/custom/link.txt",
        remoteAddress: "192.0.2.36",
        userAgent: "curl/8.0",
      });
      assert.equal(link.status, 404);
      const escaped = await serveFileRequest({
        method: "GET",
        url: "/custom/out/secret.txt",
        remoteAddress: "192.0.2.37",
        userAgent: "curl/8.0",
      });
      assert.equal(escaped.status, 404);
      assert.equal(await readFile(outside, "utf8"), "secret");

      const again = await postFiles({ target: "custom" }, [{ name: "dropped.txt", bytes: Buffer.from("second") }]);
      assert.equal(again.status, 400);
      assert.match(String(again.body), /already in the custom folder/);
      assert.equal(await readFile(path.join(custom, "dropped.txt"), "utf8"), "uploaded");

      const remote = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "192.0.2.38",
        userAgent: "curl/8.0",
      });
      const remoteBody = String(remote.body);
      assert.equal(remote.status, 200);
      assert.match(remoteBody, /href="\/note\.txt"/);
      assert.match(remoteBody, /href="\/custom\/dropped\.txt"/);
      assert.match(remoteBody, /href="\/custom\/only-custom\.txt"/);
      assert.match(remoteBody, /href="\/custom\/a%26b\.txt"/);
      assert.match(remoteBody, />default</);
      assert.match(remoteBody, />custom</);
      assert.match(remoteBody, /Kerberos Security/);
      assert.doesNotMatch(remoteBody, /<form\b/);
      assert.match(remoteBody, /id="file-find"/);
      assert.doesNotMatch(remoteBody, /<input type="file"/);
      assert.doesNotMatch(remoteBody, /name="folder"/);
      assert.doesNotMatch(remoteBody, /<h2>Connections<\/h2>/);
      assert.doesNotMatch(remoteBody, /<h2>Folders<\/h2>/);
      assert.doesNotMatch(remoteBody, /<h2>Upload<\/h2>/);
      assert.equal(remoteBody.includes(dir), false);
      assert.equal(remoteBody.includes(custom), false);
      assert.equal(remoteBody.includes(home), false);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.30/);
      assert.doesNotMatch(remoteBody, /<script\b[^>]*\bsrc\s*=/i);

      const local = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "127.0.0.1",
        userAgent: "desk",
      });
      const localBody = String(local.body);
      assert.match(localBody, /<h2>Folders<\/h2>/);
      assert.match(localBody, /<h2>Upload<\/h2>/);
      assert.match(localBody, /<h2>Connections<\/h2>/);
      assert.match(localBody, /Save custom folder/);
      assert.match(localBody, /Clear custom folder/);
      assert.match(localBody, /type="file"/);
      assert.match(localBody, new RegExp(escapeRegExp(dir)));
      assert.match(localBody, new RegExp(escapeRegExp(custom)));
      assert.match(localBody, /192\.0\.2\.38/);
      assert.match(localBody, /href="\/custom\/dropped\.txt"/);
      assert.match(localBody, /Kerberos Security/);

      const blocked = await postForm({ action: "set-folder", folder: path.join(home, "nope") }, { origin: "http://evil.example", secFetchSite: "cross-site" });
      assert.equal(blocked.status, 403);
      assert.equal((await readFileHostConfig()).customFolder, custom);
      const remotePost = await postForm({ action: "clear-folder" }, { remoteAddress: "192.0.2.39", origin: undefined, secFetchSite: undefined });
      assert.equal(remotePost.status, 403);
      assert.equal((await readFileHostConfig()).customFolder, custom);

      const cleared = await postForm({ action: "clear-folder" }, { origin: "", secFetchSite: "none", host: "127.0.0.1" });
      assert.equal(cleared.status, 303);
      assert.equal((await readFileHostConfig()).customFolder, "");
      const after = await serveFileRequest({
        method: "GET",
        url: "/custom/dropped.txt",
        remoteAddress: "192.0.2.40",
        userAgent: "curl/8.0",
      });
      assert.equal(after.status, 404);
      const fallbackGone = await serveFileRequest({
        method: "GET",
        url: "/dropped.txt",
        remoteAddress: "192.0.2.41",
        userAgent: "curl/8.0",
      });
      assert.equal(fallbackGone.status, 404);
      assert.equal(await readFile(path.join(custom, "dropped.txt"), "utf8"), "uploaded");
    } finally {
      clearConnectionLog();
      delete process.env.OSCP_UPLOADS;
      delete process.env.OSCP_FILE_HOST_CONFIG;
      await rm(home, { recursive: true, force: true });
    }
  });

  test("the file search bar renders for local and remote viewers without loopback controls", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "oscp-file-host-find-"));
    const dir = path.join(home, "uploads");
    const custom = path.join(home, "transfer");
    process.env.OSCP_UPLOADS = dir;
    process.env.OSCP_FILE_HOST_CONFIG = path.join(home, "config.json");
    clearConnectionLog();
    try {
      const saved = await postForm({ action: "set-folder", folder: custom });
      assert.equal(saved.status, 303);
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, "note.txt"), "hello");
      await writeFile(path.join(dir, "Readme.MD"), "case");
      await writeFile(path.join(dir, "<script>.txt"), "nope");
      await writeFile(path.join(custom, "widget.bin"), "bin");

      const remote = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "192.0.2.77",
        userAgent: "curl/8.0",
      });
      const remoteBody = String(remote.body);
      assert.equal(remote.status, 200);
      assert.equal(remoteBody.match(/Kerberos Security/g)?.length, 3);
      assert.match(remoteBody, /<h2>Files<\/h2><div class="finder" role="search">/);
      assert.match(remoteBody, /<input id="file-find" type="search" placeholder="Name or folder"/);
      assert.match(remoteBody, /id="file-find-clear">Clear</);
      assert.match(remoteBody, /id="file-find-count"[^>]*>4 files</);
      assert.match(remoteBody, /id="file-find-empty" hidden/);
      assert.match(remoteBody, /No files match\./);
      assert.match(remoteBody, /<table id="files">/);
      assert.match(remoteBody, />default</);
      assert.match(remoteBody, />custom</);
      assert.match(remoteBody, /Readme\.MD/);
      assert.match(remoteBody, /widget\.bin/);
      assert.match(remoteBody, /&lt;script&gt;\.txt/);
      assert.equal(remoteBody.match(/<script\b/gi)?.length, 1);
      assert.equal(remoteBody.match(/<\/script>/gi)?.length, 1);
      assert.equal(remoteBody.match(/<input\b/gi)?.length, 1);
      assert.equal(remoteBody.match(/<button\b/gi)?.length, 9);
      assert.equal(remoteBody.match(/class="copy-cmd"/g)?.length, 8);
      assert.match(remoteBody, /data-href="\/note\.txt"/);
      assert.match(remoteBody, /data-name="note\.txt"/);
      assert.match(remoteBody, /data-name="&lt;script&gt;\.txt"/);
      assert.match(remoteBody, /data-href="\/%3Cscript%3E\.txt"/);
      assert.doesNotMatch(remoteBody, /<script\b[^>]*\bsrc\s*=/i);
      assert.doesNotMatch(remoteBody, /<link\b/i);
      assert.doesNotMatch(remoteBody, /<form\b/);
      assert.doesNotMatch(remoteBody, /<input type="file"/);
      assert.doesNotMatch(remoteBody, /name="folder"/);
      assert.doesNotMatch(remoteBody, /name="target"/);
      assert.doesNotMatch(remoteBody, /<h2>Connections<\/h2>/);
      assert.doesNotMatch(remoteBody, /<h2>Folders<\/h2>/);
      assert.doesNotMatch(remoteBody, /<h2>Upload<\/h2>/);
      assert.equal(remoteBody.includes(dir), false);
      assert.equal(remoteBody.includes(custom), false);
      assert.equal(remoteBody.includes(home), false);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.77/);
      // The only absolute URL on the page is the Kerberos Security brand link.
      assert.equal(/https?:\/\//.test(remoteBody.replaceAll("https://kerberossecurity.co.uk", "")), false);
      const script = remoteBody.slice(remoteBody.indexOf("<script>") + "<script>".length, remoteBody.lastIndexOf("</script>"));
      assert.match(script, /toLowerCase/);
      assert.match(script, /Escape/);
      assert.match(script, /file-find/);
      assert.match(script, /matches/);
      assert.match(script, /window\.location\.origin/);
      assert.match(script, /navigator\.clipboard/);
      assert.match(script, /execCommand\("copy"\)/);
      assert.match(script, /curl -o /);
      assert.match(script, /certutil -urlcache -split -f /);
      assert.match(script, /copy-cmd/);
      assert.doesNotMatch(script, /innerHTML/);
      assert.doesNotMatch(script, /eval\(/);
      assert.equal(script.includes(dir), false);
      assert.equal(script.includes(home), false);
      assert.doesNotMatch(script, /127\.0\.0\.1/);

      const local = await serveFileRequest({
        method: "GET",
        url: "/",
        remoteAddress: "127.0.0.1",
        userAgent: "desk",
      });
      const localBody = String(local.body);
      assert.match(localBody, /<input id="file-find" type="search" placeholder="Name or folder"/);
      assert.match(localBody, /id="file-find-clear">Clear</);
      assert.match(localBody, /id="file-find-count"[^>]*>4 files</);
      assert.match(localBody, /<h2>Folders<\/h2>/);
      assert.match(localBody, /<h2>Upload<\/h2>/);
      assert.match(localBody, /<h2>Connections<\/h2>/);
      assert.match(localBody, /type="file"/);
      assert.match(localBody, /name="folder"/);
      assert.match(localBody, new RegExp(escapeRegExp(dir)));
      assert.match(localBody, new RegExp(escapeRegExp(custom)));
      assert.match(localBody, /192\.0\.2\.77/);
      assert.equal(localBody.match(/Kerberos Security/g)?.length, 3);
      assert.equal(localBody.match(/<script\b/gi)?.length, 1);
      assert.doesNotMatch(localBody, /<script\b[^>]*\bsrc\s*=/i);
      assert.match(localBody, /&lt;script&gt;\.txt/);
      assert.doesNotMatch(localBody, /<img/);
    } finally {
      clearConnectionLog();
      delete process.env.OSCP_UPLOADS;
      delete process.env.OSCP_FILE_HOST_CONFIG;
      await rm(home, { recursive: true, force: true });
    }
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function postForm(
  fields: Record<string, string>,
  over: {
    remoteAddress?: string;
    origin?: string;
    secFetchSite?: string;
    host?: string;
  } = {},
) {
  const body = Buffer.from(new URLSearchParams(fields).toString());
  return serveFileRequest({
    method: "POST",
    url: "/",
    remoteAddress: over.remoteAddress ?? "127.0.0.1",
    userAgent: "desk",
    host: over.host ?? "127.0.0.1",
    origin: over.origin === undefined ? "http://127.0.0.1" : over.origin,
    secFetchSite: over.secFetchSite ?? "same-origin",
    contentType: "application/x-www-form-urlencoded",
    contentLength: String(body.byteLength),
    body,
  });
}

function postRaw(body: Buffer, contentType: string) {
  return serveFileRequest({
    method: "POST",
    url: "/",
    remoteAddress: "127.0.0.1",
    userAgent: "desk",
    host: "127.0.0.1",
    origin: "http://127.0.0.1",
    secFetchSite: "same-origin",
    contentType,
    contentLength: String(body.byteLength),
    body,
  });
}

function postFiles(fields: Record<string, string>, files: { name: string; bytes: Buffer }[]) {
  const boundary = "----oscpform";
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="action"\r\n\r\nupload\r\n`));
  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
    );
    chunks.push(file.bytes);
    chunks.push(Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(chunks);
  return serveFileRequest({
    method: "POST",
    url: "/",
    remoteAddress: "127.0.0.1",
    userAgent: "desk",
    host: "127.0.0.1",
    origin: "http://127.0.0.1",
    secFetchSite: "same-origin",
    contentType: `multipart/form-data; boundary=${boundary}`,
    contentLength: String(body.byteLength),
    body,
  });
}

describe("file host refresh", { concurrency: false }, () => {
  test("custom folder rows, the refresh button, and no-store on every reload", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "oscp-file-host-refresh-"));
    const dir = path.join(home, "uploads");
    const custom = path.join(home, "custom-transfer");
    process.env.OSCP_UPLOADS = dir;
    process.env.OSCP_FILE_HOST_CONFIG = path.join(home, "config.json");
    clearConnectionLog();
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, "custom-note.txt"), "default");
      const saved = await postForm({ action: "set-folder", folder: custom });
      assert.equal(saved.status, 303);
      assert.equal(saved.headers.location, "/");

      const before = await serveFileRequest({ method: "GET", url: "/", remoteAddress: "127.0.0.1", userAgent: "desk" });
      assert.doesNotMatch(String(before.body), /badge custom">custom<\/span><\/td><td class="size">6 bytes/);

      await writeFile(path.join(custom, "custom-note.txt"), "custom");
      await symlink(path.join(custom, "custom-note.txt"), path.join(custom, "linked-note.txt"));

      for (const remoteAddress of ["127.0.0.1", "192.0.2.10"]) {
        for (const url of ["/", "/?refresh=1"]) {
          const page = await serveFileRequest({ method: "GET", url, remoteAddress, userAgent: "desk" });
          const body = String(page.body);
          assert.equal(page.status, 200);
          assert.equal(page.headers["cache-control"], "no-store");
          assert.match(body, /<a class="refresh" id="file-refresh" href="\/">Refresh<\/a>/);
          assert.doesNotMatch(body, /<form class="refresh"/);
          assert.match(
            body,
            /<tr><td><a href="\/custom\/custom-note\.txt">custom-note\.txt<\/a><\/td><td><span class="badge custom">custom<\/span><\/td><td class="size">6 bytes<\/td><td class="get-cell"><a class="get" href="\/custom\/custom-note\.txt">download<\/a><button type="button" class="copy-cmd" data-os="linux" data-href="\/custom\/custom-note\.txt" data-name="custom-note\.txt" data-label="Linux">Linux<\/button><button type="button" class="copy-cmd" data-os="windows" data-href="\/custom\/custom-note\.txt" data-name="custom-note\.txt" data-label="Windows">Windows<\/button><\/td><\/tr>/,
          );
          assert.match(body, /href="\/custom\/linked-note\.txt"/);
          assert.match(body, /<span class="badge default">default<\/span>/);
          assert.doesNotMatch(body, /innerHTML/);
        }
      }

      const linked = await serveFileRequest({ method: "GET", url: "/custom/linked-note.txt", remoteAddress: "192.0.2.10", userAgent: "curl/8.0" });
      assert.equal(linked.status, 200);
      assert.equal(Buffer.isBuffer(linked.body) ? linked.body.toString() : "", "custom");

      const head = await serveFileRequest({ method: "GET", url: "/", remoteAddress: "127.0.0.1", userAgent: "desk" });
      assert.match(String(head.body), /id="file-find-clear">Clear<\/button><a class="refresh"/);

      const remotePost = await postForm({ action: "clear-folder" }, { remoteAddress: "192.0.2.10" });
      assert.equal(remotePost.status, 403);
    } finally {
      clearConnectionLog();
      delete process.env.OSCP_UPLOADS;
      delete process.env.OSCP_FILE_HOST_CONFIG;
      await rm(home, { recursive: true, force: true });
    }
  });
});
