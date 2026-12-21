/** Files the desk keeps in the uploads folder. They are not committed. Pivot asset patterns here are the amd64 default. The uploads panel selects another published architecture without renaming the file. */
export const STANDARD_UPLOADS = [
  {
    name: "linpeas.sh",
    pack: "raw",
    url: "https://github.com/peass-ng/PEASS-ng/releases/latest/download/linpeas.sh",
  },
  {
    name: "winPEASx64.exe",
    pack: "raw",
    url: "https://github.com/peass-ng/PEASS-ng/releases/latest/download/winPEASx64.exe",
  },
  {
    name: "accesschk.exe",
    pack: "raw",
    url: "https://live.sysinternals.com/accesschk.exe",
  },
  {
    name: "chisel_agent",
    pack: "gzip",
    repo: "jpillora/chisel",
    asset: "^chisel_[0-9][0-9.]*_linux_amd64\\.gz$",
  },
  {
    name: "chisel_agent.exe",
    pack: "zip",
    repo: "jpillora/chisel",
    asset: "^chisel_[0-9][0-9.]*_windows_amd64\\.zip$",
  },
  {
    name: "pspy64",
    pack: "raw",
    url: "https://github.com/DominicBreuker/pspy/releases/latest/download/pspy64",
  },
  {
    name: "GodPotato-NET4.exe",
    pack: "raw",
    url: "https://github.com/BeichenDream/GodPotato/releases/latest/download/GodPotato-NET4.exe",
  },
  {
    name: "SharpHound.exe",
    pack: "zip",
    repo: "SpecterOps/SharpHound",
    asset: "^SharpHound_v[0-9][0-9.]*_windows_x86\\.zip$",
  },
  {
    name: "ligolo_agent",
    pack: "tar",
    repo: "nicocha30/ligolo-ng",
    asset: "^ligolo-ng_agent_[0-9][0-9.]*_linux_amd64\\.tar\\.gz$",
  },
  {
    name: "ligolo_agent.exe",
    pack: "zip",
    repo: "nicocha30/ligolo-ng",
    asset: "^ligolo-ng_agent_[0-9][0-9.]*_windows_amd64\\.zip$",
  },
] as const;

export type StandardUpload = (typeof STANDARD_UPLOADS)[number];

const PEAS_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "api.github.com",
  "live.sysinternals.com",
  "download.sysinternals.com",
]);

/** GitHub release hosts, plus the two Microsoft Sysinternals hosts. https only. */
export function peasHostOk(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return PEAS_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/** One asset, or nothing. Two matches is a different file, so it is not a guess. */
export function pickAsset(names: string[], pattern: string): string | null {
  let re: RegExp;
  try {
    re = new RegExp(pattern);
  } catch {
    return null;
  }
  const hits = names.filter((name) => re.test(name));
  return hits.length === 1 ? hits[0] : null;
}

/** Reject an HTML error page. A script starts with #, a Windows file with MZ, a Linux file with ELF. */
export function peasBytesOk(name: string, size: number, head: Uint8Array): boolean {
  if (size < 4096 || size > 80 * 1024 * 1024) return false;
  const text = new TextDecoder("latin1").decode(head.subarray(0, 80)).toLowerCase();
  if (text.startsWith("<!") || text.includes("<html")) return false;
  if (name.endsWith(".sh")) return head[0] === 0x23;
  if (name.endsWith(".exe")) return head[0] === 0x4d && head[1] === 0x5a;
  return head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46;
}
