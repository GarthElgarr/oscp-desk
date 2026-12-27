import { createFileRoute } from "@tanstack/react-router";
import { readJsonBody } from "@/lib/read-json";

function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/packet-watch")({
  server: {
    handlers: {
      GET: async () => {
        const { readPacketWatch } = await import("@/lib/packet-watch.server");
        return Response.json(readPacketWatch(), { headers: { "cache-control": "no-store" } });
      },
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        if (!body || typeof body !== "object" || Array.isArray(body) || !("action" in body)) {
          return jsonError("That action is not supported.");
        }
        const action = (body as { action: unknown }).action;
        const { clearPacketWatch, startPacketWatch, stopPacketWatch } = await import("@/lib/packet-watch.server");
        if (action === "start") {
          const iface = "iface" in body ? (body as { iface: unknown }).iface : undefined;
          const filter = "filter" in body ? (body as { filter: unknown }).filter : undefined;
          const started = startPacketWatch(iface, filter);
          if (!started.ok) return jsonError(started.error, started.status);
          return Response.json(started.snapshot, { headers: { "cache-control": "no-store" } });
        }
        if (action === "stop") {
          return Response.json(stopPacketWatch(), { headers: { "cache-control": "no-store" } });
        }
        if (action === "clear") {
          return Response.json(clearPacketWatch(), { headers: { "cache-control": "no-store" } });
        }
        return jsonError("That action is not supported.");
      },
    },
  },
});
