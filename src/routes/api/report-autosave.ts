import { createFileRoute } from "@tanstack/react-router";
import { readJsonBody } from "@/lib/read-json";

function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/report-autosave")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { loadAutosaveSlot, readAutosaveStatus } = await import("@/lib/report-autosave.server");
        const slot = new URL(request.url).searchParams.get("slot");
        if (slot !== null) {
          const loaded = await loadAutosaveSlot(slot);
          if ("error" in loaded) return jsonError(loaded.error, loaded.error === "That slot is empty." ? 404 : 400);
          return Response.json(loaded, { headers: { "cache-control": "no-store" } });
        }
        return Response.json(await readAutosaveStatus(), { headers: { "cache-control": "no-store" } });
      },
      POST: async ({ request }) => {
        const { REPORT_AUTOSAVE_BODY_CAP, loadAutosaveSlot, saveAutosaveBackup, setAutosaveFolder } =
          await import("@/lib/report-autosave.server");
        const parsed = await readJsonBody(request, REPORT_AUTOSAVE_BODY_CAP);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        if (!body || typeof body !== "object" || Array.isArray(body) || !("action" in body)) {
          return jsonError("That action is not supported.");
        }
        const action = (body as { action: unknown }).action;
        if (action === "set-folder") {
          const folder =
            "folder" in body && typeof (body as { folder: unknown }).folder === "string"
              ? (body as { folder: string }).folder
              : "";
          const result = await setAutosaveFolder(folder);
          if ("error" in result) return jsonError(result.error);
          return Response.json(result, { headers: { "cache-control": "no-store" } });
        }
        if (action === "save") {
          const backupJson = "backupJson" in body ? (body as { backupJson: unknown }).backupJson : null;
          const result = await saveAutosaveBackup(backupJson);
          if ("error" in result) return jsonError(result.error);
          return Response.json(result, { headers: { "cache-control": "no-store" } });
        }
        if (action === "load") {
          const slot = "slot" in body ? (body as { slot: unknown }).slot : null;
          const loaded = await loadAutosaveSlot(slot);
          if ("error" in loaded) return jsonError(loaded.error, loaded.error === "That slot is empty." ? 404 : 400);
          return Response.json(loaded, { headers: { "cache-control": "no-store" } });
        }
        return jsonError("That action is not supported.");
      },
    },
  },
});
