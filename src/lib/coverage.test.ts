import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { COVERAGE_RULES, coverageWorkspaceKey, evaluateCoverage } from "./coverage.ts";

/** Card ids and sections, read from the data files (they use extensionless imports). */
function readCards(): { ids: Set<string>; sectionOf: Map<string, string> } {
  const dir = new URL("../data/", import.meta.url);
  const ids = new Set<string>();
  const sectionOf = new Map<string, string>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
    const lines = readFileSync(new URL(file, dir), "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length - 1; i += 1) {
      const id = lines[i]!.match(/^\s+id: "([^"]+)",\s*$/);
      const section = lines[i + 1]!.match(/^\s+section: "([^"]+)",\s*$/);
      if (!id || !section) continue;
      ids.add(id[1]!);
      sectionOf.set(id[1]!, section[1]!);
    }
  }
  return { ids, sectionOf };
}

const { ids, sectionOf } = readCards();

function idsOf(nudges: { id: string }[]): string[] {
  return nudges.map((nudge) => nudge.id);
}

describe("coverage rules", () => {
  it("every rule points at real cards and a matching section", () => {
    assert.ok(ids.size > 100, "card data was read");
    const seen = new Set<string>();
    for (const rule of COVERAGE_RULES) {
      assert.equal(seen.has(rule.id), false, `duplicate rule ${rule.id}`);
      seen.add(rule.id);
      for (const id of [...rule.signalCards, ...rule.triedCards, rule.openCard]) {
        assert.equal(ids.has(id), true, `${rule.id} names unknown card ${id}`);
      }
      assert.equal(sectionOf.get(rule.openCard), rule.section, `${rule.id} section`);
      assert.equal(
        rule.triedCards.includes(rule.openCard),
        true,
        `${rule.id} opens a card that clears it`,
      );
      assert.ok(
        rule.signalCards.length > 0 ||
          (rule.signalPorts?.length ?? 0) > 0 ||
          (rule.signalServices?.length ?? 0) > 0,
      );
    }
  });

  it("says nothing on a fresh desk", () => {
    assert.deepEqual(evaluateCoverage({ done: [], unsure: [], ports: [] }), []);
  });

  it("SMB open but SMB shares not marked", () => {
    const ports = [{ port: "445", proto: "tcp" as const, service: "microsoft-ds" }];
    const nudges = evaluateCoverage({ done: [], unsure: [], ports });
    assert.deepEqual(idsOf(nudges), ["smb-shares"]);
    assert.equal(nudges[0]?.because, "445/tcp open");
    const marked = evaluateCoverage({ done: ["svc-smb"], unsure: [], ports });
    assert.equal(idsOf(marked).includes("smb-shares"), false);
    assert.equal(idsOf(marked).includes("smb-rpc"), true);
  });

  it("HTTP open but no directory brute force", () => {
    const nudges = evaluateCoverage({
      done: [],
      unsure: [],
      ports: [{ port: "8080", proto: "tcp", service: "http-proxy" }],
    });
    assert.deepEqual(idsOf(nudges), ["http-dirs", "http-finger"]);
    const tried = evaluateCoverage({
      done: [],
      unsure: ["web-dirs"],
      ports: [{ port: "80", proto: "tcp", service: "http" }],
    });
    assert.deepEqual(idsOf(tried), ["http-finger"]);
  });

  it("SSH open but the SSH card not marked, and unsure counts as tried", () => {
    const ports = [{ port: "22", proto: "tcp" as const, service: "ssh" }];
    assert.deepEqual(idsOf(evaluateCoverage({ done: [], unsure: [], ports })), ["ssh-keys"]);
    assert.deepEqual(idsOf(evaluateCoverage({ done: [], unsure: ["svc-ssh"], ports })), []);
    assert.deepEqual(idsOf(evaluateCoverage({ done: ["pw-sshkey"], unsure: [], ports })), []);
  });

  it("AD in play but no BloodHound or ldapsearch", () => {
    const byPort = evaluateCoverage({
      done: [],
      unsure: [],
      ports: [{ port: "88", proto: "tcp", service: "kerberos-sec" }],
    });
    assert.deepEqual(idsOf(byPort), ["ad-ldap", "ad-bloodhound"]);
    const byTick = evaluateCoverage({ done: ["svc-krb"], unsure: [], ports: [] });
    assert.deepEqual(idsOf(byTick), ["ad-ldap", "ad-bloodhound"]);
    const ldapDone = evaluateCoverage({ done: ["svc-krb", "svc-ldap"], unsure: [], ports: [] });
    assert.deepEqual(idsOf(ldapDone), ["ad-bloodhound"]);
  });

  it("matches UDP ports by protocol and strips ssl/ from service names", () => {
    assert.deepEqual(
      idsOf(
        evaluateCoverage({
          done: [],
          unsure: [],
          ports: [{ port: "161", proto: "udp", service: "snmp" }],
        }),
      ),
      ["snmp-walk"],
    );
    assert.deepEqual(
      idsOf(
        evaluateCoverage({
          done: [],
          unsure: [],
          ports: [{ port: "161", proto: "tcp", service: "unknown" }],
        }),
      ),
      [],
    );
    assert.deepEqual(
      idsOf(
        evaluateCoverage({
          done: [],
          unsure: [],
          ports: [{ port: "443", proto: "tcp", service: "ssl/http" }],
        }),
      ),
      ["http-dirs", "http-finger"],
    );
  });

  it("recon and privilege escalation follow-ups come from ticks", () => {
    assert.deepEqual(idsOf(evaluateCoverage({ done: ["recon-nmap"], unsure: [], ports: [] })), [
      "recon-udp",
    ]);
    assert.deepEqual(idsOf(evaluateCoverage({ done: ["lin-order"], unsure: [], ports: [] })), [
      "linux-peas",
    ]);
    assert.deepEqual(idsOf(evaluateCoverage({ done: [], unsure: ["win-land"], ports: [] })), [
      "windows-peas",
    ]);
  });

  it("skips a rule whose card is hidden", () => {
    const nudges = evaluateCoverage({
      done: [],
      unsure: [],
      ports: [{ port: "22", proto: "tcp", service: "ssh" }],
      hidden: ["svc-ssh"],
    });
    assert.deepEqual(nudges, []);
  });

  it("accepts extra rules so more can be added later", () => {
    const nudges = evaluateCoverage({
      done: ["svc-ftp"],
      unsure: [],
      ports: [],
      rules: [
        {
          id: "custom",
          service: "FTP",
          text: "FTP marked, custom follow-up missing.",
          signalCards: ["svc-ftp"],
          triedCards: ["svc-tftp"],
          openCard: "svc-tftp",
          section: "Services",
        },
      ],
    });
    assert.deepEqual(idsOf(nudges), ["custom"]);
  });

  it("keys dismissals by target, falling back to default", () => {
    assert.equal(coverageWorkspaceKey(""), "default");
    assert.equal(coverageWorkspaceKey(undefined), "default");
    assert.equal(coverageWorkspaceKey("  DC01.exam.local "), "dc01.exam.local");
    assert.equal(coverageWorkspaceKey("192.0.2.10"), "192.0.2.10");
  });
});
