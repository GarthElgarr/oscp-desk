import { useEffect } from "react";
import { deskFetch } from "./desk-fetch.ts";
import { getGlobals, setGlobals } from "./desk-globals.ts";

export type TunnelSighting = { ip: string; iface: string };

export type TunnelSession = {
  /** Last address auto-detect wrote or saw this page load. Null until the first sighting. */
  lastAutoIp: string | null;
  lastAutoIface: string | null;
  /** The LOCAL IP box was typed in this page load. A stale value from localStorage is not manual. */
  manualIp: boolean;
};

export function freshTunnelSession(): TunnelSession {
  return { lastAutoIp: null, lastAutoIface: null, manualIp: false };
}

let session: TunnelSession = freshTunnelSession();

export function resetTunnelSession(): void {
  session = freshTunnelSession();
}

export function noteManualLocalIp(): void {
  session.manualIp = true;
}

function followIface(current: string, state: TunnelSession): boolean {
  if (!current || current.startsWith("tun")) return true;
  if (state.lastAutoIface !== null && current === state.lastAutoIface) return true;
  return state.lastAutoIface === null && current.startsWith("tap");
}

/**
 * Apply one live sighting.
 * The first sighting of a page load replaces a stored address.
 * A value typed this session stays until the tunnel address itself changes.
 */
export function reduceTunnel(
  state: TunnelSession,
  current: { localIp: string; iface: string },
  detected: TunnelSighting,
): { session: TunnelSession; localIp: string; iface: string } {
  if (!detected.ip) return { session: state, localIp: current.localIp, iface: current.iface };
  const changed = state.lastAutoIp !== null && detected.ip !== state.lastAutoIp;
  const takeIp = !state.manualIp || changed || current.localIp === "";
  const localIp = takeIp ? detected.ip : current.localIp;
  const iface = detected.iface && followIface(current.iface, state) ? detected.iface : current.iface;
  return {
    localIp,
    iface,
    session: {
      lastAutoIp: detected.ip,
      lastAutoIface: detected.iface || state.lastAutoIface,
      manualIp: takeIp ? false : state.manualIp,
    },
  };
}

export function applyTunnelSighting(detected: TunnelSighting): void {
  const current = getGlobals();
  const next = reduceTunnel(session, current, detected);
  session = next.session;
  if (next.localIp === current.localIp && next.iface === current.iface) return;
  setGlobals({ localIp: next.localIp, iface: next.iface });
}

function parseSighting(body: unknown): TunnelSighting | null {
  if (!body || typeof body !== "object") return null;
  const ip = "ip" in body && typeof body.ip === "string" ? body.ip : "";
  const iface = "iface" in body && typeof body.iface === "string" ? body.iface : "";
  if (!ip) return null;
  return { ip, iface };
}

let flight: Promise<void> | null = null;

/** Read `/api/tun0` and store the address. `force` drops a manual override for this read. */
export function refreshTunnelAddress(options?: { force?: boolean }): Promise<void> {
  if (options?.force) session.manualIp = false;
  if (flight) return flight;
  flight = (async () => {
    try {
      const response = await deskFetch("/api/tun0", { cache: "no-store" });
      if (!response.ok) return;
      const sighting = parseSighting(await response.json());
      if (!sighting) return;
      applyTunnelSighting(sighting);
    } catch {
      return;
    }
  })().finally(() => {
    flight = null;
  });
  return flight;
}

/** Fetch on mount and when the window regains focus. Shared by every builder that reads `globals.localIp`. */
export function useTunnelWatch(): void {
  useEffect(() => {
    void refreshTunnelAddress();
    const onFocus = () => {
      void refreshTunnelAddress();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
}
