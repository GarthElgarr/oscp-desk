import { createFileRoute } from "@tanstack/react-router";
import { wfuzzHttp } from "@/lib/wfuzz.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/wfuzz")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        return wfuzzHttp(body);
      },
    },
  },
});