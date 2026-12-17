import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rdpPlan } from "./rdp-plan.ts";
import { smbEnumPlan } from "./smb-enum-plan.ts";
import { addLoot, clearLoot, getLoot, HASH_KINDS, johnHashLine, lootHashLines, lootOptionText, lootPull, LOOT_HASHCAT, LOOT_JOHN, parseLootPaste } from "./loot.ts";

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
