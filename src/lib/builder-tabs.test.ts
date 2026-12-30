import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the directory and buffer tabs are named dirs and bof", () => {
  const builders = readFileSync(new URL("../components/tool-builders.tsx", import.meta.url), "utf8");
  assert.match(builders, /dirs: "dirs"/);
  assert.match(builders, /bof: "bof"/);
  assert.equal(builders.includes('dirs: "gobuster"'), false);
  assert.equal(builders.includes('bof: "buffer"'), false);
  assert.match(builders, /"dirs" \| "smb" \| "bof"/);
  const study = readFileSync(new URL("../components/study-builders.tsx", import.meta.url), "utf8");
  assert.match(study, /id="builder-dirs"/);
  assert.match(study, /id="builder-bof"/);
  assert.match(study, /id="builder-smb"/);
  assert.match(study, /aria-pressed=\{value === option.id\}/);
  const smb = study.slice(study.indexOf("export function SmbBuilder"));
  assert.equal(smb.includes('<Field label="TOOL"><select'), false);
  assert.match(smb, /SMB_TOOLS/);
  const desk = readFileSync(new URL("./desk-places.ts", import.meta.url), "utf8");
  assert.match(desk, /\{ key: "smbclient", label: "smbclient builder", section: "Builders", anchor: "builder-smb", tool: "smb"/);
  assert.match(desk, /\{ key: "smbmap", label: "smbmap builder", section: "Builders", anchor: "builder-smb", tool: "smb"/);
});

test("the nxc card builds -M lsassy for the SMB LSASS action", () => {
  const builders = readFileSync(new URL("../components/tool-builders.tsx", import.meta.url), "utf8");
  assert.match(
    builders,
    /\{ id: "lsassy", label: "Dump LSASS", protocols: \["smb"\], note: "Needs local admin, the \(Pwn3d!\) line\. You are looking for a password or hash still in memory\." \}/,
  );
  assert.match(builders, /if \(picked\.id === "lsassy"\) bits\.push\("-M lsassy"\);/);
  assert.match(builders, /lsassy: "-M lsassy dumps credentials from LSASS\. You already need to be admin\."/);
  assert.equal(builders.includes('id: "lsassy", label: "Dump LSASS", protocols: ["ldap"'), false);
});

test("the Google Dorks builder is registered on the Builders tab", () => {
  const builders = readFileSync(new URL("../components/tool-builders.tsx", import.meta.url), "utf8");
  assert.match(builders, /"mail" \| "dorks"/);
  assert.match(builders, /dorks: "dorks"/);
  assert.match(builders, /GoogleDorksBuilder/);
  const panel = readFileSync(new URL("../components/google-dorks-builder.tsx", import.meta.url), "utf8");
  assert.match(panel, /id="builder-dorks"/);
  assert.match(panel, /Open in Google/);
  assert.match(panel, /target="_blank"/);
  assert.match(panel, /rel="noopener noreferrer"/);
  assert.match(panel, /placeholder="example.com"/);
  const desk = readFileSync(new URL("./desk-places.ts", import.meta.url), "utf8");
  const methodDesk = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /\{ key: "dorks", label: "Google Dorks", section: "Builders", anchor: "builder-dorks", tool: "dorks"/);
  assert.match(methodDesk, /want\("dorks", false\)/);
  assert.match(methodDesk, /count=\{30\}/);
});
