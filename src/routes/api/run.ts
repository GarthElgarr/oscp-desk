import { createFileRoute } from "@tanstack/react-router";
import { runHttp } from "@/lib/run-tool.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        return runHttp(body);
      },
    },
  },
});