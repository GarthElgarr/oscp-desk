/** Packages the desk's Run buttons and service cards expect on Kali. */
export const INSTALL_PACKAGES = [
  "hydra",
  "hashcat",
  "john",
  "metasploit-framework",
  "netexec",
  "nmap",
  "smbclient",
  "python3-impacket",
  "bloodhound.py",
  "certipy-ad",
  "socat",
  "proxychains4",
  "ligolo-ng",
  "chisel",
  "exploitdb",
  "linux-exploit-suggester",
  "wordlists",
  "wfuzz",
  "seclists",
  "penelope",
  "snmp",
  "onesixtyone",
] as const;

/** Names the desk actually calls, including binaries that live inside a package. */
export const INSTALL_TOOL_LABELS = [
  "hydra",
  "msfvenom (metasploit-framework)",
  "hashcat",
  "john",
  "nxc (netexec)",
  "nmap",
  "smbclient",
  "impacket",
  "bloodhound-python",
  "certipy",
  "kerbrute",
  "socat",
  "proxychains4",
  "ligolo-ng",
  "chisel",
  "searchsploit (exploitdb)",
  "linux-exploit-suggester",
  "rockyou (wordlists)",
  "wfuzz",
  "seclists",
  "penelope",
  "snmpwalk (snmp)",
  "onesixtyone",
] as const;

/**
 * kerbrute is not a Kali apt package, so it is not in INSTALL_PACKAGES. It comes from the official
 * ropnop GitHub release instead. v1.0.3 ships linux amd64 and 386 binaries and no arm64 build.
 */
export const KERBRUTE_VERSION = "v1.0.3";
export const KERBRUTE_PATH = "/usr/local/bin/kerbrute";
const KERBRUTE_RELEASE = `https://github.com/ropnop/kerbrute/releases/download/${KERBRUTE_VERSION}`;

/** Release asset for a `uname -m` value, or null when v1.0.3 has no build for that CPU. */
export function kerbruteAsset(machine: string): string | null {
  switch (machine.trim()) {
    case "x86_64":
    case "amd64":
      return "kerbrute_linux_amd64";
    case "i386":
    case "i686":
      return "kerbrute_linux_386";
    default:
      return null;
  }
}

export function kerbruteUrl(asset: string): string {
  return `${KERBRUTE_RELEASE}/${asset}`;
}

/**
 * POSIX sh that picks the asset from uname -m, downloads it and installs it to KERBRUTE_PATH.
 * It must run as root. A CPU with no build prints a skip line and exits 0. A failed download exits non-zero.
 * It has no single quotes, so manualInstallCommand can wrap it in sh -c '...'.
 * Keep the case arms in step with kerbruteAsset.
 */
export function kerbruteInstallScript(): string {
  return [
    `case "$(uname -m)" in x86_64|amd64) a=${kerbruteAsset("x86_64")};; i386|i686) a=${kerbruteAsset("i686")};; *) echo "kerbrute: no ${KERBRUTE_VERSION} release binary for $(uname -m), skipping";; esac`,
    `if [ -n "$a" ]; then t=$(mktemp) && curl -fsSL --retry 2 -o "$t" "${KERBRUTE_RELEASE}/$a" && chmod 0755 "$t" && mv "$t" ${KERBRUTE_PATH}; rc=$?; rm -f "$t"; if [ $rc -ne 0 ]; then echo "kerbrute: download or install failed"; fi; exit $rc; fi`,
  ].join("; ");
}

export function manualInstallCommand(): string {
  return [
    "sudo apt-get update",
    `sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ${INSTALL_PACKAGES.join(" ")}`,
    "sudo gzip -dkf /usr/share/wordlists/rockyou.txt.gz",
    `sudo sh -c '${kerbruteInstallScript()}'`,
  ].join(" && ");
}

/** What the install checks after apt. A file check is for things that are not a command. */
export const TOOL_CHECKS = [
  { label: "hydra", bin: "hydra" },
  { label: "msfvenom", bin: "msfvenom" },
  { label: "hashcat", bin: "hashcat" },
  { label: "john", bin: "john" },
  { label: "nxc", bin: "nxc" },
  { label: "nmap", bin: "nmap" },
  { label: "smbclient", bin: "smbclient" },
  { label: "impacket", bin: "impacket-secretsdump" },
  { label: "bloodhound-python", bin: "bloodhound-python" },
  { label: "certipy", bin: "certipy-ad" },
  { label: "kerbrute", bin: "kerbrute" },
  { label: "socat", bin: "socat" },
  { label: "proxychains4", bin: "proxychains4" },
  { label: "ligolo-ng", bin: "ligolo-proxy" },
  { label: "chisel", bin: "chisel" },
  { label: "searchsploit", bin: "searchsploit" },
  { label: "linux-exploit-suggester", bin: "linux-exploit-suggester" },
  { label: "rockyou", file: "/usr/share/wordlists/rockyou.txt" },
  { label: "wfuzz", bin: "wfuzz" },
  { label: "seclists", file: "/usr/share/seclists" },
  { label: "penelope", bin: "penelope" },
  { label: "snmpwalk", bin: "snmpwalk" },
  { label: "onesixtyone", bin: "onesixtyone" },
] as const;

export type InstallSummary = {
  verdict: "pass" | "partial" | "fail";
  title: string;
  outstanding: string[];
};

export function takeInstallStatus(text: string): { output: string; summary: InstallSummary | null } {
  const at = text.lastIndexOf("@@STATUS ");
  if (at === -1) return { output: text, summary: null };
  const end = text.indexOf("@@", at + "@@STATUS ".length);
  if (end === -1) return { output: text.slice(0, at), summary: null };
  let summary: InstallSummary | null = null;
  try {
    const parsed = JSON.parse(text.slice(at + "@@STATUS ".length, end)) as Partial<InstallSummary>;
    const verdict = parsed.verdict;
    if (verdict === "pass" || verdict === "partial" || verdict === "fail") {
      const outstanding = Array.isArray(parsed.outstanding)
        ? parsed.outstanding.filter((item): item is string => typeof item === "string").slice(0, 40)
        : [];
      summary = {
        verdict,
        title: typeof parsed.title === "string" ? parsed.title.slice(0, 200) : "",
        outstanding,
      };
    }
  } catch {
    summary = null;
  }
  return { output: text.slice(0, at) + text.slice(end + 2), summary };
}

