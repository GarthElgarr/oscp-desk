import { createFileRoute } from "@tanstack/react-router";
import { impacketHttp } from "@/lib/impacket.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/impacket")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        return impacketHttp(body);
      },
    },
  },
});
