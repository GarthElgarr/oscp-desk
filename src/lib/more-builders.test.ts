import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CURL, buildCurl, shellQuote, type CurlInput } from "./curl-builder.ts";
import { extractJwt, inspectJwt } from "./jwt-inspect.ts";
import { identifyHash } from "./hash-mode-picker.ts";
import {
  decodeBase64,
  decodeBase64Url,
  decodeUrl,
  encodeBase64,
  encodeBase64Url,
  encodeUrl,
  runCodec,
} from "./codec-scratch.ts";

function curl(patch: Partial<CurlInput>): CurlInput {
  return { ...DEFAULT_CURL, headers: [], ...patch };
}

test("curl GET is a bare curl with a quoted placeholder URL", () => {
  const result = buildCurl(curl({ url: "http://<ip>:<port>/path" }));
  assert.deepEqual(result, { command: "curl 'http://<ip>:<port>/path'" });
});

test("curl with no URL reports an error", () => {
  const result = buildCurl(curl({ url: "  " }));
  assert.ok("error" in result);
});

test("curl POST JSON adds the method, JSON content type, and raw body", () => {
  const result = buildCurl(
    curl({
      method: "POST",
      url: "http://<ip>:<port>/login",
      bodyMode: "json",
      body: '{"user":"<user>"}',
      insecure: true,
      follow: true,
      include: true,
    }),
  );
  assert.ok("command" in result);
  assert.equal(
    result.command,
    [
      "curl -X POST",
      "-k",
      "-L",
      "-i",
      "-H 'Content-Type: application/json'",
      '--data-raw \'{"user":"<user>"}\'',
      "'http://<ip>:<port>/login'",
    ].join(" \\\n  "),
  );
});

test("curl keeps a user Content-Type and skips disabled headers", () => {
  const result = buildCurl(
    curl({
      method: "PUT",
      url: "https://<ip>/api",
      bodyMode: "json",
      body: "{}",
      headers: [
        { name: "Content-Type", value: "application/json; charset=utf-8", enabled: true },
        { name: "Authorization", value: "Bearer <token>", enabled: true },
        { name: "X-Skip", value: "1", enabled: false },
      ],
      cookie: "session=<cookie>",
      verbose: true,
    }),
  );
  assert.ok("command" in result);
  assert.match(result.command, /-H 'Content-Type: application\/json; charset=utf-8'/);
  assert.equal(result.command.match(/Content-Type/g)?.length, 1);
  assert.match(result.command, /-H 'Authorization: Bearer <token>'/);
  assert.doesNotMatch(result.command, /X-Skip/);
  assert.match(result.command, /-b 'session=<cookie>'/);
  assert.match(result.command, / -v /);
});

test("curl form body uses --data and HEAD uses -I without a body", () => {
  const form = buildCurl(
    curl({ method: "POST", url: "http://<ip>/", bodyMode: "form", body: "a=1&b=two words" }),
  );
  assert.ok("command" in form);
  assert.match(form.command, /-H 'Content-Type: application\/x-www-form-urlencoded'/);
  assert.match(form.command, /--data 'a=1&b=two words'/);
  const head = buildCurl(curl({ method: "HEAD", url: "http://<ip>/", body: "ignored" }));
  assert.ok("command" in head);
  assert.match(head.command, /^curl -I /);
  assert.doesNotMatch(head.command, /data/);
});

test("shell quoting escapes single quotes", () => {
  assert.equal(shellQuote("it's"), "'it'\\''s'");
  assert.equal(shellQuote("plain"), "plain");
  assert.equal(shellQuote(""), "''");
});

const SAMPLE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

test("JWT sample token decodes header and payload", () => {
  const result = inspectJwt(SAMPLE, 1516239102 * 1000);
  assert.ok(result.ok);
  assert.equal(result.alg, "HS256");
  assert.equal(result.typ, "JWT");
  assert.deepEqual(JSON.parse(result.payload), {
    sub: "1234567890",
    name: "John Doe",
    iat: 1516239022,
  });
  assert.equal(result.status, "no-time-claims");
  assert.equal(result.times[0]?.name, "iat");
  assert.equal(result.times[0]?.iso, "2018-01-18T01:30:22.000Z");
  assert.deepEqual(JSON.parse(result.copyText).header, { alg: "HS256", typ: "JWT" });
});

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

test("JWT exp in the past is expired, nbf in the future is not yet valid", () => {
  const now = 1_700_000_000_000;
  const expired = inspectJwt(
    b64url({ alg: "HS256" }) + "." + b64url({ exp: 1_600_000_000 }) + ".sig",
    now,
  );
  assert.ok(expired.ok);
  assert.equal(expired.status, "expired");
  const future = inspectJwt(
    b64url({ alg: "RS256", typ: "JWT" }) +
      "." +
      b64url({ nbf: 1_800_000_000, exp: 1_900_000_000 }) +
      ".sig",
    now,
  );
  assert.ok(future.ok);
  assert.equal(future.status, "not-yet-valid");
  const valid = inspectJwt(
    "Bearer " + b64url({ alg: "none" }) + "." + b64url({ exp: 1_900_000_000 }) + ".",
    now,
  );
  assert.ok(valid.ok);
  assert.equal(valid.status, "valid");
  assert.ok(valid.warnings.some((w) => w.includes("none")));
});

test("JWT errors are reported, and Bearer prefixes are stripped", () => {
  assert.equal(extractJwt("Authorization: Bearer " + SAMPLE), SAMPLE);
  const bad = inspectJwt("not-a-jwt");
  assert.equal(bad.ok, false);
  const badJson = inspectJwt("eyJhbGciOiJIUzI1NiJ9.bm90LWpzb24.sig");
  assert.equal(badJson.ok, false);
});

test("hash identifier recognises common formats", () => {
  const first = (hash: string) => identifyHash(hash).guesses;
  assert.ok(
    first("5f4dcc3b5aa765d61d8327deb882cf99").some(
      (g) => g.name === "MD5" && g.hashcatMode === "0" && g.johnFormat === "raw-md5",
    ),
  );
  assert.ok(
    first("5f4dcc3b5aa765d61d8327deb882cf99").some(
      (g) => g.name === "NTLM" && g.hashcatMode === "1000",
    ),
  );
  assert.equal(first("5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8")[0]?.hashcatMode, "100");
  assert.equal(
    first("5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8")[0]?.name,
    "SHA-256",
  );
  assert.equal(first("a".repeat(128))[0]?.johnFormat, "raw-sha512");
  const bcrypt = first("$2y$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy");
  assert.equal(bcrypt[0]?.name, "bcrypt");
  assert.equal(bcrypt[0]?.hashcatMode, "3200");
  const sha512crypt = first("$6$saltsalt$" + "a".repeat(86));
  assert.equal(sha512crypt[0]?.hashcatMode, "1800");
  assert.equal(sha512crypt[0]?.johnFormat, "sha512crypt");
  assert.equal(
    first("root:$6$saltsalt$" + "a".repeat(86) + ":19000:0:99999:7:::")[0]?.name,
    "sha512crypt ($6$)",
  );
  assert.equal(
    first(
      "Administrator:500:aad3b435b51404eeaad3b435b51404ee:8846f7eaee8fb117ad06bdd830b7586c:::",
    )[0]?.hashcatMode,
    "1000",
  );
  assert.equal(
    first("user::DOMAIN:1122334455667788:" + "a".repeat(32) + ":" + "b".repeat(64))[0]?.hashcatMode,
    "5600",
  );
  assert.equal(first("*" + "A".repeat(40))[0]?.johnFormat, "mysql-sha1");
  assert.equal(first("hello world!")[0]?.name, "Unknown");
  assert.equal(identifyHash("").guesses.length, 0);
});

test("hash example commands use placeholder files", () => {
  const md5 = identifyHash("5f4dcc3b5aa765d61d8327deb882cf99").guesses.find(
    (g) => g.name === "MD5",
  );
  assert.equal(md5?.hashcatCommand, "hashcat -m 0 hash.txt wordlist.txt");
  assert.equal(md5?.johnCommand, "john --format=raw-md5 --wordlist=wordlist.txt hash.txt");
});

test("base64, base64url, and URL round-trip UTF-8 text", () => {
  for (const text of ["hello world", "a?b=c&d e/f+", "caf\u00e9 \u2615 \ud83d\udd10", ""]) {
    const b64 = encodeBase64(text);
    assert.ok(b64.ok);
    assert.deepEqual(decodeBase64(b64.text), { ok: true, text });
    const url64 = encodeBase64Url(text);
    assert.ok(url64.ok);
    assert.doesNotMatch(url64.text, /[+/=]/);
    assert.deepEqual(decodeBase64Url(url64.text), { ok: true, text });
    const url = encodeUrl(text);
    assert.ok(url.ok);
    assert.deepEqual(decodeUrl(url.text), { ok: true, text });
  }
  assert.deepEqual(encodeBase64("hello"), { ok: true, text: "aGVsbG8=" });
  assert.deepEqual(encodeUrl("a b&c"), { ok: true, text: "a%20b%26c" });
  assert.deepEqual(decodeUrl("a+b"), { ok: true, text: "a b" });
  assert.deepEqual(runCodec("base64", "decode", "aGVs bG8="), { ok: true, text: "hello" });
});

test("decode errors are reported instead of throwing", () => {
  assert.equal(decodeBase64("!!!!").ok, false);
  assert.equal(decodeUrl("%E0%A4%A").ok, false);
  assert.equal(decodeBase64("/w==").ok, false);
});
