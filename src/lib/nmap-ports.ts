export type OpenPort = {
  port: string;
  proto: "tcp" | "udp";
  service: string;
};

export type PortJump = {
  section: string;
  tool?: string;
  anchor: string;
  label: string;
  mapped: boolean;
};

export type PortPill = OpenPort & {
  jump: PortJump;
  text: string;
};

const OPEN_LINE = /^\s*(\d+)\/(tcp|udp)\s+open\s+(\S+)/i;

const HYDRA: PortJump = {
  section: "Passwords",
  tool: "hydra",
  anchor: "builder-hydra",
  label: "hydra",
  mapped: true,
};
const MAIL: PortJump = {
  section: "Services",
  tool: "mail",
  anchor: "builder-mail",
  label: "mail",
  mapped: true,
};
const DNS: PortJump = { section: "Services", anchor: "card-svc-dns", label: "DNS", mapped: true };
const WEB: PortJump = {
  section: "Web",
  tool: "ffuf",
  anchor: "builder-ffuf",
  label: "Web",
  mapped: true,
};
const NXC: PortJump = {
  section: "Active Directory",
  tool: "nxc",
  anchor: "builder-nxc",
  label: "nxc",
  mapped: true,
};
const SMB: PortJump = {
  section: "Active Directory",
  tool: "smb",
  anchor: "builder-smb",
  label: "SMB",
  mapped: true,
};
const SNMP: PortJump = {
  section: "Builders",
  tool: "snmp",
  anchor: "builder-snmp",
  label: "SNMP",
  mapped: true,
};
const IMPACKET: PortJump = {
  section: "Active Directory",
  tool: "impacket",
  anchor: "builder-impacket",
  label: "impacket",
  mapped: true,
};
const RDP: PortJump = {
  section: "Windows",
  anchor: "card-svc-rdp",
  label: "Windows",
  mapped: true,
};
const WINRM: PortJump = {
  section: "Windows",
  anchor: "panel-winrm",
  label: "Windows",
  mapped: true,
};
const SERVICES: PortJump = {
  section: "Services",
  anchor: "desk-results",
  label: "Services",
  mapped: false,
};

const BY_SERVICE: Record<string, PortJump> = {
  ftp: HYDRA,
  "ftp-data": HYDRA,
  ssh: HYDRA,
  smtp: MAIL,
  submission: MAIL,
  pop3: MAIL,
  pop3s: MAIL,
  imap: MAIL,
  imaps: MAIL,
  domain: DNS,
  dns: DNS,
  http: WEB,
  https: WEB,
  "http-alt": WEB,
  "http-proxy": WEB,
  kerberos: NXC,
  "kerberos-sec": NXC,
  kpasswd: NXC,
  ldap: NXC,
  ldaps: NXC,
  smb: SMB,
  "microsoft-ds": SMB,
  "netbios-ssn": SMB,
  snmp: SNMP,
  "ms-sql": IMPACKET,
  "ms-sql-s": IMPACKET,
  mssql: IMPACKET,
  mysql: HYDRA,
  rdp: RDP,
  "ms-wbt-server": RDP,
  winrm: WINRM,
  wsman: WINRM,
};

const BY_PORT: Record<string, PortJump> = {
  "21": HYDRA,
  "22": HYDRA,
  "25": MAIL,
  "53": DNS,
  "80": WEB,
  "88": NXC,
  "110": MAIL,
  "139": SMB,
  "143": MAIL,
  "161": SNMP,
  "389": NXC,
  "443": WEB,
  "445": SMB,
  "587": MAIL,
  "636": NXC,
  "1433": IMPACKET,
  "3268": NXC,
  "3306": HYDRA,
  "3389": RDP,
  "5985": WINRM,
  "5986": WINRM,
  "8000": WEB,
  "8080": WEB,
  "8443": WEB,
};

function serviceKey(service: string): string {
  return service
    .toLowerCase()
    .trim()
    .replace(/^ssl\//, "");
}

/** Open TCP and UDP ports from normal Nmap output. Closed and filtered lines stay out. */
export function parseOpenPorts(output: string): OpenPort[] {
  const seen = new Set<string>();
  const ports: OpenPort[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(OPEN_LINE);
    if (!match) continue;
    const port = match[1] ?? "";
    const proto = (match[2] ?? "").toLowerCase() === "udp" ? "udp" : "tcp";
    const service = (match[3] ?? "").replace(/[?,]$/, "");
    const key = `${port}/${proto}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ports.push({ port, proto, service });
  }
  return ports;
}

export function openPortsFromRows(
  rows: { port: string; proto: string; state: string; service: string }[],
): OpenPort[] {
  const seen = new Set<string>();
  const ports: OpenPort[] = [];
  for (const row of rows) {
    if (row.state !== "open") continue;
    const proto = row.proto.toLowerCase() === "udp" ? "udp" : "tcp";
    const key = `${row.port}/${proto}`;
    if (!row.port || seen.has(key)) continue;
    seen.add(key);
    ports.push({ port: row.port, proto, service: row.service });
  }
  return ports;
}

/** Desk section and builder for a common Nmap port or service name. */
export function portDestination(port: string, service: string): PortJump {
  const name = serviceKey(service);
  if (name && name !== "unknown" && BY_SERVICE[name]) return BY_SERVICE[name];
  return BY_PORT[port] ?? SERVICES;
}

export function portPillText(port: OpenPort, jump: PortJump): string {
  const service = port.service ? ` ${port.service}` : "";
  return `${port.port}/${port.proto}${service} -> ${jump.label}`;
}

export function portPills(ports: OpenPort[]): PortPill[] {
  return ports.map((port) => {
    const jump = portDestination(port.port, port.service);
    return { ...port, jump, text: portPillText(port, jump) };
  });
}

export function portPillsFromOutput(output: string): PortPill[] {
  return portPills(parseOpenPorts(output));
}
