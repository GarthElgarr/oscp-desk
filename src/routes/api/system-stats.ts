import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/system-stats")({
  server: {
    handlers: {
      GET: async () => {
        const { readSystemStats } = await import("@/lib/system-stats.server");
        return Response.json(readSystemStats(), { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
