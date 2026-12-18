import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rdpPlan } from "./rdp-plan.ts";
import { smbEnumPlan } from "./smb-enum-plan.ts";
import { addLoot, BULK_LOOT_MAX_CHARS, BULK_LOOT_MAX_LINES, bulkLootStatus, clearLoot, getLoot, HASH_KINDS, importBulkLoot, johnHashLine, lootHashLines, lootLines, lootOptionText, lootPull, LOOT_HASHCAT, LOOT_JOHN, LOOT_LIMIT, parseBulkLoot, parseLootPaste, planBulkLoot } from "./loot.ts";

const NT = "aabbccddeeff00112233445566778899";
const NT_B = "11223344556677889900aabbccddeeff";
const LM = "00112233445566778899aabbccddeeff";
const DCC = `$DCC2$10240#user#${NT}`;
const SHA512 = `$6$saltsalt$${ "a".repeat(86) }`;
const MD5C = `$1$salt$${ "b".repeat(22) }`;

test("removing all loot leaves the list empty", () => {
  clearLoot();
  assert.equal(addLoot({ user: "user", secret: "NOTREAL", kind: "pass", note: "lab" }), null);
  assert.equal(getLoot().some((item) => item.secret === "NOTREAL"), true);
  clearLoot();
  assert.equal(getLoot().length, 0);
});

test("new hash kinds map to hashcat and john", () => {
  assert.equal(LOOT_HASHCAT.dcc2, "2100");
  assert.equal(LOOT_HASHCAT.sha512crypt, "1800");
  assert.equal(LOOT_HASHCAT.md5crypt, "500");
  assert.equal(LOOT_JOHN.dcc2, "mscash2");
  assert.equal(LOOT_JOHN.sha512crypt, "sha512crypt");
  assert.equal(LOOT_JOHN.md5crypt, "md5crypt");
  assert.ok(HASH_KINDS.includes("dcc2"));
  assert.ok(HASH_KINDS.includes("sha512crypt"));
  assert.ok(HASH_KINDS.includes("md5crypt"));
  assert.equal(HASH_KINDS.includes("user"), false);
  assert.equal(HASH_KINDS.includes("pass"), false);
  assert.equal(HASH_KINDS.includes("sshkey"), false);
});

test("a blank user field keeps the account from a pasted Windows line", () => {
  clearLoot();
  assert.equal(addLoot({ user: "", secret: `HOST\\user ${NT}`, kind: "nt", note: "" }), null);
  assert.equal(addLoot({ user: "", secret: `EXAM.LOCAL/user:${DCC}`, kind: "pass", note: "" }), null);
  assert.equal(addLoot({ user: "", secret: `HOST\\user:500:${LM}:${NT_B}:::`, kind: "nt", note: "" }), null);
  assert.equal(addLoot({ user: "kept", secret: `HOST\\other ${NT}`, kind: "nt", note: "" }), null);
  const rows = getLoot();
  const lsassy = rows.find((item) => item.secret === NT && item.user === "user");
  assert.ok(lsassy);
  assert.equal(lsassy?.kind, "nt");
  const dcc = rows.find((item) => item.kind === "dcc2");
  assert.equal(dcc?.user, "user");
  assert.equal(dcc?.secret, DCC);
  const dump = rows.find((item) => item.secret.toLowerCase() === NT_B);
  assert.equal(dump?.user, "user");
  assert.equal(dump?.kind, "nt");
  const kept = rows.find((item) => item.user === "kept");
  assert.equal(kept?.secret, NT);
  assert.deepEqual(parseLootPaste(`HOST\\user ${LM}:${NT}`, "lm"), { user: "user", secret: LM, kind: "lm" });
  clearLoot();
});

test("linux shadow lines save as sha512crypt and md5crypt", () => {
  clearLoot();
  const rounds = `$6$rounds=5000$saltsalt$${ "c".repeat(86) }`;
  assert.equal(addLoot({ user: "", secret: `user:${SHA512}:19000:0:99999:7:::`, kind: "sha512crypt", note: "" }), null);
  assert.equal(addLoot({ user: "", secret: MD5C, kind: "pass", note: "" }), null);
  assert.equal(addLoot({ user: "root", secret: rounds, kind: "sha512crypt", note: "" }), null);
  assert.ok(addLoot({ user: "", secret: "$DCC2$nope", kind: "dcc2", note: "" }));
  assert.ok(addLoot({ user: "", secret: "$6$short", kind: "sha512crypt", note: "" }));
  const rows = getLoot();
  assert.equal(rows.find((item) => item.kind === "sha512crypt" && item.user === "user")?.secret, SHA512);
  assert.equal(rows.find((item) => item.kind === "md5crypt")?.secret, MD5C);
  assert.equal(rows.find((item) => item.user === "root")?.secret, rounds);
  assert.deepEqual(lootHashLines().sort(), [SHA512, MD5C, rounds].sort());
  clearLoot();
});

test("a hash option shows the user, the kind, and the first eight characters", () => {
  const first = lootOptionText({ user: "user", kind: "nt", secret: NT });
  const second = lootOptionText({ user: "user", kind: "nt", secret: NT_B });
  assert.equal(first, "user · NT hash · aabbccdd…");
  assert.equal(second, "user · NT hash · 11223344…");
  assert.notEqual(first, second);
  assert.equal(lootOptionText({ user: "", kind: "pass", secret: "secret" }), "no user · Password");
});

test("picking a saved hash fills the user, the hash, and hash auth", () => {
  const nt = { user: "user", kind: "nt" as const, secret: NT };
  const pass = { user: "user", kind: "pass" as const, secret: "secret" };
  const dcc = { user: "user", kind: "dcc2" as const, secret: DCC };
  const shadow = { user: "user", kind: "sha512crypt" as const, secret: SHA512 };
  for (const target of ["winrm", "nxc", "impacket", "ad", "adhour", "smb", "rdp"] as const) {
    const pull = lootPull(nt, target);
    assert.equal(pull.user, "user");
    assert.equal(pull.hash, NT);
    assert.equal(pull.password, "");
    assert.equal(pull.auth, "hash");
    assert.equal(pull.kerberos, false);
  }
  const password = lootPull(pass, "nxc");
  assert.equal(password.auth, "pass");
  assert.equal(password.password, "secret");
  assert.equal(password.hash, "");
  const crack = lootPull(dcc, "hashcat");
  assert.equal(crack.hashcatMode, "2100");
  assert.equal(crack.pasted, DCC);
  assert.equal(crack.auth, "");
  const john = lootPull(dcc, "john");
  assert.equal(john.johnJob, "hash");
  assert.equal(john.johnFormat, "mscash2");
  assert.equal(john.johnLine, DCC);
  assert.equal(john.pasted, DCC);
  const linux = lootPull(shadow, "john");
  assert.equal(linux.johnFormat, "sha512crypt");
  assert.equal(linux.pasted, `user:${SHA512}`);
  assert.equal(lootPull(shadow, "hashcat").pasted, SHA512);
  assert.equal(lootPull(shadow, "hashcat").hashcatMode, "1800");
  assert.equal(johnHashLine(nt), `user:$NT$${NT}`);
  assert.equal(lootPull({ user: "user", kind: "sshkey", secret: "key" }, "john").johnJob, "ssh");
});

test("smb and rdp commands take a pulled NT hash", () => {
  const smb = smbEnumPlan({ tool: "smbclient", auth: "hash", target: "10.10.10.10", user: "user", password: NT, share: "", examOn: true });
  assert.ok("command" in smb);
  if ("command" in smb) {
    assert.match(smb.command, /smbclient/);
    assert.match(smb.command, new RegExp(NT));
    assert.match(smb.command, /--pw-nt-hash/);
    assert.match(smb.command, /user/);
  }
  const rpc = smbEnumPlan({ tool: "rpcclient", auth: "hash", target: "10.10.10.10", user: "user", password: NT, share: "", examOn: true });
  assert.ok("command" in rpc);
  if ("command" in rpc) assert.match(rpc.command, /rpcclient[\s\S]*--pw-nt-hash/);
  assert.ok("error" in smbEnumPlan({ tool: "enum4linux-ng", auth: "hash", target: "10.10.10.10", user: "user", password: NT, share: "", examOn: true }));
  const rdp = rdpPlan({ host: "10.10.10.10", user: "user", secret: NT, mode: "hash" });
  assert.ok("command" in rdp);
  if ("command" in rdp) assert.equal(rdp.command, `xfreerdp /v:10.10.10.10 /u:user /pth:${NT} /cert:ignore`);
});

test("every hash builder pulls through lootPull", () => {
  const calls = [
    ["src/components/winrm-card.tsx", 'lootPull(item, "winrm")'],
    ["src/components/tool-builders.tsx", 'lootPull(item, "hashcat")'],
    ["src/components/tool-builders.tsx", 'lootPull(item, "john")'],
    ["src/components/tool-builders.tsx", 'lootPull(item, "nxc")'],
    ["src/components/impacket-builder.tsx", 'lootPull(item, "impacket")'],
    ["src/components/ad-builder.tsx", 'lootPull(item, "ad")'],
    ["src/components/study-builders.tsx", 'lootPull(item, "adhour")'],
    ["src/components/study-builders.tsx", 'lootPull(item, "smb")'],
    ["src/components/hash-identifier.tsx", 'lootPull(item, "identify")'],
  ] as const;
  for (const [file, needle] of calls) assert.ok(readFileSync(file, "utf8").includes(needle), needle);
  const builders = readFileSync("src/components/tool-builders.tsx", "utf8");
  for (const mode of ["2100", "1800", "500"]) assert.match(builders, new RegExp(`id: "${mode}"`));
  for (const format of ["mscash2", "sha512crypt", "md5crypt"]) assert.match(builders, new RegExp(`id: "${format}"`));
  assert.match(readFileSync("src/components/loot-card.tsx", "utf8"), /label="Hashes"/);
});

const SSH_KEY = `-----BEGIN OPENSSH PRIVATE KEY-----\n${"a".repeat(40)}\n-----END OPENSSH PRIVATE KEY-----\n`;

test("bulk user import skips blanks, comments, and names already saved", () => {
  clearLoot();
  assert.equal(addLoot({ user: "alice", secret: "ExamplePass123!", kind: "pass", note: "" }), null);
  const text = "\n# comment\r\n\nalice\nbob\nbob\n  carol  \nnot a user\n";
  const parsed = parseBulkLoot(text, "user");
  assert.equal("error" in parsed, false);
  if (!("error" in parsed)) {
    assert.deepEqual(
      parsed.entries.map((entry) => entry.user),
      ["alice", "bob", "bob", "carol"],
    );
    assert.equal(parsed.invalid, 1);
  }
  const result = importBulkLoot(text, "user");
  assert.equal("status" in result, true);
  if ("status" in result) {
    assert.equal(result.added, 2);
    assert.equal(result.status, "Added 2 users (2 duplicates skipped, 1 invalid line skipped).");
  }
  assert.deepEqual(
    getLoot()
      .filter((item) => item.kind === "user")
      .map((item) => item.user),
    ["bob", "carol"],
  );
  assert.deepEqual(lootLines("user"), ["bob", "carol", "alice"]);
  const again = importBulkLoot("bob\ncarol\n", "user");
  assert.equal("status" in again && again.status, "Added 0 users (2 duplicates skipped).");
  assert.equal(getLoot().length, 3);
  clearLoot();
});

test("bulk passwords keep a leading hash mark and skip passwords already saved", () => {
  clearLoot();
  assert.equal(addLoot({ user: "alice", secret: "ExamplePass123!", kind: "pass", note: "" }), null);
  assert.equal(addLoot({ user: "bob", secret: SSH_KEY, kind: "sshkey", note: "", pass: "ExamplePass456!", locked: true }), null);
  const text = "\nExamplePass123!\n#ExamplePass123!\nExamplePass123!\nExamplePass456!\n";
  const parsed = parseBulkLoot(text, "pass");
  assert.equal("error" in parsed, false);
  if (!("error" in parsed)) {
    assert.deepEqual(
      parsed.entries.map((entry) => entry.secret),
      ["ExamplePass123!", "#ExamplePass123!", "ExamplePass123!", "ExamplePass456!"],
    );
    assert.equal(parsed.entries.every((entry) => entry.kind === "pass" && entry.user === ""), true);
  }
  const result = importBulkLoot(text, "pass");
  assert.equal("status" in result && result.status, "Added 1 password (3 duplicates skipped).");
  assert.equal(getLoot().some((item) => item.secret === "#ExamplePass123!" && item.kind === "pass"), true);
  assert.equal(lootLines("pass").includes("#ExamplePass123!"), true);
  assert.equal(lootLines("pass").filter((line) => line === "ExamplePass123!").length, 1);
  clearLoot();
});

test("bulk pairs split on the first colon and do not turn a password into a hash", () => {
  clearLoot();
  const shadow = `$6$saltsalt$${ "a".repeat(86) }`;
  const text = ["# comment", "", "alice:ExamplePass123!", "bob:pass:with:colon", "alice:ExamplePass123!", ":missing", "alice:", "notapair", `carol:${shadow}`].join("\n");
  const parsed = parseBulkLoot(text, "pair");
  assert.equal("error" in parsed, false);
  if (!("error" in parsed)) {
    assert.deepEqual(
      parsed.entries.map((entry) => `${entry.user}:${entry.secret}`),
      ["alice:ExamplePass123!", "bob:pass:with:colon", "alice:ExamplePass123!", `carol:${shadow}`],
    );
    assert.equal(parsed.invalid, 3);
  }
  const result = importBulkLoot(text, "pair");
  assert.equal("status" in result && result.added, 3);
  assert.equal("status" in result && result.status, "Added 3 pairs (1 duplicate skipped, 3 invalid lines skipped).");
  const bob = getLoot().find((item) => item.user === "bob");
  assert.equal(bob?.secret, "pass:with:colon");
  assert.equal(bob?.kind, "pass");
  const carol = getLoot().find((item) => item.user === "carol");
  assert.equal(carol?.kind, "pass");
  assert.equal(carol?.secret, shadow);
  const again = importBulkLoot("alice:ExamplePass123!\nbob:ExamplePass456!\n", "pair");
  assert.equal("status" in again && again.status, "Added 1 pair (1 duplicate skipped).");
  assert.equal(getLoot().find((item) => item.user === "bob" && item.secret === "ExamplePass456!")?.kind, "pass");
  clearLoot();
});

test("a saved password does not block a new pair that uses it", () => {
  clearLoot();
  assert.equal(addLoot({ user: "", secret: "ExamplePass123!", kind: "pass", note: "" }), null);
  const plan = planBulkLoot("alice:ExamplePass123!\nalice:ExamplePass123!\n", "pair", getLoot());
  assert.equal("error" in plan, false);
  if (!("error" in plan)) {
    assert.equal(plan.entries.length, 1);
    assert.equal(plan.duplicates, 1);
    assert.equal(plan.entries[0]?.user, "alice");
  }
  const result = importBulkLoot("alice:ExamplePass123!\n", "pair");
  assert.equal("status" in result && result.added, 1);
  clearLoot();
});

test("bulk import status names what was added and what was skipped", () => {
  assert.equal(bulkLootStatus("user", { added: 14, duplicates: 2, invalid: 0, overflow: 0 }), "Added 14 users (2 duplicates skipped).");
  assert.equal(bulkLootStatus("user", { added: 1, duplicates: 0, invalid: 0, overflow: 0 }), "Added 1 user.");
  assert.equal(bulkLootStatus("pass", { added: 0, duplicates: 1, invalid: 2, overflow: 0 }), "Added 0 passwords (1 duplicate skipped, 2 invalid lines skipped).");
  assert.equal(bulkLootStatus("pair", { added: 2, duplicates: 0, invalid: 0, overflow: 1 }), `Added 2 pairs (1 was not added, the list holds ${LOOT_LIMIT}).`);
});

test("bulk import refuses an empty list, a huge list, and stops at the loot cap", () => {
  clearLoot();
  assert.deepEqual(importBulkLoot("\n# comment\n", "user"), { error: "Paste one username per line, or load a .txt file." });
  assert.deepEqual(importBulkLoot("\n", "pass"), { error: "Paste one password per line, or load a .txt file." });
  assert.deepEqual(importBulkLoot("# alice:ExamplePass123!\n", "pair"), { error: "Paste one user:password per line, or load a .txt file." });
  const huge = parseBulkLoot("a".repeat(BULK_LOOT_MAX_CHARS + 1), "user");
  assert.equal("error" in huge, true);
  const tooMany = parseBulkLoot(`${Array.from({ length: BULK_LOOT_MAX_LINES + 1 }, () => "alice").join("\n")}`, "user");
  assert.equal("error" in tooMany, true);
  const bom = parseBulkLoot("\uFEFFalice\nbob\n", "user");
  assert.equal("error" in bom, false);
  if (!("error" in bom)) assert.deepEqual(bom.entries.map((entry) => entry.user), ["alice", "bob"]);
  const names = Array.from({ length: LOOT_LIMIT }, (_, index) => `user${index}`);
  const filled = importBulkLoot(names.join("\n"), "user");
  assert.equal("status" in filled && filled.added, LOOT_LIMIT);
  assert.equal(getLoot().length, LOOT_LIMIT);
  assert.equal(getLoot()[0]?.user, "user0");
  const extra = importBulkLoot("alice\nbob\n", "user");
  assert.equal("status" in extra && extra.status, `Added 0 users (2 were not added, the list holds ${LOOT_LIMIT}).`);
  assert.equal(getLoot().some((item) => item.user === "user0"), true);
  assert.equal(getLoot().some((item) => item.user === "alice"), false);
  clearLoot();
  const almost = Array.from({ length: LOOT_LIMIT - 1 }, (_, index) => `user${index}`);
  assert.equal("status" in importBulkLoot(almost.join("\n"), "user") && getLoot().length, LOOT_LIMIT - 1);
  const room = importBulkLoot("alice\nbob\ncarol\n", "user");
  assert.equal("status" in room && room.status, `Added 1 user (2 were not added, the list holds ${LOOT_LIMIT}).`);
  assert.equal(getLoot()[0]?.user, "alice");
  assert.equal(getLoot().length, LOOT_LIMIT);
  clearLoot();
});

test("the loot card can paste or load a bulk list", () => {
  const card = readFileSync("src/components/loot-card.tsx", "utf8");
  assert.match(card, /Bulk import/);
  assert.match(card, /Load \.txt/);
  assert.match(card, /User:Password/);
  assert.match(card, /importBulkLoot/);
  assert.match(card, /alice\\nbob/);
  assert.match(card, /ExamplePass123!/);
});
