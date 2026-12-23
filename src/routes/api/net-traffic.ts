import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/net-traffic")({
  server: {
    handlers: {
      GET: async () => {
        const { readNetTraffic } = await import("@/lib/net-traffic.server");
        return Response.json(readNetTraffic(), { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
