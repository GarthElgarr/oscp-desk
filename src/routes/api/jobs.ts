import { createFileRoute } from "@tanstack/react-router";
import { clearJobs, clearRunsAndLoot, clearScanFiles, jobId, listJobs, removeJob, removeWorkspaceRuns, stopJob, writeJob } from "@/lib/live-jobs.server";
import { isWorkspaceId } from "@/lib/workspaces";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/jobs")({
  server: {
    handlers: {
      GET: async () => Response.json({ jobs: listJobs() }),
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        const row = body as { stop?: unknown; remove?: unknown; clear?: unknown; clearRuns?: unknown; write?: unknown; text?: unknown; silent?: unknown; dropWorkspaces?: unknown };
        if (Array.isArray(row.dropWorkspaces)) {
          const ids = row.dropWorkspaces.filter((id): id is string => isWorkspaceId(id)).slice(0, 64);
          if (!removeWorkspaceRuns(ids)) return new Response("A run in that workspace is still going. Stop it first.\n", { status: 409 });
          return Response.json({ jobs: listJobs() });
        }
        if (row.clearRuns === true) {
          if (!clearRunsAndLoot()) return new Response("A run is still going. Stop it before clearing runs and loot files.\n", { status: 409 });
          return Response.json({ jobs: listJobs() });
        }
        if (row.clear === true) {
          clearJobs();
          clearScanFiles();
          return Response.json({ jobs: [] });
        }
        if (typeof row.write === "string") {
          const id = jobId(row.write);
          const text = typeof row.text === "string" ? row.text : "";
          if (!id || !writeJob(id, text, row.silent === true)) return new Response("That listener is not running.\n", { status: 400 });
          return Response.json({ jobs: listJobs() });
        }
        const id = jobId(row.stop ?? row.remove);
        if (!id) return new Response("That scan id is not valid.\n", { status: 400 });
        if (row.remove) removeJob(id);
        else stopJob(id);
        return Response.json({ jobs: listJobs() });
      },
    },
  },
});
