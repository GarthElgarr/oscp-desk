import { deskFetch } from "./desk-fetch.ts";
import { syncJobs } from "./live-jobs.ts";

/** Ask the desk to drop saved runs that belonged to deleted workspaces. */
export async function dropWorkspaceRuns(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await deskFetch("/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dropWorkspaces: ids }),
  });
  await syncJobs();
}
