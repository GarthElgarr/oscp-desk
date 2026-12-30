/**
 * The Builders sub-tabs, in the order the Builders tab strip shows them.
 * Mirrors ToolId and LABELS in src/components/tool-builders.tsx (a unit test checks they match).
 */
export type BuilderTab = { id: string; label: string; keywords: string };

export const BUILDER_TABS: readonly BuilderTab[] = [
  { id: "msfvenom", label: "msfvenom", keywords: "msfvenom venom payload" },
  { id: "identify", label: "identify", keywords: "hashid identify hash" },
  { id: "hashcat", label: "hashcat", keywords: "hashcat crack" },
  { id: "john", label: "john", keywords: "john ripper ssh2john zip2john" },
  { id: "hydra", label: "hydra", keywords: "hydra password spray login" },
  { id: "nxc", label: "nxc", keywords: "nxc netexec crackmapexec smb" },
  { id: "local", label: "kernel/sudo", keywords: "kernel sudo suggester privesc" },
  { id: "udp", label: "udp", keywords: "udp protocol scanner tftp snmp" },
  { id: "nmap", label: "nmap", keywords: "nmap scan" },
  { id: "snmp", label: "snmp", keywords: "snmp snmpwalk onesixtyone" },
  { id: "search", label: "searchsploit", keywords: "searchsploit exploit-db" },
  { id: "tunnel", label: "tunnel", keywords: "tunnel pivot socks chisel ligolo" },
  { id: "wfuzz", label: "wfuzz", keywords: "wfuzz fuzz vhost" },
  { id: "impacket", label: "impacket", keywords: "impacket secretsdump psexec" },
  { id: "ad", label: "AD tools", keywords: "bloodhound certipy kerbrute active directory" },
  { id: "basic", label: "base64", keywords: "base64 basic auth" },
  { id: "ffuf", label: "ffuf", keywords: "ffuf fuzz" },
  { id: "dirs", label: "dirs", keywords: "directory brute gobuster feroxbuster dirsearch" },
  { id: "smb", label: "smb", keywords: "smb smbclient smbmap shares" },
  { id: "bof", label: "bof", keywords: "buffer overflow" },
  { id: "sqli", label: "sqli", keywords: "sql injection sqlmap" },
  { id: "sql", label: "SQL Query", keywords: "sql query select insert update delete" },
  { id: "adhour", label: "AD hour", keywords: "active directory hour plan" },
  { id: "client", label: "client", keywords: "client side" },
  { id: "mail", label: "mail", keywords: "mail smtp pop3 imap" },
  { id: "dorks", label: "dorks", keywords: "google dorks dork" },
  { id: "curl", label: "curl", keywords: "curl http request" },
  { id: "jwt", label: "JWT", keywords: "jwt decode token" },
  { id: "hashmode", label: "hash modes", keywords: "hash identifier hash modes mode picker hashcat john" },
  { id: "codec", label: "encode", keywords: "base64 url encode decode scratchpad" },
];
