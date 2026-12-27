import { useEffect, useMemo, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { deskFetch } from "@/lib/desk-fetch";
import {
  PACKET_WATCH_ANY,
  PACKET_WATCH_FILTER_DEFAULT,
  PACKET_WATCH_FILTER_LABEL,
  PACKET_WATCH_FILTERS,
  defaultPacketWatchIface,
  formatPacketWatchCli,
  isPacketWatchFilter,
  parsePacketWatchFilter,
  type PacketWatchFilter,
  type PacketWatchPacket,
  type PacketWatchSnapshot,
  type PacketWatchSource,
} from "@/lib/packet-watch";

function parsePacket(row: unknown): PacketWatchPacket | null {
  if (!row || typeof row !== "object") return null;
  const id = "id" in row && typeof row.id === "string" ? row.id : "";
  const time = "time" in row && typeof row.time === "string" ? row.time : "";
  const srcIp = "srcIp" in row && typeof row.srcIp === "string" ? row.srcIp : "";
  const dstIp = "dstIp" in row && typeof row.dstIp === "string" ? row.dstIp : "";
  const proto = "proto" in row && typeof row.proto === "string" ? row.proto : "";
  const summary = "summary" in row && typeof row.summary === "string" ? row.summary : "";
  const raw = "raw" in row && typeof row.raw === "string" ? row.raw : "";
  if (!id && !raw && !summary) return null;
  return { id, time, srcIp, dstIp, proto, summary, raw };
}

function parseSource(row: unknown): PacketWatchSource | null {
  if (!row || typeof row !== "object") return null;
  const srcIp = "srcIp" in row && typeof row.srcIp === "string" ? row.srcIp : "";
  const hits = "hits" in row && typeof row.hits === "number" ? row.hits : NaN;
  const lastSeen = "lastSeen" in row && typeof row.lastSeen === "string" ? row.lastSeen : "";
  if (!srcIp || !Number.isFinite(hits) || hits < 0) return null;
  return { srcIp, hits, lastSeen };
}

function parseSnapshot(body: unknown): PacketWatchSnapshot | null {
  if (!body || typeof body !== "object") return null;
  const running = "running" in body && body.running === true;
  const iface = "iface" in body && typeof body.iface === "string" ? body.iface : PACKET_WATCH_ANY;
  const filter = parsePacketWatchFilter("filter" in body ? body.filter : PACKET_WATCH_FILTER_DEFAULT) ?? PACKET_WATCH_FILTER_DEFAULT;
  const interfaces = "interfaces" in body && Array.isArray(body.interfaces) ? body.interfaces.filter((name): name is string => typeof name === "string") : [];
  const packets: PacketWatchPacket[] = [];
  if ("packets" in body && Array.isArray(body.packets)) {
    for (const row of body.packets) {
      const packet = parsePacket(row);
      if (packet) packets.push(packet);
    }
  }
  const sources: PacketWatchSource[] = [];
  if ("sources" in body && Array.isArray(body.sources)) {
    for (const row of body.sources) {
      const source = parseSource(row);
      if (source) sources.push(source);
    }
  }
  const error = "error" in body && typeof body.error === "string" ? body.error : "";
  return { running, iface, filter, interfaces, packets, sources, error };
}

function CopyCliButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        } catch {
          setCopied(false);
        }
      }}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border px-1.5 font-mono text-[10px] text-muted"
      aria-label="Copy tcpdump command"
    >
      <Copy className="size-3" aria-hidden="true" />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function PacketWatchMonitor() {
  const [hidden, setHidden] = useState(false);
  const [running, setRunning] = useState(false);
  const [iface, setIface] = useState(PACKET_WATCH_ANY);
  const [filter, setFilter] = useState<PacketWatchFilter>(PACKET_WATCH_FILTER_DEFAULT);
  const [interfaces, setInterfaces] = useState<string[]>([PACKET_WATCH_ANY]);
  const [packets, setPackets] = useState<PacketWatchPacket[]>([]);
  const [sources, setSources] = useState<PacketWatchSource[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picked = useRef(false);
  const runningRef = useRef(false);
  runningRef.current = running;

  const cli = useMemo(() => formatPacketWatchCli(iface, filter), [iface, filter]);
  const live = running && !hidden;
  const status = running ? "live" : "idle";

  function applySnapshot(snapshot: PacketWatchSnapshot, syncPick: boolean) {
    setRunning(snapshot.running);
    setInterfaces(snapshot.interfaces.length ? snapshot.interfaces : [PACKET_WATCH_ANY]);
    setPackets(snapshot.packets);
    setSources(snapshot.sources);
    setError(snapshot.error);
    if (snapshot.running) {
      setIface(snapshot.iface);
      setFilter(snapshot.filter);
    } else if (syncPick && !picked.current) {
      setIface(defaultPacketWatchIface(snapshot.interfaces));
      setFilter(snapshot.filter);
    }
  }

  async function post(body: { action: "start"; iface: string; filter: PacketWatchFilter } | { action: "stop" } | { action: "clear" }) {
    setBusy(true);
    try {
      const response = await deskFetch("/api/packet-watch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "Packet Watch could not update.";
        setError(message);
        return;
      }
      const snapshot = parseSnapshot(payload);
      if (snapshot) applySnapshot(snapshot, false);
    } catch {
      setError("Packet Watch could not update.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const syncHidden = () => setHidden(document.hidden);
    syncHidden();
    document.addEventListener("visibilitychange", syncHidden);
    return () => document.removeEventListener("visibilitychange", syncHidden);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await deskFetch("/api/packet-watch", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const snapshot = parseSnapshot(await response.json());
        if (!snapshot || cancelled) return;
        applySnapshot(snapshot, true);
      } catch {
        return;
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    async function tick() {
      try {
        const response = await deskFetch("/api/packet-watch", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const snapshot = parseSnapshot(await response.json());
        if (!snapshot || cancelled) return;
        applySnapshot(snapshot, false);
      } catch {
        return;
      }
    }
    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [live]);

  const ifaceValue = interfaces.includes(iface) ? iface : defaultPacketWatchIface(interfaces);
  const recent = packets.length > 0 ? [...packets].reverse() : [];

  return (
    <aside
      className="w-full rounded-lg border border-border bg-surface px-3 py-2"
      aria-label="Packet Watch"
      data-packet-watch={status}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] tracking-widest text-primary">PACKET WATCH · {status}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="packet-watch-iface">
            Interface
          </label>
          <select
            id="packet-watch-iface"
            value={ifaceValue}
            onChange={(event) => {
              picked.current = true;
              setIface(event.target.value);
            }}
            className="h-8 max-w-[6.5rem] rounded-md border border-border bg-raised px-1.5 font-mono text-[11px] text-fg"
          >
            {interfaces.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="packet-watch-filter">
            Filter
          </label>
          <select
            id="packet-watch-filter"
            value={filter}
            onChange={(event) => {
              const next = event.target.value;
              if (isPacketWatchFilter(next)) setFilter(next);
            }}
            className="h-8 max-w-[6.25rem] rounded-md border border-border bg-raised px-1.5 font-mono text-[11px] text-fg"
          >
            {PACKET_WATCH_FILTERS.map((name) => (
              <option key={name} value={name}>
                {PACKET_WATCH_FILTER_LABEL[name]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (runningRef.current) void post({ action: "stop" });
              else void post({ action: "start", iface: ifaceValue, filter });
            }}
            className="inline-flex h-8 items-center rounded-md border border-border px-2 font-mono text-[11px] text-muted disabled:opacity-40"
          >
            {running ? "Stop" : "Start"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void post({ action: "clear" })}
            className="inline-flex h-8 items-center rounded-md border border-border px-2 font-mono text-[11px] text-muted disabled:opacity-40"
          >
            Clear
          </button>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[10px] leading-4 text-alive" title={cli}>
          {cli}
        </code>
        <CopyCliButton text={cli} />
      </div>
      {error ? <p className="mt-1 font-mono text-[10px] leading-4 text-primary">{error}</p> : null}
      {sources.length ? (
        <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Seen source IPs">
          {sources.map((row) => (
            <span
              key={row.srcIp}
              className="inline-flex items-center rounded-full border border-border bg-raised px-1.5 py-0.5 font-mono text-[10px] text-fg"
            >
              {row.srcIp} ({row.hits})
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-1.5 max-h-[110px] overflow-y-auto font-mono text-[10px] leading-4 text-muted">
        {recent.length === 0 ? (
          <p>No packets yet.</p>
        ) : (
          recent.map((packet) => (
            <p key={packet.id || packet.raw} className="truncate" title={packet.raw}>
              <span className="text-muted">{packet.time || "--:--:--"}</span>{" "}
              <span className="text-alive">
                {packet.srcIp || "?"} -&gt; {packet.dstIp || "?"}
              </span>{" "}
              <span className="text-fg">{packet.summary || packet.raw}</span>
            </p>
          ))
        )}
      </div>
    </aside>
  );
}
