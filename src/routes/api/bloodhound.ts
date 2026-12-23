import { createFileRoute } from "@tanstack/react-router";
import { bloodhoundHttp, bloodhoundStatus } from "@/lib/bloodhound.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/bloodhound")({
  server: {
    handlers: {
      GET: async () => Response.json(await bloodhoundStatus(), { headers: { "cache-control": "no-store" } }),
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        return bloodhoundHttp(parsed.value);
      },
    },
  },
});
