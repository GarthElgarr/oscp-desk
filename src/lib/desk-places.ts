/**
 * Places the desk search can jump to: panels and builder tabs.
 * Shared by the header search box and the Ctrl-K command palette so both stay in sync.
 * `tool` is a Builders sub-tab id (ToolId in tool-builders.tsx).
 */
export type DeskSearchHit = {
  key: string;
  label: string;
  section: string;
  anchor: string;
  blob: string;
  tool?: string;
  cardId?: string;
};

export const DESK_PLACES: DeskSearchHit[] = [
  { key: "uploads", label: "Uploads — file transfer", section: "Uploads", anchor: "panel-uploads", blob: "uploads transfer certutil wget tun0 file" },
  { key: "loot", label: "Loot", section: "Loot", anchor: "panel-loot", blob: "loot hash password nthash netntlm ssh key" },
  { key: "notes", label: "Notes", section: "Notes", anchor: "panel-notes", blob: "notes box write" },
  { key: "penelope", label: "Penelope listener", section: "Shells", anchor: "panel-penelope", blob: "penelope listener shell nc" },
  { key: "bloodhound", label: "BloodHound launcher", section: "Active Directory", anchor: "panel-bloodhound", blob: "bloodhound bloodhound-cli containers ui login 8080" },
  { key: "winrm", label: "Evil-WinRM", section: "Shells", anchor: "panel-winrm", blob: "evil-winrm winrm" },
  { key: "jwt", label: "JWT reader", section: "API", anchor: "panel-jwt", blob: "jwt bearer token api openapi swagger" },
  { key: "report", label: "Report", section: "Report", anchor: "panel-report", blob: "report write findings" },
  { key: "nmap-page", label: "Nmap reports", section: "Nmap", anchor: "panel-nmap", blob: "nmap scan report xml" },
  { key: "runs", label: "Runs", section: "Runs", anchor: "panel-runs", blob: "runs jobs terminal scan output" },
  { key: "msfvenom", label: "msfvenom builder", section: "Builders", anchor: "builder-msfvenom", tool: "msfvenom", blob: "msfvenom venom payload" },
  { key: "identify", label: "Hash identify", section: "Builders", anchor: "builder-identify", tool: "identify", blob: "hashid identify ntlm" },
  { key: "hashcat", label: "hashcat builder", section: "Builders", anchor: "builder-hashcat", tool: "hashcat", blob: "hashcat crack" },
  { key: "john", label: "john builder", section: "Builders", anchor: "builder-john", tool: "john", blob: "john ssh2john zip2john unshadow" },
  { key: "hydra", label: "hydra builder", section: "Builders", anchor: "builder-hydra", tool: "hydra", blob: "hydra password spray" },
  { key: "nxc", label: "NetExec builder", section: "Builders", anchor: "builder-nxc", tool: "nxc", blob: "nxc netexec smb" },
  { key: "local", label: "Kernel and sudo suggester", section: "Builders", anchor: "builder-local", tool: "local", blob: "kernel sudo suggester linpeas privesc" },
  { key: "udp", label: "UDP protocol scanner", section: "Builders", anchor: "builder-udp", tool: "udp", blob: "udp tftp snmp proto scanner" },
  { key: "nmap", label: "nmap builder", section: "Builders", anchor: "builder-nmap", tool: "nmap", blob: "nmap scan" },
  { key: "search", label: "searchsploit builder", section: "Builders", anchor: "builder-search", tool: "search", blob: "searchsploit exploit-db exploitdb" },
  { key: "snmp", label: "SNMP builder", section: "Builders", anchor: "builder-snmp", tool: "snmp", blob: "snmp onesixtyone snmpwalk" },
  { key: "tunnel", label: "Tunnel builder", section: "Builders", anchor: "builder-tunnel", tool: "tunnel", blob: "chisel ligolo tunnel pivot socks" },
  { key: "ligolo-sanity", label: "Ligolo-ng sanity check", section: "Tunneling", anchor: "ligolo-sanity", tool: "tunnel", blob: "ligolo sanity tun session start route listener autoroute ifconfig" },
  { key: "wfuzz", label: "wfuzz builder", section: "Builders", anchor: "builder-wfuzz", tool: "wfuzz", blob: "wfuzz fuzz vhost" },
  { key: "impacket", label: "Impacket builder", section: "Builders", anchor: "builder-impacket", tool: "impacket", blob: "impacket secretsdump psexec smb wmiexec" },
  { key: "smbclient", label: "smbclient builder", section: "Builders", anchor: "builder-smb", tool: "smb", blob: "smbclient smb shares list connect workgroup" },
  { key: "smbmap", label: "smbmap builder", section: "Builders", anchor: "builder-smb", tool: "smb", blob: "smbmap smb shares list download upload recursive" },
  { key: "ad", label: "BloodHound, Certipy, Kerbrute", section: "Builders", anchor: "builder-ad", tool: "ad", blob: "bloodhound certipy kerbrute adcs shadow spray userenum" },
  { key: "sql", label: "SQL Query", section: "Builders", anchor: "builder-sql", tool: "sql", blob: "sql query select insert update delete mysql postgresql mssql sqlite" },
  { key: "basic", label: "Base64 user and password", section: "Passwords", anchor: "builder-basic", tool: "basic", blob: "base64 basic auth delimiter burp username password" },
  { key: "mail", label: "Mail client", section: "Services", anchor: "builder-mail", tool: "mail", blob: "smtp pop3 imap starttls stls ehlo vrfy mail client" },
  { key: "dorks", label: "Google Dorks", section: "Builders", anchor: "builder-dorks", tool: "dorks", blob: "google dorks dork site filetype inurl intitle intext recon" },
  { key: "curl", label: "curl / HTTP request builder", section: "Builders", anchor: "builder-curl", tool: "curl", blob: "curl http request headers cookie post json bearer" },
  { key: "jwt", label: "JWT decoder", section: "Builders", anchor: "builder-jwt", tool: "jwt", blob: "jwt decode token header payload exp base64url" },
  { key: "hashmode", label: "Hash identifier + mode picker", section: "Builders", anchor: "builder-hashmode", tool: "hashmode", blob: "hash identify hash modes hashcat mode john format md5 sha ntlm bcrypt" },
  { key: "codec", label: "base64 / URL scratchpad", section: "Builders", anchor: "builder-codec", tool: "codec", blob: "base64 base64url url encode decode scratchpad" },
];
