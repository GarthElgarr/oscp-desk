/**
 * Methodology coverage tracker.
 * Small, data-driven rules that say "this service is in play, but a usual
 * follow-up card is not marked yet". A service is in play when one of its
 * cards is marked or unsure, or when a saved Nmap run shows its port open.
 * A follow-up counts as tried when it is marked or unsure.
 */

export type CoveragePort = {
  port: string;
  proto: "tcp" | "udp";
  service: string;
};

export type CoverageRule = {
  id: string;
  /** Short service label shown beside the nudge. */
  service: string;
  /** The nudge text. */
  text: string;
  /** The service is in play when any of these cards is marked or unsure. */
  signalCards: readonly string[];
  /** The service is in play when any of these ports is open. */
  signalPorts?: readonly { port: string; proto: "tcp" | "udp" }[];
  /** The service is in play when an open port reports one of these service names. */
  signalServices?: readonly string[];
  /** The nudge clears when any of these cards is marked or unsure. */
  triedCards: readonly string[];
  /** Card the nudge opens. */
  openCard: string;
  /** Section that holds openCard. */
  section: string;
};

const tcp = (...ports: string[]) => ports.map((port) => ({ port, proto: "tcp" as const }));
const udp = (...ports: string[]) => ports.map((port) => ({ port, proto: "udp" as const }));

export const COVERAGE_RULES: readonly CoverageRule[] = [
  {
    id: "recon-udp",
    service: "Recon",
    text: "TCP scan is marked, but UDP that matters is not marked yet.",
    signalCards: ["recon-nmap"],
    triedCards: ["recon-udp", "svc-udp"],
    openCard: "recon-udp",
    section: "Recon",
  },
  {
    id: "smb-shares",
    service: "SMB",
    text: "SMB is open, but SMB shares (null, guest, smbmap) is not marked yet.",
    signalCards: ["svc-rpc", "svc-netbios"],
    signalPorts: tcp("139", "445"),
    signalServices: ["microsoft-ds", "netbios-ssn"],
    triedCards: ["svc-smb"],
    openCard: "svc-smb",
    section: "Services",
  },
  {
    id: "smb-rpc",
    service: "SMB",
    text: "SMB shares is marked, but RPC and null SMB (users over rpcclient or enum4linux) is not marked yet.",
    signalCards: ["svc-smb"],
    triedCards: ["svc-rpc"],
    openCard: "svc-rpc",
    section: "Services",
  },
  {
    id: "http-dirs",
    service: "HTTP",
    text: "HTTP is open, but Directories and extensions (ffuf, gobuster, feroxbuster) is not marked yet.",
    signalCards: ["svc-http", "svc-https", "web-id"],
    signalPorts: tcp("80", "443", "8000", "8080", "8443"),
    signalServices: ["http", "https", "http-proxy", "http-alt", "https-alt"],
    triedCards: ["web-dirs"],
    openCard: "web-dirs",
    section: "Web",
  },
  {
    id: "http-finger",
    service: "HTTP",
    text: "HTTP is open, but Identify the app (title, headers, whatweb) is not marked yet.",
    signalCards: ["svc-http", "svc-https"],
    signalPorts: tcp("80", "443", "8000", "8080", "8443"),
    signalServices: ["http", "https", "http-proxy", "http-alt", "https-alt"],
    triedCards: ["web-id", "web-finger"],
    openCard: "web-id",
    section: "Web",
  },
  {
    id: "ssh-keys",
    service: "SSH",
    text: "SSH is open, but SSH and private keys (banner, key or password you already have) is not marked yet.",
    signalCards: [],
    signalPorts: tcp("22", "2222"),
    signalServices: ["ssh"],
    triedCards: ["svc-ssh", "pw-sshkey"],
    openCard: "svc-ssh",
    section: "Services",
  },
  {
    id: "ftp-anon",
    service: "FTP",
    text: "FTP is open, but the FTP card (anonymous login, listing) is not marked yet.",
    signalCards: [],
    signalPorts: tcp("21"),
    signalServices: ["ftp"],
    triedCards: ["svc-ftp"],
    openCard: "svc-ftp",
    section: "Services",
  },
  {
    id: "snmp-walk",
    service: "SNMP",
    text: "SNMP is open, but the SNMP card (community string, walk) is not marked yet.",
    signalCards: [],
    signalPorts: udp("161"),
    signalServices: ["snmp"],
    triedCards: ["svc-snmp"],
    openCard: "svc-snmp",
    section: "Services",
  },
  {
    id: "dns-enum",
    service: "DNS",
    text: "DNS is open, but the DNS card (zone transfer, names) is not marked yet.",
    signalCards: [],
    signalPorts: [...tcp("53"), ...udp("53")],
    signalServices: ["domain"],
    triedCards: ["svc-dns"],
    openCard: "svc-dns",
    section: "Services",
  },
  {
    id: "nfs-exports",
    service: "NFS",
    text: "NFS is open, but the NFS card (showmount, mount, root_squash) is not marked yet.",
    signalCards: [],
    signalPorts: tcp("2049"),
    signalServices: ["nfs"],
    triedCards: ["svc-nfs", "lin-nfs2"],
    openCard: "svc-nfs",
    section: "Services",
  },
  {
    id: "smtp-users",
    service: "SMTP",
    text: "SMTP is open, but the SMTP card (VRFY, user names) is not marked yet.",
    signalCards: [],
    signalPorts: tcp("25", "465", "587"),
    signalServices: ["smtp", "smtps", "submission"],
    triedCards: ["svc-smtp"],
    openCard: "svc-smtp",
    section: "Services",
  },
  {
    id: "ad-ldap",
    service: "AD",
    text: "This looks like a domain host, but LDAP (anonymous base search, users) is not marked yet.",
    signalCards: ["svc-krb", "ad-start", "ad-nocreds"],
    signalPorts: tcp("88", "389", "636", "3268"),
    signalServices: ["kerberos-sec", "ldap", "ldaps"],
    triedCards: ["svc-ldap"],
    openCard: "svc-ldap",
    section: "Services",
  },
  {
    id: "ad-bloodhound",
    service: "AD",
    text: "This looks like a domain host, but Reading BloodHound is not marked yet.",
    signalCards: ["svc-krb", "svc-ldap", "ad-start", "ad-nocreds", "ad-enum"],
    signalPorts: tcp("88"),
    signalServices: ["kerberos-sec"],
    triedCards: ["ad-bh"],
    openCard: "ad-bh",
    section: "Active Directory",
  },
  {
    id: "linux-peas",
    service: "Linux",
    text: "Linux privilege escalation is started, but Reading linpeas is not marked yet.",
    signalCards: ["lin-order"],
    triedCards: ["lin-peas-read"],
    openCard: "lin-peas-read",
    section: "Linux",
  },
  {
    id: "windows-peas",
    service: "Windows",
    text: "Windows privilege escalation is started, but Reading winPEAS is not marked yet.",
    signalCards: ["win-land"],
    triedCards: ["win-peas-read", "win-powerup"],
    openCard: "win-peas-read",
    section: "Windows",
  },
];

export type CoverageInput = {
  done: Iterable<string>;
  unsure: Iterable<string>;
  ports: readonly CoveragePort[];
  /** Cards hidden in the layout. A rule whose card is hidden is skipped. */
  hidden?: Iterable<string>;
  rules?: readonly CoverageRule[];
};

export type CoverageNudge = {
  id: string;
  service: string;
  text: string;
  openCard: string;
  section: string;
  /** Why the service counts as in play, for the small hint under the text. */
  because: string;
};

function serviceName(value: string): string {
  return value
    .toLowerCase()
    .replace(/^ssl\//, "")
    .replace(/\?$/, "");
}

function portHit(rule: CoverageRule, ports: readonly CoveragePort[]): CoveragePort | null {
  for (const port of ports) {
    if (rule.signalPorts?.some((want) => want.port === port.port && want.proto === port.proto))
      return port;
    const name = serviceName(port.service);
    if (name && rule.signalServices?.includes(name)) return port;
  }
  return null;
}

/** Rules that apply right now, before dismissals. Pure. */
export function evaluateCoverage(input: CoverageInput): CoverageNudge[] {
  const tried = new Set<string>([...input.done, ...input.unsure]);
  const hidden = new Set<string>(input.hidden ?? []);
  const nudges: CoverageNudge[] = [];
  for (const rule of input.rules ?? COVERAGE_RULES) {
    if (hidden.has(rule.openCard)) continue;
    if (rule.triedCards.some((id) => tried.has(id))) continue;
    const markedSignal = rule.signalCards.find((id) => tried.has(id));
    const port = markedSignal ? null : portHit(rule, input.ports);
    if (!markedSignal && !port) continue;
    nudges.push({
      id: rule.id,
      service: rule.service,
      text: rule.text,
      openCard: rule.openCard,
      section: rule.section,
      because: markedSignal ? "from your ticks" : `${port!.port}/${port!.proto} open`,
    });
  }
  return nudges;
}

/** Workspace key for dismissals: the Target IP, or "default" when it is empty. */
export function coverageWorkspaceKey(target: string | null | undefined): string {
  const clean = (target ?? "").trim().toLowerCase().slice(0, 64);
  return clean || "default";
}
