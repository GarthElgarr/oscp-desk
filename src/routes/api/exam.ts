import { createFileRoute } from "@tanstack/react-router";
import { examApiBody } from "@/lib/exam-ledger";
import { readLedger, updateLedger } from "@/lib/exam-ledger.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/exam")({
  server: {
    handlers: {
      GET: async () => {
        const found = readLedger();
        if (found.error) return Response.json({ error: found.error, ledger: found.ledger }, { status: 500 });
        return Response.json(found.ledger);
      },
      POST: async ({ request }) => {
        const body = await readJsonBody(request);
        if (!body.ok) return new Response(`${body.error}\n`, { status: body.status });
        const result = await updateLedger(body.value);
        const http = examApiBody(result);
        return Response.json(http.json, { status: http.status });
      },
    },
  },
});
