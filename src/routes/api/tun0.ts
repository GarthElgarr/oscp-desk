import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/tun0")({
  server: {
    handlers: {
      GET: async () => {
        const { findTunnelAddress } = await import("@/lib/net.server");
        const found = findTunnelAddress();
        return Response.json({ ip: found.ip, iface: found.iface }, { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
