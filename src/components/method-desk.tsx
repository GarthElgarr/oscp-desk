import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, CircleHelp, Copy, Download, Search } from "lucide-react";
import { SECTIONS, TECHNIQUES, type Technique } from "@/data/methodology";
import { LAB_SCRIPTS, type LabScript } from "@/data/lab-scripts";
import { WHY as BASE_WHY } from "@/data/why";
import { SERVICE_WHY } from "@/data/why-services";
import { API_WHY } from "@/data/why-api";
import { JwtCheck } from "@/components/jwt-check";
import { ReportWriter } from "@/components/report-writer";
import { Builders, type ToolId } from "@/components/tool-builders";
import { UploadsPanel } from "@/components/uploads-panel";
import { WinrmCard } from "@/components/winrm-card";
import { PenelopeCard } from "@/components/penelope-card";
import { BloodhoundCard } from "@/components/bloodhound-card";
import { getLoot, getLootServer, subscribeLoot } from "@/lib/loot";
import { LootCard } from "@/components/loot-card";
import { NotesPanel } from "@/components/notes-panel";
import { InstallTools } from "@/components/install-tools";
import { GlobalConfig } from "@/components/global-config";
import { BrandLink } from "@/components/brand-link";
import { CoverImage } from "@/components/cover-image";
import { MatrixRain } from "@/components/matrix-rain";
import { RainColor } from "@/components/rain-color";
import { NetTrafficMonitor } from "@/components/net-traffic";
import { PacketWatchMonitor } from "@/components/packet-watch";
import { NmapReports } from "@/components/nmap-reports";
import { JobList } from "@/components/job-list";
import type { PortJump } from "@/lib/nmap-ports";
import { getExam, getExamServer, subscribeExam } from "@/lib/exam-lock";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { clearJobs, clearRunsAndLoot, getJobs, getJobsServer, subscribeJobs, syncJobs } from "@/lib/live-jobs";
import { CardBackupBar } from "@/components/card-backup-bar";
import { DESK_BACKUP_EVENT } from "@/lib/desk-backup";
import { NEW_BOX_EVENT } from "@/lib/new-box";
import { CardEditForm, CustomPill, EditCardButton, EditedPill } from "@/components/card-edit-controls";
import { CardColorBar, CardColorDot, ColorCardButton } from "@/components/card-color-controls";
import { cardHeaderStyle, cardPaintStyle } from "@/lib/card-color";
import { AddCustomCardPanel, CustomCardForm } from "@/components/custom-card-form";
import { applyDeskCardColor, resolvedCardColor } from "@/lib/desk-card-color";
import {
  CardManageBar,
  CardMoveButtons,
  CardSelectBox,
  HideCardButton,
  HiddenCardsPanel,
  SelectCardsBar,
  SidebarReorderBar,
  SidebarSectionRow,
} from "@/components/card-manage-controls";
import { downloadSelectedCards, readUploadFile } from "@/lib/card-files";
import { InCardChecks } from "@/components/in-card-checks";
import {
  getCardLayout,
  getCardLayoutServer,
  forgetCardOrder,
  hideCard,
  isBuiltInCardId,
  moveCardInSection,
  moveSidebarSection,
  orderedSections,
  resetSidebarSectionOrder,
  restoreCard,
  subscribeCardLayout,
  visibleCardIds,
} from "@/lib/card-layout";
import { useCardEditor } from "@/components/use-card-editor";
import {
  cardKey,
  cardSearchText,
  getCardEdits,
  getCardEditsServer,
  mergeCard,
  resetCard,
  saveCard,
  subscribeCardEdits,
  techniqueFields,
  type CardOverride,
  type CardText,
} from "@/lib/card-edits";
import {
  checksFor,
  customCardSearchText,
  customCardToInput,
  deleteCustomCard,
  getCustomCards,
  getCustomCardsServer,
  inCardChecksSearchText,
  isCustomCardSection,
  matchesDeskQuery,
  saveCustomCard,
  subscribeCustomCards,
  type CustomCard,
  type InCardCheck,
} from "@/lib/custom-cards";
import { installDeskCardCatalog } from "@/lib/desk-card-catalog";

installDeskCardCatalog();

const WHY: Record<string, string> = { ...BASE_WHY, ...SERVICE_WHY, ...API_WHY };

function aiHref(): string {
  if (typeof window === "undefined") return "/ai";
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/ai`;
}

function satHref(): string {
  if (typeof window === "undefined") return "/satellite";
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/satellite`;
}

const STORE = "oscp-field-notes-v1";
const UNSURE_STORE = "oscp-field-unsure-v1";

type DeskLink = { label: string; section: string; tool?: ToolId; anchor: string };

const CARD_LINKS: Record<string, DeskLink[]> = {
  "recon-nmap": [{ label: "Nmap scanner", section: "Nmap", tool: "nmap", anchor: "builder-nmap" }],
  "recon-search": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "recon-udp": [{ label: "UDP scanner", section: "Builders", tool: "udp", anchor: "builder-udp" }],
  "svc-ntp": [{ label: "UDP scanner", section: "Builders", tool: "udp", anchor: "builder-udp" }],
  "svc-snmp": [{ label: "SNMP", section: "Builders", tool: "snmp", anchor: "builder-snmp" }, { label: "UDP scanner", section: "Builders", tool: "udp", anchor: "builder-udp" }],
  "svc-tftp": [{ label: "UDP scanner", section: "Builders", tool: "udp", anchor: "builder-udp" }],
  "svc-ftp": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-ssh": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }, { label: "Loot", section: "Loot", anchor: "panel-loot" }],
  "svc-smb": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "svc-http": [{ label: "wfuzz", section: "Web", tool: "wfuzz", anchor: "builder-wfuzz" }],
  "svc-smtp": [{ label: "mail client", section: "Services", tool: "mail", anchor: "builder-mail" }, { label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-ldap": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "svc-mysql": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-mssql": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }, { label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "svc-rdp": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-winrm": [{ label: "evil-winrm", section: "Windows", anchor: "panel-winrm" }, { label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "svc-telnet": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-mail": [{ label: "mail client", section: "Services", tool: "mail", anchor: "builder-mail" }, { label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-vnc": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-postgres": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "svc-krb": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "web-dirs": [{ label: "wfuzz", section: "Web", tool: "wfuzz", anchor: "builder-wfuzz" }],
  "web-finger": [{ label: "wfuzz", section: "Web", tool: "wfuzz", anchor: "builder-wfuzz" }],
  "web-cms": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "web-wp": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "web-tomcat": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "web-jenkins": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "sh-penelope": [{ label: "Penelope", section: "Shells", anchor: "panel-penelope" }],
  "sh-penelope-sheet": [{ label: "Penelope", section: "Shells", anchor: "panel-penelope" }],
  "sh-msfvenom": [{ label: "msfvenom", section: "Shells", tool: "msfvenom", anchor: "builder-msfvenom" }],
  "sh-which": [{ label: "msfvenom", section: "Shells", tool: "msfvenom", anchor: "builder-msfvenom" }],
  "sh-bash": [{ label: "msfvenom", section: "Shells", tool: "msfvenom", anchor: "builder-msfvenom" }],
  "sh-php": [{ label: "msfvenom", section: "Shells", tool: "msfvenom", anchor: "builder-msfvenom" }],
  "sh-ps": [{ label: "msfvenom", section: "Shells", tool: "msfvenom", anchor: "builder-msfvenom" }],
  "sh-xfer-lin": [{ label: "Uploads", section: "Uploads", anchor: "panel-uploads" }],
  "sh-xfer-win": [{ label: "Uploads", section: "Uploads", anchor: "panel-uploads" }],
  "lin-kernel": [{ label: "Kernel / sudo", section: "Linux", tool: "local", anchor: "builder-local" }],
  "lin-baron": [{ label: "Kernel / sudo", section: "Linux", tool: "local", anchor: "builder-local" }],
  "lin-dirtypipe": [{ label: "Kernel / sudo", section: "Linux", tool: "local", anchor: "builder-local" }],
  "lin-pkexec": [{ label: "searchsploit", section: "Builders", tool: "search", anchor: "builder-search" }],
  "lin-creds": [{ label: "Loot", section: "Loot", anchor: "panel-loot" }],
  "win-kernel": [{ label: "Kernel / sudo", section: "Windows", tool: "local", anchor: "builder-local" }],
  "win-creds": [{ label: "Loot", section: "Loot", anchor: "panel-loot" }],
  "win-sam": [{ label: "impacket", section: "Windows", tool: "impacket", anchor: "builder-impacket" }, { label: "Identify", section: "Passwords", tool: "identify", anchor: "builder-identify" }],
  "ad-enum": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "BloodHound", section: "Builders", tool: "ad", anchor: "builder-ad" }],
  "ad-roast": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }, { label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "ad-pth": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "ad-dcsync": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "ad-nocreds": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "Kerbrute", section: "Builders", tool: "ad", anchor: "builder-ad" }],
  "ad-bh": [{ label: "BloodHound", section: "Active Directory", anchor: "panel-bloodhound" }, { label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "BloodHound collect", section: "Builders", tool: "ad", anchor: "builder-ad" }],
  "ad-deleg": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "ad-laps": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "ad-gpp": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "ad-shares": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "ad-ptt": [{ label: "impacket", section: "Active Directory", tool: "impacket", anchor: "builder-impacket" }],
  "ad-adcs": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }, { label: "Certipy", section: "Builders", tool: "ad", anchor: "builder-ad" }],
  "ad-zerologon": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "pw-id": [{ label: "Identify", section: "Passwords", tool: "identify", anchor: "builder-identify" }],
  "pw-john": [{ label: "john", section: "Passwords", tool: "john", anchor: "builder-john" }],
  "pw-archive": [{ label: "john", section: "Passwords", tool: "john", anchor: "builder-john" }],
  "pw-hashcat": [{ label: "hashcat", section: "Passwords", tool: "hashcat", anchor: "builder-hashcat" }],
  "pw-landed": [{ label: "Loot", section: "Loot", anchor: "panel-loot" }],
  "pw-linuxhash": [{ label: "john", section: "Passwords", tool: "john", anchor: "builder-john" }],
  "pw-sshkey": [{ label: "Loot", section: "Loot", anchor: "panel-loot" }],
  "pw-hydra": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }, { label: "base64", section: "Passwords", tool: "basic", anchor: "builder-basic" }],
  "pw-hydra-form": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "pw-spray": [{ label: "nxc", section: "Active Directory", tool: "nxc", anchor: "builder-nxc" }],
  "pw-reuse": [{ label: "hydra", section: "Passwords", tool: "hydra", anchor: "builder-hydra" }],
  "pv-when": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "tun-which": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "pv-ssh": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "pv-chisel": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "pv-ligolo": [
    { label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" },
    { label: "Ligolo-ng sanity check", section: "Tunneling", tool: "tunnel", anchor: "ligolo-sanity" },
  ],
  "pv-proxy": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "pv-px-use": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "tun-ligolo-agent": [
    { label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" },
    { label: "Ligolo-ng sanity check", section: "Tunneling", tool: "tunnel", anchor: "ligolo-sanity" },
  ],
  "tun-ligolo-back": [
    { label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" },
    { label: "Ligolo-ng sanity check", section: "Tunneling", tool: "tunnel", anchor: "ligolo-sanity" },
  ],
  "tun-chisel-win": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "tun-ssh-r": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "tun-socat": [{ label: "Tunnel builder", section: "Tunneling", tool: "tunnel", anchor: "builder-tunnel" }],
  "pv-files": [{ label: "Uploads", section: "Uploads", anchor: "panel-uploads" }],
  "jwt-read": [{ label: "JWT reader", section: "API", anchor: "panel-jwt" }],
  "jwt-trust": [{ label: "JWT reader", section: "API", anchor: "panel-jwt" }],
  "jwt-hmac": [{ label: "JWT reader", section: "API", anchor: "panel-jwt" }],
  "jwt-rs": [{ label: "JWT reader", section: "API", anchor: "panel-jwt" }],
  "jwt-kid": [{ label: "JWT reader", section: "API", anchor: "panel-jwt" }],
  "rep-live": [{ label: "Report", section: "Report", anchor: "panel-report" }],
  "rep-map": [{ label: "Report", section: "Report", anchor: "panel-report" }],
  "rep-flags": [{ label: "Report", section: "Report", anchor: "panel-report" }],
};

function loadIds(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(key);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(ids)) return new Set();
    return new Set(ids.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

function queryWords(value: string): string[] {
  return value.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function customAsTechnique(card: CustomCard): Technique {
  return {
    id: card.id,
    section: card.section,
    title: card.title,
    look: card.look,
    cmd: card.cmd,
    alive: card.alive,
    dead: card.dead,
    next: card.next,
  };
}

function showAddCard(section: string): boolean {
  return section === "All" || section === "Scripts" || isCustomCardSection(section);
}

type SearchHit = {
  key: string;
  label: string;
  section: string;
  anchor: string;
  blob: string;
  tool?: ToolId;
  cardId?: string;
};

const PLACES: SearchHit[] = [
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
  { key: "hashmode", label: "Hash identifier + mode picker", section: "Builders", anchor: "builder-hashmode", tool: "hashmode", blob: "hash identify hashcat mode john format md5 sha ntlm bcrypt" },
  { key: "codec", label: "base64 / URL scratchpad", section: "Builders", anchor: "builder-codec", tool: "codec", blob: "base64 base64url url encode decode scratchpad" },
];

function hitScore(label: string, value: string): number {
  const words = queryWords(value);
  const title = label.toLowerCase();
  let score = 0;
  for (const word of words) {
    if (title.startsWith(word)) score += 5;
    else if (title.includes(word)) score += 3;
    else score += 1;
  }
  return score;
}

export function MethodDesk() {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [section, setSection] = useState<string>("Exam");
  const [lootFocus, setLootFocus] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [unsure, setUnsure] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [openSource, setOpenSource] = useState<string | null>(null);
  const exam = useSyncExternalStore(subscribeExam, getExam, getExamServer);
  const edits = useSyncExternalStore(subscribeCardEdits, getCardEdits, getCardEditsServer);
  const custom = useSyncExternalStore(subscribeCustomCards, getCustomCards, getCustomCardsServer);
  const layout = useSyncExternalStore(subscribeCardLayout, getCardLayout, getCardLayoutServer);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmRuns, setConfirmRuns] = useState(false);
  const [runsBusy, setRunsBusy] = useState(false);
  const [runsNote, setRunsNote] = useState("");
  const [runsBad, setRunsBad] = useState(false);
  const [builderTab, setBuilderTab] = useState<ToolId | null>(null);
  const [jump, setJump] = useState<{ anchor: string; n: number } | null>(null);
  const [addingCard, setAddingCard] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [manageNote, setManageNote] = useState("");
  const [manageBad, setManageBad] = useState(false);
  const runs = useSyncExternalStore(subscribeJobs, getJobs, getJobsServer);

  useEffect(() => {
    void syncJobs();
  }, []);

  useEffect(() => {
    setDone(loadIds(STORE));
    setUnsure(loadIds(UNSURE_STORE));
    setReady(true);
  }, []);

  useEffect(() => {
    function onRestore() {
      setDone(loadIds(STORE));
      setUnsure(loadIds(UNSURE_STORE));
    }
    window.addEventListener(DESK_BACKUP_EVENT, onRestore);
    window.addEventListener(NEW_BOX_EVENT, onRestore);
    return () => {
      window.removeEventListener(DESK_BACKUP_EVENT, onRestore);
      window.removeEventListener(NEW_BOX_EVENT, onRestore);
    };
  }, []);

  useEffect(() => {
    const card = new URLSearchParams(window.location.search).get("card");
    if (!card) return;
    const item = TECHNIQUES.find((technique) => technique.id === card);
    const script = LAB_SCRIPTS.find((entry) => entry.id === card);
    const extra = getCustomCards().cards.find((entry) => entry.id === card);
    const sectionName = item?.section ?? (script ? "Scripts" : extra?.section);
    if (!sectionName) return;
    if (isBuiltInCardId(card) && getCardLayout().hidden.includes(card)) restoreCard(card);
    setQuery("");
    setOpenOnly(false);
    setSection(sectionName);
    setOpenCard(card);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORE, JSON.stringify([...done]));
  }, [done, ready]);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(UNSURE_STORE, JSON.stringify([...unsure]));
  }, [unsure, ready]);

  const hiddenIds = useMemo(() => new Set(layout.hidden), [layout.hidden]);

  const customIdsBySection = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const card of custom.cards) {
      const list = map.get(card.section) ?? [];
      list.push(card.id);
      map.set(card.section, list);
    }
    return map;
  }, [custom.cards]);

  const sidebarSections = useMemo(() => orderedSections(layout), [layout]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of SECTIONS) {
      map.set(s, visibleCardIds(layout, s, customIdsBySection.get(s) ?? []).length);
    }
    return map;
  }, [customIdsBySection, layout]);

  const scriptCount = visibleCardIds(layout, "Scripts", customIdsBySection.get("Scripts") ?? []).length;

  const allCount = SECTIONS.reduce((sum, name) => sum + (counts.get(name) ?? 0), 0);

  const orderedCards = useMemo(() => {
    if (section === "Builders" || section === "Uploads" || section === "Notes" || section === "Nmap" || section === "Runs" || section === "Loot") {
      return [] as { id: string; section: string; kind: "technique" | "script" | "custom" }[];
    }
    const techniques = new Map(TECHNIQUES.map((item) => [item.id, item]));
    const scripts = new Map(LAB_SCRIPTS.map((item) => [item.id, item]));
    const extras = new Map(custom.cards.map((card) => [card.id, card]));
    const sections = section === "All" ? sidebarSections : section === "Scripts" ? ["Scripts"] : [section];
    const rows: { id: string; section: string; kind: "technique" | "script" | "custom" }[] = [];
    for (const name of sections) {
      for (const id of visibleCardIds(layout, name, customIdsBySection.get(name) ?? [])) {
        if (openOnly && done.has(id)) continue;
        if (techniques.has(id)) rows.push({ id, section: name, kind: "technique" });
        else if (scripts.has(id)) rows.push({ id, section: "Scripts", kind: "script" });
        else if (extras.has(id)) rows.push({ id, section: name, kind: "custom" });
      }
    }
    return rows;
  }, [custom.cards, section, openOnly, done, layout, customIdsBySection, sidebarSections]);

  const selectableIds = orderedCards.map((row) => row.id);

  function toggle(id: string) {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setUnsure((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function toggleUnsure(id: string) {
    setUnsure((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setDone((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1200);
    } catch {
      setCopied(null);
    }
  }

  function jumpTo(link: DeskLink) {
    setQuery("");
    setOpenOnly(false);
    setSection(link.section);
    if (link.tool) setBuilderTab(link.tool);
    if (link.anchor.startsWith("card-")) setOpenCard(link.anchor.slice(5));
    setJump({ anchor: link.anchor, n: Date.now() });
  }

  function jumpPort(jump: PortJump) {
    jumpTo({
      label: jump.label,
      section: jump.section,
      tool: jump.tool as ToolId | undefined,
      anchor: jump.anchor,
    });
  }

  useEffect(() => {
    if (!jump) return;
    let tries = 0;
    let timer = 0;
    const go = () => {
      const node = document.getElementById(jump.anchor);
      if (!node && tries < 20) {
        tries += 1;
        timer = window.setTimeout(go, 40);
        return;
      }
      if (!node) return;
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      node.classList.add("ring-2", "ring-primary");
      window.setTimeout(() => node.classList.remove("ring-2", "ring-primary"), 1600);
    };
    timer = window.setTimeout(go, 0);
    return () => window.clearTimeout(timer);
  }, [jump]);

  function download(file: string, source: string) {
    const blob = new Blob([source], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const showTransfer = section === "Uploads" || section === "Shells";
  const showWinrm = section === "Windows" || section === "Shells";
  const showPenelope = section === "Shells";
  const showLoot = section === "Loot";
  const lootCount = useSyncExternalStore(subscribeLoot, getLoot, getLootServer).length;
  const builderTools = useMemo(() => {
    const tools: ToolId[] = [];
    const want = (id: ToolId, onSection: boolean) => {
      if (section === "Builders" || onSection) tools.push(id);
    };
    want("msfvenom", section === "Shells");
    want("identify", section === "Passwords");
    want("hashcat", section === "Passwords");
    want("john", section === "Passwords");
    want("hydra", section === "Passwords");
    want("basic", section === "Passwords");
    want("nxc", section === "Active Directory");
    want("local", section === "Linux" || section === "Windows");
    want("udp", false);
    want("nmap", section === "Nmap");
    want("snmp", false);
    want("search", false);
    want("tunnel", section === "Tunneling");
    want("wfuzz", section === "Web");
    want("impacket", section === "Active Directory" || section === "Windows" || section === "Passwords");
    want("ad", section === "Active Directory");
    want("ffuf", section === "Web");
    want("dirs", section === "Web");
    want("sqli", section === "Web");
    want("sql", false);
    want("client", section === "Web");
    want("smb", section === "Active Directory" || section === "Services");
    want("mail", section === "Services");
    want("adhour", section === "Active Directory");
    want("bof", section === "Windows");
    want("dorks", false);
    want("curl", false);
    want("jwt", false);
    want("hashmode", false);
    want("codec", false);
    return tools;
  }, [section]);

  const hits = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    const found: SearchHit[] = [];
    for (const place of PLACES) {
      if (matchesDeskQuery(`${place.label} ${place.blob}`, q)) found.push(place);
    }
    for (const item of TECHNIQUES) {
      if (hiddenIds.has(item.id)) continue;
      const view = mergeCard(techniqueFields(item, WHY[item.id] ?? ""), edits[cardKey("method", item.id)]);
      const blob = `${cardSearchText(item.section, view)} ${inCardChecksSearchText(checksFor(custom, item.id))}`;
      if (!matchesDeskQuery(blob, q)) continue;
      found.push({ key: `card-${item.id}`, label: view.title, section: item.section, anchor: `card-${item.id}`, blob, cardId: item.id });
    }
    for (const item of LAB_SCRIPTS) {
      if (hiddenIds.has(item.id)) continue;
      const view = mergeCard(
        techniqueFields({ ...item, cmd: item.run }, WHY[item.id] ?? ""),
        edits[cardKey("method", item.id)],
      );
      const blob = `${cardSearchText("Scripts", view)} ${inCardChecksSearchText(checksFor(custom, item.id))}`;
      if (!matchesDeskQuery(blob, q)) continue;
      found.push({ key: `script-${item.id}`, label: view.title, section: "Scripts", anchor: `script-${item.id}`, blob, cardId: item.id });
    }
    for (const card of custom.cards) {
      const blob = customCardSearchText(card, checksFor(custom, card.id));
      if (!matchesDeskQuery(blob, q)) continue;
      found.push({
        key: `card-${card.id}`,
        label: card.title,
        section: card.section,
        anchor: `card-${card.id}`,
        blob,
        cardId: card.id,
      });
    }
    found.sort((a, b) => hitScore(b.label, q) - hitScore(a.label, q));
    return found;
  }, [query, edits, custom, hiddenIds]);

  function openSearch(hit: SearchHit) {
    setQuery("");
    setSearchOpen(false);
    setOpenOnly(false);
    setSection(hit.section);
    if (hit.tool) setBuilderTab(hit.tool);
    if (hit.cardId) setOpenCard(hit.cardId);
    setJump({ anchor: hit.anchor, n: Date.now() });
  }
  const tracked = [...TECHNIQUES, ...LAB_SCRIPTS, ...custom.cards].filter((item) => !hiddenIds.has(item.id));
  const total = tracked.length;
  const marked = tracked.filter((t) => done.has(t.id)).length;
  const unsureCount = tracked.filter((t) => unsure.has(t.id)).length;

  function customIdsFor(name: string): string[] {
    return customIdsBySection.get(name) ?? [];
  }

  function sectionIds(name: string): string[] {
    return visibleCardIds(layout, name, customIdsFor(name));
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="relative min-h-screen text-fg">
      <MatrixRain />
      <div className="relative z-10">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 bg-bg px-4 py-5 sm:px-6">
          <CoverImage />
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs tracking-widest text-primary">FIELD NOTES</p>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl"><BrandLink /> Desk</h1>
                <p className="mt-1 max-w-2xl text-sm text-muted">
                  Each check is a description, then an example of a result that means pursue, and an example that means stop and move on. Click a title to open that card, and click it again to close it. Mark ticks it done. Unsure means you think it is done and you will check it later. Reset desk clears both ticks and the runs. Notes, loot, and the report stay until you delete those yourself.
                </p>
              </div>
              <div className="flex w-full max-w-sm shrink-0 flex-col gap-2 sm:ml-auto sm:w-[22.5rem]">
                <NetTrafficMonitor />
                <PacketWatchMonitor />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-sm text-muted">
                {marked}/{total} checked{unsureCount ? ` · ${unsureCount} unsure` : ""}
              </p>
              <RainColor />
              {exam.on ? (
                <span className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">AI desk off for the exam</span>
              ) : (
                <a
                  href={aiHref()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
                >
                  Kerberos AI Desk
                </a>
              )}
              {exam.on ? (
                <span className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">Satellite desk off for the exam</span>
              ) : (
                <a
                  href={satHref()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
                >
                  Kerberos Satellite Desk
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  setDone(new Set());
                  setUnsure(new Set());
                  setQuery("");
                  setSection("Exam");
                  setOpenCard(null);
                  setOpenOnly(false);
                  setConfirmClear(false);
                  void clearJobs();
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
              >
                {confirmClear ? "Confirm reset" : "Reset desk"}
              </button>
              {confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
          <CardBackupBar />
          {showAddCard(section) ? (
            <CardManageBar
              hiddenCount={layout.hidden.length}
              selectMode={selectMode}
              adding={addingCard}
              note={manageNote}
              bad={manageBad}
              onAdd={() => {
                setAddingCard(true);
                setManageNote("");
                setManageBad(false);
              }}
              onUpload={(file) => {
                readUploadFile(file, (note, bad) => {
                  setManageNote(note);
                  setManageBad(bad);
                });
              }}
              onSelectMode={() => {
                setSelectMode((value) => !value);
                setSelected(new Set());
              }}
              onShowHidden={() => setShowHidden(true)}
            />
          ) : null}
          {showAddCard(section) && selectMode ? (
            <SelectCardsBar
              selectedCount={selected.size}
              sectionLabel={section === "All" ? "this list" : section}
              sectionCount={selectableIds.length}
              onSelectSection={() => setSelected(new Set(selectableIds))}
              onClear={() => setSelected(new Set())}
              onDownload={() => {
                const result = downloadSelectedCards([...selected]);
                setManageNote(result.note);
                setManageBad(result.bad);
              }}
              onExportSection={() => {
                const result = downloadSelectedCards(selectableIds);
                setManageNote(result.note);
                setManageBad(result.bad);
              }}
            />
          ) : null}
          <div className="relative flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <label className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2">
                <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setSearchOpen(false);
                  }}
                  placeholder="Search: smb, uploads, hydra, nxc"
                  className="w-full min-w-0 bg-transparent text-sm text-fg outline-none placeholder:text-muted"
                  role="combobox"
                  aria-expanded={searchOpen && hits.length > 0}
                  aria-autocomplete="list"
                />
                {query.trim() ? <span className="shrink-0 font-mono text-xs text-primary">{hits.length}</span> : null}
              </label>
              {searchOpen && query.trim() ? (
                <div
                  className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-border bg-surface shadow-lg"
                  onMouseDown={(event) => event.preventDefault()}
                >
                  {hits.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted">Nothing matches. Add a different word.</p>
                  ) : (
                    <>
                      <p className="border-b border-border px-3 py-2 font-mono text-xs text-muted">
                        {hits.length} {hits.length === 1 ? "match" : "matches"}. Keep typing to narrow, then click.
                      </p>
                      {hits.slice(0, 12).map((hit) => (
                        <button
                          key={hit.key}
                          type="button"
                          onClick={() => openSearch(hit)}
                          className="flex w-full min-w-0 items-baseline gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-raised"
                        >
                          <span className="min-w-0 flex-1 text-sm text-fg">{hit.label}</span>
                          <span className="shrink-0 font-mono text-xs text-primary">{hit.section}</span>
                        </button>
                      ))}
                      {hits.length > 12 ? <p className="px-3 py-2 text-xs text-muted">Add another word. {hits.length - 12} more are hidden.</p> : null}
                    </>
                  )}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              aria-pressed={openOnly}
              onClick={() => setOpenOnly((v) => !v)}
              className={
                "inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-sm " +
                (openOnly
                  ? "border-primary bg-raised text-fg"
                  : "border-border bg-bg text-muted")
              }
            >
              {openOnly ? "Showing open" : "Hide checked"}
            </button>
          </div>
          <InstallTools />
          <GlobalConfig
            onBloodHound={() => {
              setQuery("");
              setOpenOnly(false);
              setSection("Active Directory");
              setJump({ anchor: "panel-bloodhound", n: Date.now() });
            }}
          />
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
        <nav className="desk-scroll flex w-full min-w-0 gap-2 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:flex-col lg:overflow-y-auto lg:pb-0">
          <SidebarReorderBar
            reordering={reordering}
            onToggle={() => setReordering((value) => !value)}
            onReset={() => resetSidebarSectionOrder()}
          />
          <SectionButton
            label="All"
            count={allCount}
            active={section === "All"}
            onClick={() => setSection("All")}
          />
          {sidebarSections.map((s, index) => (
            <SidebarSectionRow
              key={s}
              label={s}
              count={counts.get(s) ?? 0}
              active={section === s}
              reordering={reordering}
              canUp={index > 0}
              canDown={index < sidebarSections.length - 1}
              onClick={() => setSection(s)}
              onUp={() => moveSidebarSection(s, -1)}
              onDown={() => moveSidebarSection(s, 1)}
            />
          ))}
          <SectionButton
            label="Notes"
            count={0}
            active={section === "Notes"}
            onClick={() => setSection("Notes")}
          />
          <SectionButton
            label="Loot"
            count={lootCount}
            active={section === "Loot"}
            onClick={() => setSection("Loot")}
          />
          <SectionButton
            label="Uploads"
            count={0}
            active={section === "Uploads"}
            onClick={() => setSection("Uploads")}
          />
          <SectionButton
            label="Runs"
            count={runs.length}
            active={section === "Runs"}
            onClick={() => setSection("Runs")}
          />
          <SectionButton
            label="Nmap"
            count={0}
            active={section === "Nmap"}
            onClick={() => setSection("Nmap")}
          />
          <SectionButton
            label="Scripts"
            count={scriptCount}
            active={section === "Scripts"}
            onClick={() => setSection("Scripts")}
          />
          <SectionButton
            label="Builders"
            count={30}
            active={section === "Builders"}
            onClick={() => setSection("Builders")}
          />
        </nav>

        <main id="desk-results" className="flex min-w-0 scroll-mt-4 flex-col gap-4">
          {showTransfer ? <UploadsPanel /> : null}
          {showLoot ? <LootCard focusId={lootFocus} /> : null}
          {showPenelope ? <PenelopeCard /> : null}
          {showWinrm ? <WinrmCard /> : null}
          {section === "Active Directory" ? <BloodhoundCard /> : null}
          {section === "Notes" ? <NotesPanel onOpenLoot={(id) => { setLootFocus(id); setSection("Loot"); }} /> : null}
          {section === "Runs" ? (
            <article id="panel-runs" className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
              <div className="border-b border-border px-4 py-3">
                <p className="font-mono text-xs text-primary">Runs</p>
                <h2 className="text-lg font-semibold">Scans and tools</h2>
                <p className="mt-1 text-sm text-muted">
                  Nmap, the UDP scanner, searchsploit, the kernel and sudo suggester, hydra, wfuzz, hashcat, john, impacket, and the install. Leaving a page does not stop one, and a finished run stays after you restart the desk.
                  Kill ends that process and keeps the output. Remove drops that one, and for nmap it also deletes the saved files. Tool output is stored as the tool printed it, including a hydra line that says password:, in 0600 files. Clear run log removes that output, the saved run log, the hydra and crack files, SNMP community files, and systeminfo files from the suggester. It does not remove the Loot list, the readme, or the exam ledger, and it waits while a run is still going.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={runsBusy}
                    onClick={() => {
                      if (!confirmRuns) {
                        setConfirmRuns(true);
                        setRunsNote("");
                        return;
                      }
                      setConfirmRuns(false);
                      setRunsBusy(true);
                      void clearRunsAndLoot()
                        .then((note) => {
                          setRunsBad(Boolean(note));
                          setRunsNote(note ?? "Run log cleared.");
                        })
                        .catch(() => {
                          setRunsBad(true);
                          setRunsNote("The run log was not cleared. Try again.");
                        })
                        .finally(() => setRunsBusy(false));
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
                  >
                    {confirmRuns ? "Confirm clear run log" : "Clear run log"}
                  </button>
                  {confirmRuns ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRuns(false);
                        setRunsNote("");
                      }}
                      className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
                {runsNote ? <p className={"mt-2 text-sm " + (runsBad ? "text-dead" : "text-muted")}>{runsNote}</p> : null}
              </div>
              <div className="px-4 py-4">
                <JobList empty="Nothing here yet. A finished run stays until you remove that one, or clear the run log. Reset desk also clears runs." onJump={jumpPort} />
              </div>
            </article>
          ) : null}
          {builderTools.length > 0 ? <Builders key={builderTools.join(",")} tools={builderTools} tab={builderTab} onTab={setBuilderTab} onJump={jumpPort} /> : null}
          {section === "Nmap" ? (
            <NmapReports
              onOpenCard={(id, next) => {
                setQuery("");
                setOpenOnly(false);
                setSection(next);
                setOpenCard(id);
              }}
              onJump={jumpPort}
            />
          ) : null}
          {section === "API" ? <JwtCheck /> : null}
          {section === "Report" ? <ReportWriter /> : null}
          {showHidden ? <HiddenCardsPanel layout={layout} onClose={() => setShowHidden(false)} /> : null}
          {showAddCard(section) && addingCard ? (
            <AddCustomCardPanel
              key={`add-${section}`}
              section={section}
              open
              onOpenChange={setAddingCard}
              onCreated={(id, cardSection) => {
                setAddingCard(false);
                setQuery("");
                setOpenOnly(false);
                setSection(cardSection);
                setOpenCard(id);
              }}
            />
          ) : null}
          {orderedCards.map((row) => {
            const ids = sectionIds(row.section);
            const index = ids.indexOf(row.id);
            const move = {
              canUp: index > 0,
              canDown: index >= 0 && index < ids.length - 1,
              onUp: () => moveCardInSection(row.section, customIdsFor(row.section), row.id, -1),
              onDown: () => moveCardInSection(row.section, customIdsFor(row.section), row.id, 1),
            };
            if (row.kind === "script") {
              const s = LAB_SCRIPTS.find((item) => item.id === row.id);
              if (!s) return null;
              return (
                <ScriptCard
                  key={s.id}
                  item={s}
                  why={WHY[s.id] ?? ""}
                  override={edits[cardKey("method", s.id)]}
                  open={openCard === s.id}
                  checked={done.has(s.id)}
                  unsure={unsure.has(s.id)}
                  copied={copied === s.id}
                  sourceOpen={openSource === s.id}
                  onOpen={() => setOpenCard((id) => (id === s.id ? null : s.id))}
                  onToggle={() => toggle(s.id)}
                  onUnsure={() => toggleUnsure(s.id)}
                  onCopy={() => copy(s.id, s.source)}
                  onDownload={() => download(s.file, s.source)}
                  onToggleSource={() => setOpenSource((id) => (id === s.id ? null : s.id))}
                  checks={checksFor(custom, s.id)}
                  copiedCheck={copied}
                  onCopyCheck={copy}
                  selectMode={selectMode}
                  selected={selected.has(s.id)}
                  onSelect={() => toggleSelected(s.id)}
                  canUp={move.canUp}
                  canDown={move.canDown}
                  onMoveUp={move.onUp}
                  onMoveDown={move.onDown}
                  onHide={() => hideCard(s.id)}
                  color={resolvedCardColor(s.id, layout, custom)}
                />
              );
            }
            if (row.kind === "technique") {
              const t = TECHNIQUES.find((item) => item.id === row.id);
              if (!t) return null;
              return (
                <Card
                  key={t.id}
                  item={t}
                  why={WHY[t.id] ?? ""}
                  override={edits[cardKey("method", t.id)]}
                  open={openCard === t.id}
                  checked={done.has(t.id)}
                  unsure={unsure.has(t.id)}
                  copied={copied === t.id}
                  onOpen={() => setOpenCard((id) => (id === t.id ? null : t.id))}
                  onToggle={() => toggle(t.id)}
                  onUnsure={() => toggleUnsure(t.id)}
                  onCopy={() =>
                    copy(
                      t.id,
                      mergeCard(techniqueFields(t, WHY[t.id] ?? ""), edits[cardKey("method", t.id)]).cmd,
                    )
                  }
                  links={CARD_LINKS[t.id] ?? []}
                  onJump={jumpTo}
                  checks={checksFor(custom, t.id)}
                  copiedCheck={copied}
                  onCopyCheck={copy}
                  selectMode={selectMode}
                  selected={selected.has(t.id)}
                  onSelect={() => toggleSelected(t.id)}
                  canUp={move.canUp}
                  canDown={move.canDown}
                  onMoveUp={move.onUp}
                  onMoveDown={move.onDown}
                  onHide={() => hideCard(t.id)}
                  color={resolvedCardColor(t.id, layout, custom)}
                />
              );
            }
            const card = custom.cards.find((item) => item.id === row.id);
            if (!card) return null;
            return (
              <Card
                key={card.id}
                item={customAsTechnique(card)}
                why={card.why}
                override={undefined}
                custom
                open={openCard === card.id}
                checked={done.has(card.id)}
                unsure={unsure.has(card.id)}
                copied={copied === card.id}
                onOpen={() => setOpenCard((id) => (id === card.id ? null : card.id))}
                onToggle={() => toggle(card.id)}
                onUnsure={() => toggleUnsure(card.id)}
                onCopy={() => copy(card.id, card.cmd)}
                links={[]}
                onJump={jumpTo}
                checks={checksFor(custom, card.id)}
                copiedCheck={copied}
                onCopyCheck={copy}
                selectMode={selectMode}
                selected={selected.has(card.id)}
                onSelect={() => toggleSelected(card.id)}
                canUp={move.canUp}
                canDown={move.canDown}
                onMoveUp={move.onUp}
                onMoveDown={move.onDown}
                color={resolvedCardColor(card.id, layout, custom)}
                onMoved={(nextSection) => {
                  forgetCardOrder(card.id);
                  setSection(nextSection);
                  setOpenCard(card.id);
                }}
                onDelete={() => {
                  deleteCustomCard(card.id);
                  forgetCardOrder(card.id);
                  setSelected((prev) => {
                    if (!prev.has(card.id)) return prev;
                    const next = new Set(prev);
                    next.delete(card.id);
                    return next;
                  });
                  setDone((prev) => {
                    if (!prev.has(card.id)) return prev;
                    const next = new Set(prev);
                    next.delete(card.id);
                    return next;
                  });
                  setUnsure((prev) => {
                    if (!prev.has(card.id)) return prev;
                    const next = new Set(prev);
                    next.delete(card.id);
                    return next;
                  });
                  setOpenCard((id) => (id === card.id ? null : id));
                }}
              />
            );
          })}
          {showAddCard(section) && !addingCard ? (
            <AddCustomCardPanel
              key={section}
              section={section}
              onCreated={(id, cardSection) => {
                setQuery("");
                setOpenOnly(false);
                setSection(cardSection);
                setOpenCard(id);
              }}
            />
          ) : null}
        </main>
      </div>
      </div>
    </div>
  );
}

function ScriptCard({
  item,
  why,
  override,
  open,
  checked,
  unsure,
  copied,
  sourceOpen,
  onOpen,
  onToggle,
  onUnsure,
  onCopy,
  onDownload,
  onToggleSource,
  checks,
  copiedCheck,
  onCopyCheck,
  selectMode = false,
  selected = false,
  onSelect,
  canUp = false,
  canDown = false,
  onMoveUp,
  onMoveDown,
  onHide,
  color,
}: {
  item: LabScript;
  why: string;
  override: CardOverride | undefined;
  open: boolean;
  checked: boolean;
  unsure: boolean;
  copied: boolean;
  sourceOpen: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onUnsure: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onToggleSource: () => void;
  checks: InCardCheck[];
  copiedCheck: string | null;
  onCopyCheck: (id: string, text: string) => void;
  selectMode?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  canUp?: boolean;
  canDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onHide?: () => void;
  color?: string;
}) {
  const factory = useMemo(() => techniqueFields({ ...item, cmd: item.run }, why), [item, why]);
  const editor = useCardEditor(
    factory,
    override,
    (draft) => saveCard(cardKey("method", item.id), factory, draft),
    () => resetCard(cardKey("method", item.id)),
  );
  const [runCopied, setRunCopied] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <article
      id={`script-${item.id}`}
      ref={ref}
      className={"min-w-0 scroll-mt-4 overflow-hidden rounded-lg border bg-surface " + (unsure ? "border-[#8a5a20]" : "border-border")}
      style={cardPaintStyle(color, unsure)}
    >
      <div className="flex items-stretch" style={cardHeaderStyle(color)}>
        {selectMode && onSelect ? <CardSelectBox title={editor.view.title} checked={selected} onChange={onSelect} /> : null}
        <button
          type="button"
          onClick={() => {
            if (open) editor.setEditing(false);
            onOpen();
          }}
          aria-expanded={open}
          className="flex min-h-14 min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left"
        >
          <ChevronDown className={"mt-1 size-4 shrink-0 text-muted " + (open ? "rotate-180" : "")} aria-hidden="true" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-mono text-xs text-primary">
              <CardColorDot color={color} />
              Scripts
            </span>
            <span className="flex flex-wrap items-center gap-2 text-lg font-semibold text-fg">
              <span>{editor.view.title}</span>
              {editor.edited ? <EditedPill /> : null}
            </span>
            {open ? (
              <span className="mt-1 block break-all font-mono text-xs text-muted">{item.file}</span>
            ) : (
              <span className="mt-1 line-clamp-2 block text-sm text-muted">{editor.view.look}</span>
            )}
          </span>
        </button>
        <div className="flex shrink-0 flex-col items-end justify-center gap-1 py-2 pr-3">
          <div className="flex items-center gap-1">
          {editor.editing ? null : (
            <EditCardButton
              onClick={() => {
                editor.begin();
                if (!open) onOpen();
              }}
            />
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={checked}
            className={
              "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm " +
              (checked
                ? "border-alive bg-alive-bg text-alive"
                : "border-border bg-bg text-muted")
            }
          >
            <Check className="size-4" aria-hidden="true" />
            {checked ? "Done" : "Mark"}
          </button>
          <button
            type="button"
            onClick={onUnsure}
            aria-pressed={unsure}
            className={
              "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm " +
              (unsure
                ? "border-[#8a5a20] bg-[#3a2a14] text-[#e0a15a]"
                : "border-border bg-bg text-muted")
            }
          >
            <CircleHelp className="size-4" aria-hidden="true" />
            {unsure ? "Check later" : "Unsure"}
          </button>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {onMoveUp && onMoveDown ? (
              <CardMoveButtons
                title={editor.view.title}
                canUp={canUp}
                canDown={canDown}
                onUp={onMoveUp}
                onDown={onMoveDown}
              />
            ) : null}
            {onHide && !editor.editing ? <HideCardButton title={editor.view.title} onHide={onHide} /> : null}
            {editor.editing ? null : (
              <ColorCardButton
                title={editor.view.title}
                color={color}
                open={colorOpen}
                onClick={() => setColorOpen((value) => !value)}
              />
            )}
          </div>
        </div>
      </div>
      {colorOpen ? (
        <div className="border-t border-border px-4 py-2">
          <CardColorBar key={color ?? "none"} cardId={item.id} color={color} />
        </div>
      ) : null}
      {open ? (
      <div className="flex flex-col gap-4 border-t border-border px-4 py-4">
        {editor.editing ? (
          <CardEditForm
            draft={editor.draft}
            onChange={editor.setField}
            onSave={editor.save}
            onCancel={editor.cancel}
            onReset={editor.reset}
          />
        ) : (
        <>
        <Block label="What this check is" body={editor.view.look} />
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="font-mono text-xs tracking-wide text-muted">RUN</p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(editor.view.cmd).then(() => {
                  setRunCopied(true);
                  window.setTimeout(() => setRunCopied(false), 1200);
                });
              }}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {runCopied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
            {editor.view.cmd}
          </pre>
          <WhyBlock text={editor.view.why} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-lg bg-alive-bg p-3">
            <p className="font-mono text-xs text-alive">PURSUE</p>
            <p className="mt-1 text-sm text-muted">You saw something like this. Stay on it.</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg">
              {editor.view.alive}
            </pre>
          </div>
          <div className="min-w-0 rounded-lg bg-dead-bg p-3">
            <p className="font-mono text-xs text-dead">STOP</p>
            <p className="mt-1 text-sm text-muted">You saw something like this. Tick it and move on.</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg">
              {editor.view.dead}
            </pre>
          </div>
        </div>
        <Block label="Next" body={editor.view.next} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
          >
            <Copy className="size-4" aria-hidden="true" />
            {copied ? "Copied" : "Copy script"}
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg px-3 text-sm text-muted"
          >
            <Download className="size-4" aria-hidden="true" />
            Download
          </button>
          <button
            type="button"
            onClick={onToggleSource}
            aria-expanded={sourceOpen}
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
          >
            {sourceOpen ? "Hide source" : "Show source"}
          </button>
        </div>
        {sourceOpen ? (
          <pre className="max-h-96 max-w-full overflow-auto whitespace-pre rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
            {item.source}
          </pre>
        ) : null}
        <InCardChecks parentId={item.id} checks={checks} copied={copiedCheck} onCopy={onCopyCheck} />
        </>
        )}
      </div>
      ) : null}
    </article>
  );
}

function SectionButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm lg:w-full " +
        (active
          ? "border-primary bg-raised text-fg"
          : "border-border bg-surface text-muted hover:text-fg")
      }
    >
      <span>{label}</span>
      <span className="font-mono text-xs">{count}</span>
    </button>
  );
}

function Card({
  item,
  why,
  override,
  custom = false,
  open,
  checked,
  unsure,
  copied,
  onOpen,
  onToggle,
  onUnsure,
  onCopy,
  links,
  onJump,
  checks,
  copiedCheck,
  onCopyCheck,
  onDelete,
  onMoved,
  selectMode = false,
  selected = false,
  onSelect,
  canUp = false,
  canDown = false,
  onMoveUp,
  onMoveDown,
  onHide,
  color,
}: {
  item: Technique;
  why: string;
  override: CardOverride | undefined;
  custom?: boolean;
  open: boolean;
  checked: boolean;
  unsure: boolean;
  copied: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onUnsure: () => void;
  onCopy: () => void;
  links: DeskLink[];
  onJump: (link: DeskLink) => void;
  checks: InCardCheck[];
  copiedCheck: string | null;
  onCopyCheck: (id: string, text: string) => void;
  onDelete?: () => void;
  onMoved?: (section: string) => void;
  selectMode?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  canUp?: boolean;
  canDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onHide?: () => void;
  color?: string;
}) {
  const factory = useMemo(() => techniqueFields(item, why), [item, why]);
  const editor = useCardEditor(
    factory,
    override,
    (draft: CardText) => {
      if (custom) {
        saveCustomCard(item.id, { ...draft, section: item.section });
        return;
      }
      saveCard(cardKey("method", item.id), factory, draft);
    },
    () => {
      if (!custom) resetCard(cardKey("method", item.id));
    },
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [customError, setCustomError] = useState("");
  const [colorOpen, setColorOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <article
      id={`card-${item.id}`}
      ref={ref}
      className={"min-w-0 scroll-mt-4 overflow-hidden rounded-lg border bg-surface " + (unsure ? "border-[#8a5a20]" : "border-border")}
      style={cardPaintStyle(color, unsure)}
    >
      <div className="flex items-stretch" style={cardHeaderStyle(color)}>
        {selectMode && onSelect ? <CardSelectBox title={editor.view.title} checked={selected} onChange={onSelect} /> : null}
        <button
          type="button"
          onClick={() => {
            if (open) editor.setEditing(false);
            onOpen();
          }}
          aria-expanded={open}
          className="flex min-h-14 min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left"
        >
          <ChevronDown className={"mt-1 size-4 shrink-0 text-muted " + (open ? "rotate-180" : "")} aria-hidden="true" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-mono text-xs text-primary">
              <CardColorDot color={color} />
              {item.section}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-lg font-semibold text-fg">
              <span>{editor.view.title}</span>
              {custom ? <CustomPill /> : null}
              {editor.edited ? <EditedPill /> : null}
            </span>
            {open ? null : <span className="mt-1 line-clamp-2 block text-sm text-muted">{editor.view.look}</span>}
          </span>
        </button>
        <div className="flex shrink-0 flex-col items-end justify-center gap-2 py-2 pr-3">
          {links.map((link) => (
            <button
              key={link.anchor + link.label}
              type="button"
              onClick={() => onJump(link)}
              className="inline-flex min-h-8 items-center font-mono text-xs text-primary underline decoration-primary/40 underline-offset-2"
            >
              {link.label}
            </button>
          ))}
          <div className="flex items-center gap-1">
            {editor.editing ? null : (
              <EditCardButton
                onClick={() => {
                  editor.begin();
                  setConfirmDelete(false);
                  setCustomError("");
                  if (!open) onOpen();
                }}
              />
            )}
            {custom && onDelete && !editor.editing ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDelete) {
                      setConfirmDelete(true);
                      return;
                    }
                    onDelete();
                    setConfirmDelete(false);
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
                >
                  {confirmDelete ? "Confirm delete" : "Delete card"}
                </button>
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
                  >
                    Cancel
                  </button>
                ) : null}
              </>
            ) : null}
            <button
              type="button"
              onClick={onToggle}
              aria-pressed={checked}
              className={
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm " +
                (checked
                  ? "border-alive bg-alive-bg text-alive"
                  : "border-border bg-bg text-muted")
              }
            >
              <Check className="size-4" aria-hidden="true" />
              {checked ? "Done" : "Mark"}
            </button>
            <button
              type="button"
              onClick={onUnsure}
              aria-pressed={unsure}
              className={
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm " +
                (unsure
                  ? "border-[#8a5a20] bg-[#3a2a14] text-[#e0a15a]"
                  : "border-border bg-bg text-muted")
              }
            >
              <CircleHelp className="size-4" aria-hidden="true" />
              {unsure ? "Check later" : "Unsure"}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {onMoveUp && onMoveDown ? (
              <CardMoveButtons
                title={editor.view.title}
                canUp={canUp}
                canDown={canDown}
                onUp={onMoveUp}
                onDown={onMoveDown}
              />
            ) : null}
            {!custom && onHide && !editor.editing ? <HideCardButton title={editor.view.title} onHide={onHide} /> : null}
            {editor.editing ? null : (
              <ColorCardButton
                title={editor.view.title}
                color={color}
                open={colorOpen}
                onClick={() => setColorOpen((value) => !value)}
              />
            )}
          </div>
        </div>
      </div>
      {colorOpen ? (
        <div className="border-t border-border px-4 py-2">
          <CardColorBar key={color ?? "none"} cardId={item.id} color={color} />
        </div>
      ) : null}

      {open ? (
      <div className="flex flex-col gap-4 border-t border-border px-4 py-4">
        {editor.editing ? (
          custom ? (
            <>
              <CustomCardForm
                initial={customCardToInput({
                  id: item.id,
                  section: isCustomCardSection(item.section) ? item.section : "Exam",
                  title: editor.draft.title,
                  look: editor.draft.look,
                  cmd: editor.draft.cmd,
                  why: editor.draft.why,
                  alive: editor.draft.alive,
                  dead: editor.draft.dead,
                  next: editor.draft.next,
                  color,
                })}
                showSection
                saveLabel="Save"
                onCancel={editor.cancel}
                onSave={(input) => {
                  const error = saveCustomCard(item.id, input);
                  if (error) {
                    setCustomError(error);
                    return error;
                  }
                  applyDeskCardColor(item.id, input.color?.trim() ? input.color : null);
                  editor.cancel();
                  setCustomError("");
                  if (input.section !== item.section) onMoved?.(input.section);
                  return null;
                }}
              />
              {customError ? <p className="text-sm text-dead">{customError}</p> : null}
            </>
          ) : (
            <CardEditForm
              draft={editor.draft}
              onChange={editor.setField}
              onSave={editor.save}
              onCancel={editor.cancel}
              onReset={editor.reset}
            />
          )
        ) : (
        <>
        <Block label="What this check is" body={editor.view.look} />
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="font-mono text-xs tracking-wide text-muted">COMMAND</p>
            <button
              type="button"
              onClick={onCopy}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
            {editor.view.cmd}
          </pre>
          <WhyBlock text={editor.view.why} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-lg bg-alive-bg p-3">
            <p className="font-mono text-xs text-alive">PURSUE</p>
            <p className="mt-1 text-sm text-muted">You saw something like this. Stay on it.</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg">
              {editor.view.alive}
            </pre>
          </div>
          <div className="min-w-0 rounded-lg bg-dead-bg p-3">
            <p className="font-mono text-xs text-dead">STOP</p>
            <p className="mt-1 text-sm text-muted">You saw something like this. Tick it and move on.</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg">
              {editor.view.dead}
            </pre>
          </div>
        </div>
        <Block label="Next" body={editor.view.next} />
        <InCardChecks parentId={item.id} checks={checks} copied={copiedCheck} onCopy={onCopyCheck} />
        </>
        )}
      </div>
      ) : null}
    </article>
  );
}

function WhyBlock({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="mt-3 rounded-lg bg-raised px-3 py-3">
      <p className="font-mono text-xs tracking-wide text-primary">WHAT IT DOES</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-fg">{text}</p>
    </div>
  );
}

function Block({ label, body }: { label: string; body: string }) {
  return (
    <div>
      <p className="font-mono text-xs tracking-wide text-muted">{label.toUpperCase()}</p>
      <p className="mt-1 text-sm break-words text-fg">{body}</p>
    </div>
  );
}
