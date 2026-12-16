import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import {
  CONNECTION_LOG_CAP,
  clearConnectionLog,
  clientIp,
  connectionLog,
  isLocalFileHostViewer,
  recordConnection,
  serveFileRequest,
} from "./file-host.server.ts";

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
    process.env.OSCP_UPLOADS = dir;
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
      assert.match(remoteBody, /Kerberos Security/);
      assert.match(remoteBody, /<style>/);
      assert.doesNotMatch(remoteBody, /<h2>Connections<\/h2>/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.20/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.21/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.22/);
      assert.doesNotMatch(remoteBody, /192\.0\.2\.26/);
      assert.doesNotMatch(remoteBody, /<img/);
      assert.doesNotMatch(remoteBody, /<link\b/i);
      assert.doesNotMatch(remoteBody, /<script\b/i);
      assert.equal(/https?:\/\//.test(remoteBody), false);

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
      });
      assert.equal(denied.status, 405);
      assert.equal(denied.body, "GET only");
      assert.equal(denied.headers["x-oscp-files"], "1");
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
      await rm(dir, { recursive: true, force: true });
    }
  });
});
