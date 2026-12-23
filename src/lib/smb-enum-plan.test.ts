import assert from "node:assert/strict";
import test from "node:test";
import { smbEnumPlan } from "./smb-enum-plan.ts";

const host = "10.10.10.10";
const NT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

test("existing smb callers still build the old commands", () => {
  const listed = smbEnumPlan({ tool: "smbclient", auth: "null", target: host, user: "", password: "", share: "", examOn: true });
  assert.ok("command" in listed);
  if ("command" in listed) assert.equal(listed.command, "smbclient -N -L //10.10.10.10/");
  const opened = smbEnumPlan({ tool: "smbclient", auth: "hash", target: host, user: "user", password: NT, share: "", examOn: true });
  assert.ok("command" in opened);
  if ("command" in opened) {
    assert.match(opened.command, /^smbclient \/\/10\.10\.10\.10\/ -U user%/);
    assert.match(opened.command, /--pw-nt-hash/);
  }
  const mapped = smbEnumPlan({ tool: "smbmap", auth: "creds", target: host, user: "admin", password: "secret", share: "", examOn: true });
  assert.ok("command" in mapped);
  if ("command" in mapped) assert.equal(mapped.command, "smbmap -H 10.10.10.10 -u admin -p secret");
});

test("smbclient lists shares, connects, and takes -c -W and -p", () => {
  const listed = smbEnumPlan({
    tool: "smbclient",
    auth: "guest",
    target: host,
    user: "",
    password: "",
    share: "",
    examOn: true,
    action: "list",
    workgroup: "WORKGROUP",
    port: "445",
  });
  assert.ok("command" in listed);
  if ("command" in listed) assert.equal(listed.command, "smbclient -L //10.10.10.10/ -U guest% -W WORKGROUP -p 445");

  const opened = smbEnumPlan({
    tool: "smbclient",
    auth: "creds",
    target: host,
    user: "admin",
    password: "secret",
    share: "Users",
    examOn: true,
    action: "connect",
    command: "prompt OFF; recurse ON; ls",
    workgroup: "exam.local",
    port: "4450",
  });
  assert.ok("command" in opened);
  if ("command" in opened) {
    assert.equal(opened.command, "smbclient //10.10.10.10/Users -U admin%secret -W exam.local -p 4450 -c 'prompt OFF; recurse ON; ls'");
  }

  const hashed = smbEnumPlan({
    tool: "smbclient",
    auth: "hash",
    target: host,
    user: "user",
    password: NT,
    share: "C$",
    examOn: true,
    action: "connect",
    command: "ls",
  });
  assert.ok("command" in hashed);
  if ("command" in hashed) {
    assert.match(hashed.command, /--pw-nt-hash/);
    assert.match(hashed.command, /-c ls/);
  }
});

test("smbclient refuses a missing share, a bad port, and a shell -c line", () => {
  assert.ok("error" in smbEnumPlan({ tool: "smbclient", auth: "null", target: host, user: "", password: "", share: "", examOn: true, action: "connect" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbclient", auth: "null", target: host, user: "", password: "", share: "", examOn: true, action: "list", port: "0" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbclient", auth: "null", target: host, user: "", password: "", share: "", examOn: true, action: "list", workgroup: "-W" }));
  assert.ok("error" in smbEnumPlan({
    tool: "smbclient",
    auth: "null",
    target: host,
    user: "",
    password: "",
    share: "Users",
    examOn: true,
    action: "connect",
    command: "ls; id",
  }));
  assert.ok("error" in smbEnumPlan({
    tool: "smbclient",
    auth: "null",
    target: host,
    user: "",
    password: "",
    share: "Users",
    examOn: true,
    action: "connect",
    command: "!id",
  }));
  assert.ok("error" in smbEnumPlan({
    tool: "smbclient",
    auth: "null",
    target: host,
    user: "",
    password: "",
    share: "",
    examOn: true,
    action: "list",
    command: "ls",
  }));
});

test("smbmap lists a directory, walks, finds, downloads, and uploads", () => {
  const listed = smbEnumPlan({
    tool: "smbmap",
    auth: "null",
    target: host,
    user: "",
    password: "",
    share: "Users",
    examOn: true,
    action: "list",
    path: "Public",
    domain: "exam.local",
    port: "445",
  });
  assert.ok("command" in listed);
  if ("command" in listed) assert.equal(listed.command, "smbmap -H 10.10.10.10 -u '' -p '' -d exam.local -P 445 -r Users/Public");

  const walked = smbEnumPlan({
    tool: "smbmap",
    auth: "creds",
    target: host,
    user: "admin",
    password: "secret",
    share: "Users",
    examOn: true,
    action: "recurse",
    depth: "2",
  });
  assert.ok("command" in walked);
  if ("command" in walked) assert.equal(walked.command, "smbmap -H 10.10.10.10 -u admin -p secret -R Users --depth 2");

  const found = smbEnumPlan({
    tool: "smbmap",
    auth: "guest",
    target: host,
    user: "",
    password: "",
    share: "Users",
    examOn: true,
    action: "find",
    pattern: "*.txt",
  });
  assert.ok("command" in found);
  if ("command" in found) assert.equal(found.command, "smbmap -H 10.10.10.10 -u guest -p '' -r Users -A '*.txt'");

  const downloaded = smbEnumPlan({
    tool: "smbmap",
    auth: "creds",
    target: host,
    user: "admin",
    password: "secret",
    share: "Users",
    examOn: true,
    action: "download",
    path: "Public/notes.txt",
  });
  assert.ok("command" in downloaded);
  if ("command" in downloaded) assert.equal(downloaded.command, "smbmap -H 10.10.10.10 -u admin -p secret --download Users/Public/notes.txt");

  const uploaded = smbEnumPlan({
    tool: "smbmap",
    auth: "creds",
    target: host,
    user: "admin",
    password: "secret",
    share: "Users",
    examOn: true,
    action: "upload",
    upload: "notes.txt",
    path: "Public/notes.txt",
  });
  assert.ok("command" in uploaded);
  if ("command" in uploaded) assert.equal(uploaded.command, "smbmap -H 10.10.10.10 -u admin -p secret --upload notes.txt Users/Public/notes.txt");
});

test("smbmap refuses a hash, a bad path, a bad pattern, and a deep walk", () => {
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "hash", target: host, user: "user", password: NT, share: "", examOn: true, action: "shares" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "Users", examOn: true, action: "list", path: "../etc" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "Users", examOn: true, action: "find", pattern: "*.txt;id" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "Users", examOn: true, action: "recurse", depth: "11" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "Users", examOn: true, action: "download" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "Users", examOn: true, action: "upload", upload: "../notes.txt", path: "notes.txt" }));
  assert.ok("error" in smbEnumPlan({ tool: "smbmap", auth: "null", target: host, user: "", password: "", share: "", examOn: true, action: "list" }));
});
