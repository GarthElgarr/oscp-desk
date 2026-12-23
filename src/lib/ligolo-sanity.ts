export type LigoloSanityOs = "linux" | "windows";

export type LigoloSanityInput = {
  kali: string;
  subnet: string;
  proxyPort: string;
  callbackPort: string;
  penelopePort: string;
  os: LigoloSanityOs;
};

export type LigoloSanityStep = {
  id: string;
  title: string;
  where: string;
  why: string;
  cmd: string;
};

export type LigoloSanityPlan = {
  steps: LigoloSanityStep[];
  notes: string[];
};

export const LIGOLO_SANITY_KEY = "oscp-ligolo-sanity-v1";

export const LIGOLO_SANITY_IDS = ["tun", "session", "start", "route", "listener"] as const;

export type LigoloSanityId = (typeof LIGOLO_SANITY_IDS)[number];

export type LigoloSanityChecks = Record<LigoloSanityId, boolean>;

function ipv4(value: string): string {
  const target = value.trim();
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(target)) return "";
  const parts = target.split(".").map((part) => Number(part));
  if (parts.some((part) => part > 255)) return "";
  if (target === "0.0.0.0" || target === "255.255.255.255" || target === "169.254.169.254") return "";
  return target;
}

function routable(value: string): string {
  const ip = ipv4(value);
  if (!ip) return "";
  const [a, b] = ip.split(".").map(Number);
  if (a === 127 || a >= 224) return "";
  if (a === 169 && b === 254) return "";
  return ip;
}

function port(value: string, fallback: string): string {
  if (!/^\d+$/.test(value.trim())) return fallback;
  const n = Number(value);
  return n >= 1 && n <= 65535 ? String(n) : fallback;
}

function cidr(value: string): string {
  const raw = value.trim();
  const match = raw.match(/^((?:\d{1,3}\.){3}\d{1,3})\/(\d{1,2})$/);
  if (!match) return "";
  const ip = ipv4(match[1]);
  if (!ip) return "";
  const [a, b] = ip.split(".").map(Number);
  if (a === 127 || a >= 224 || (a === 169 && b === 254)) return "";
  const bits = Number(match[2]);
  if (bits < 8 || bits > 30) return "";
  return `${ip}/${bits}`;
}

export function emptyLigoloChecks(): LigoloSanityChecks {
  return { tun: false, session: false, start: false, route: false, listener: false };
}

export function parseLigoloChecks(raw: string | null): LigoloSanityChecks {
  const empty = emptyLigoloChecks();
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    const row = parsed as Record<string, unknown>;
    for (const id of LIGOLO_SANITY_IDS) empty[id] = row[id] === true;
    return empty;
  } catch {
    return emptyLigoloChecks();
  }
}

export function toggleLigoloCheck(state: LigoloSanityChecks, id: LigoloSanityId): LigoloSanityChecks {
  return { ...state, [id]: !state[id] };
}

export function resetLigoloChecks(): LigoloSanityChecks {
  return emptyLigoloChecks();
}

export function ligoloCheckedCount(state: LigoloSanityChecks): number {
  return LIGOLO_SANITY_IDS.filter((id) => state[id]).length;
}

export function ligoloAgentName(os: LigoloSanityOs): string {
  return os === "windows" ? "ligolo_agent.exe" : "ligolo_agent";
}

export function ligoloSanityPlan(input: LigoloSanityInput): LigoloSanityPlan {
  const kali = routable(input.kali) || "<KALI>";
  const subnet = cidr(input.subnet) || "<SUBNET>";
  const proxyPort = port(input.proxyPort, "11601");
  const callbackPort = port(input.callbackPort, "443");
  const penelopePort = port(input.penelopePort, "443");
  const agent = ligoloAgentName(input.os);
  const notes: string[] = [];

  if (input.kali.trim() && !routable(input.kali)) {
    notes.push("The Kali address is not a single IPv4 address yet. The agent line uses <KALI> until it is.");
  }
  if (input.subnet.trim() && !cidr(input.subnet)) {
    notes.push("The subnet should look like 172.16.0.0/24. The route line uses <SUBNET> until it does.");
  }
  if (input.proxyPort.trim() && port(input.proxyPort, "") === "") {
    notes.push("The proxy port is not from 1 to 65535. The listen check uses 11601 until it is.");
  }
  if (input.callbackPort.trim() && port(input.callbackPort, "") === "") {
    notes.push("The callback port is not from 1 to 65535. listener_add uses 443 until it is.");
  }
  if (input.penelopePort.trim() && port(input.penelopePort, "") === "") {
    notes.push("The Penelope port is not from 1 to 65535. listener_add uses 443 until it is.");
  }

  const steps: LigoloSanityStep[] = [
    {
      id: "tun",
      title: "Confirm the ligolo TUN interface exists and is UP",
      where: "Kali shell",
      why: "ip link show ligolo must print the interface named ligolo with state UP. If it is missing, create it and bring it up. If the add says file exists, an earlier attempt already created it. Leave it. Do not add a second interface.",
      cmd: `ip link show ligolo\n# if missing or DOWN:\nsudo ip tuntap add user $USER mode tun ligolo\nsudo ip link set ligolo up`,
    },
    {
      id: "session",
      title: "Confirm the proxy is listening and a session is selected",
      where: "Kali shell, then the proxy console",
      why: `ss must show the proxy listening on port ${proxyPort}. In that same proxy window, session lists joined agents and selects one. The pivot runs ${agent} and dials ${kali}:${proxyPort}. Connection refused means the proxy is down. session is typed in the proxy console, not in bash.`,
      cmd: `ss -tlnp | grep ':${proxyPort}'\n# proxy console\nsession`,
    },
    {
      id: "start",
      title: "Confirm the tunnel is started inside the selected session",
      where: "Proxy console",
      why: "start attaches the selected session to the ligolo interface and begins carrying packets. You should see it bind the tunnel. If it says the interface is already in use, a tunnel is already on it. A route added before start points at an interface with no packets.",
      cmd: "start",
    },
    {
      id: "route",
      title: "Confirm the target subnet route points to dev ligolo",
      where: "Kali shell",
      why: `ip route show dev ligolo must list ${subnet} on ligolo. If this proxy build has autoroute, that command adds the same route after start. If autoroute is missing or the route is absent, add it yourself. Do not route 127.0.0.0/8.`,
      cmd: `ip route show dev ligolo\n# if ${subnet} is missing and autoroute did not add it:\nsudo ip route add ${subnet} dev ligolo`,
    },
    {
      id: "listener",
      title: "Confirm return-port forwarding listeners if needed",
      where: "Proxy console",
      why: `Skip this when nothing on the far side must call back. listener_add opens port ${callbackPort} on the pivot and forwards it to 127.0.0.1:${penelopePort} on Kali. listener_list should show that listener. ifconfig in the proxy console lists the agent's interfaces, which is how you confirm the pivot still has the internal address.`,
      cmd: `listener_add --addr 0.0.0.0:${callbackPort} --to 127.0.0.1:${penelopePort} --tcp\nlistener_list\nifconfig`,
    },
  ];

  return { steps, notes };
}
