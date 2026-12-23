import { createFileRoute } from "@tanstack/react-router";
import { jobId } from "@/lib/live-jobs.server";
import { searchsploitRequest, startSearchsploit } from "@/lib/searchsploit.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/searchsploit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        const job = searchsploitRequest(body);
        if ("error" in job) return new Response(`${job.error}\n`, { status: 400 });
        const id = jobId((body as { id?: unknown }).id);
        if (!id) return new Response("The scan id is missing.\n", { status: 400 });
        if (!startSearchsploit(id, job.command, job.args)) {
          return new Response("Too many scans are already running. Stop one before starting another.\n", { status: 429 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});