import { createFileRoute } from "@tanstack/react-router";
import { namedTargets } from "@/lib/exam-block";
import { jobId } from "@/lib/live-jobs.server";
import { examGuard } from "@/lib/scope-guard.server";
import { snmpRequest, startSnmp } from "@/lib/snmp.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/snmp")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        const job = snmpRequest(body);
        if ("error" in job) return new Response(`${job.error}\n`, { status: 400 });
        const id = jobId((body as { id?: unknown }).id);
        if (!id) return new Response("The scan id is missing.\n", { status: 400 });
        const blocked = examGuard(namedTargets((body as { target?: unknown }).target), job.command);
        if (blocked) return new Response(`${blocked}\n`, { status: 403 });
        if (!startSnmp(id, job)) {
          return new Response("Too many scans are already running. Stop one before starting another.\n", { status: 429 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
