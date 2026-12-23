import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  openPortsFromRows,
  parseOpenPorts,
  portDestination,
  portPillsFromOutput,
} from "./nmap-ports.ts";

const SAMPLE = `
Starting Nmap 7.94 ( https://nmap.org )
Nmap scan report for 10.10.10.10
PORT     STATE         SERVICE
21/tcp   closed        ftp
22/tcp   open          ssh
25/tcp   filtered      smtp
53/tcp   open          domain
80/tcp   open          http
88/tcp   open          kerberos-sec
110/tcp  open          pop3
139/tcp  open          netbios-ssn
143/tcp  open          imap
161/udp  open          snmp
389/tcp  open          ldap
443/tcp  open          https
445/tcp  open          microsoft-ds
445/tcp  open          microsoft-ds
587/tcp  open          submission
636/tcp  open          ldaps
1433/tcp open          ms-sql-s
3268/tcp open          ldap
3306/tcp open          mysql
3389/tcp open          ms-wbt-server
5985/tcp open          wsman
5986/tcp open          wsman
8000/tcp open          http-alt
8080/tcp open          http
8443/tcp open          https
9999/tcp open          unknown
22/tcp   open          ssh
Nmap done: 1 IP address (1 host up) scanned in 12.34 seconds
`;

describe("parseOpenPorts", () => {
  it("reads open TCP and UDP lines and ignores closed or filtered ports", () => {
    const ports = parseOpenPorts(SAMPLE);
    assert.deepEqual(
      ports.map((port) => `${port.port}/${port.proto} ${port.service}`),
      [
        "22/tcp ssh",
        "53/tcp domain",
        "80/tcp http",
        "88/tcp kerberos-sec",
        "110/tcp pop3",
        "139/tcp netbios-ssn",
        "143/tcp imap",
        "161/udp snmp",
        "389/tcp ldap",
        "443/tcp https",
        "445/tcp microsoft-ds",
        "587/tcp submission",
        "636/tcp ldaps",
        "1433/tcp ms-sql-s",
        "3268/tcp ldap",
        "3306/tcp mysql",
        "3389/tcp ms-wbt-server",
        "5985/tcp wsman",
        "5986/tcp wsman",
        "8000/tcp http-alt",
        "8080/tcp http",
        "8443/tcp https",
        "9999/tcp unknown",
      ],
    );
    assert.equal(
      ports.some((port) => port.port === "21" || port.port === "25"),
      false,
    );
  });

  it("deduplicates the same port and protocol", () => {
    const ports = parseOpenPorts("80/tcp open http\n80/tcp open http Apache\n80/udp open http\n");
    assert.deepEqual(ports, [
      { port: "80", proto: "tcp", service: "http" },
      { port: "80", proto: "udp", service: "http" },
    ]);
  });

  it("keeps only open rows from XML port tables", () => {
    const ports = openPortsFromRows([
      { port: "80", proto: "tcp", state: "open", service: "http" },
      { port: "81", proto: "tcp", state: "closed", service: "http" },
      { port: "161", proto: "udp", state: "open|filtered", service: "snmp" },
      { port: "80", proto: "tcp", state: "open", service: "http" },
    ]);
    assert.deepEqual(ports, [{ port: "80", proto: "tcp", service: "http" }]);
  });
});

describe("portDestination", () => {
  it("maps common ports and service names to desk builders", () => {
    assert.deepEqual(portDestination("21", "ftp"), {
      section: "Passwords",
      tool: "hydra",
      anchor: "builder-hydra",
      label: "hydra",
      mapped: true,
    });
    assert.equal(portDestination("22", "ssh").tool, "hydra");
    assert.equal(portDestination("25", "smtp").tool, "mail");
    assert.equal(portDestination("110", "pop3").anchor, "builder-mail");
    assert.equal(portDestination("143", "imap").section, "Services");
    assert.equal(portDestination("587", "submission").label, "mail");
    assert.equal(portDestination("53", "domain").anchor, "card-svc-dns");
    assert.equal(portDestination("80", "http").tool, "ffuf");
    assert.equal(portDestination("443", "https").section, "Web");
    assert.equal(portDestination("8000", "").tool, "ffuf");
    assert.equal(portDestination("8080", "http-alt").label, "Web");
    assert.equal(portDestination("8443", "https").anchor, "builder-ffuf");
    assert.equal(portDestination("88", "kerberos-sec").tool, "nxc");
    assert.equal(portDestination("389", "ldap").section, "Active Directory");
    assert.equal(portDestination("636", "ldaps").anchor, "builder-nxc");
    assert.equal(portDestination("3268", "ldap").tool, "nxc");
    assert.equal(portDestination("139", "netbios-ssn").tool, "smb");
    assert.equal(portDestination("445", "microsoft-ds").label, "SMB");
    assert.equal(portDestination("161", "snmp").section, "Builders");
    assert.equal(portDestination("1433", "ms-sql-s").tool, "impacket");
    assert.equal(portDestination("3306", "mysql").tool, "hydra");
    assert.equal(portDestination("3389", "ms-wbt-server").section, "Windows");
    assert.equal(portDestination("5985", "wsman").anchor, "panel-winrm");
    assert.equal(portDestination("5986", "winrm").section, "Windows");
  });

  it("lets a renamed service win over the port number", () => {
    assert.equal(portDestination("2222", "ssh").tool, "hydra");
    assert.equal(portDestination("8443", "unknown").tool, "ffuf");
    assert.equal(portDestination("81", "http").section, "Web");
  });

  it("sends unmapped open ports to Services", () => {
    const jump = portDestination("9999", "unknown");
    assert.equal(jump.section, "Services");
    assert.equal(jump.mapped, false);
    assert.equal(jump.label, "Services");
  });
});

describe("portPillsFromOutput", () => {
  it("builds compact jump labels from placeholder scan output", () => {
    const pills = portPillsFromOutput(
      "Nmap scan report for 10.10.10.10\n80/tcp open http\n445/tcp open microsoft-ds\n9999/tcp open unknown\n",
    );
    assert.deepEqual(
      pills.map((pill) => pill.text),
      ["80/tcp http -> Web", "445/tcp microsoft-ds -> SMB", "9999/tcp unknown -> Services"],
    );
  });
});
