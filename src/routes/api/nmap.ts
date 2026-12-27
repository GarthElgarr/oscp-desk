import { createFileRoute } from "@tanstack/react-router";
import { nmapReportHtml } from "@/lib/nmap-html";
import { listScanNames, nmapHttp, readScanNmap, readScanXml } from "@/lib/nmap-scan.server";
import { readNmapOutputState, resetNmapOutputFolder, setNmapOutputFolder } from "@/lib/nmap-output.server";
import { readJsonBody } from "@/lib/read-json";

function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/nmap")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get("output") === "1") {
          return Response.json(readNmapOutputState(), { headers: { "cache-control": "no-store" } });
        }
        const name = url.searchParams.get("name");
        if (!name) return Response.json({ names: listScanNames() });
        if (url.searchParams.get("raw") === "1") {
          const raw = readScanNmap(name);
          if (raw === null) return new Response("That normal output is not in the scans folder.\n", { status: 404 });
          return new Response(raw, {
            headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
          });
        }
        const xml = readScanXml(name);
        if (xml === null) return new Response("That scan is not in the scans folder.\n", { status: 404 });
        if (url.searchParams.get("html") === "1") {
          return new Response(nmapReportHtml(xml, name), {
            headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
          });
        }
        return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "no-store" } });
      },
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        if (body && typeof body === "object" && !Array.isArray(body) && "action" in body) {
          const action = (body as { action: unknown }).action;
          if (action === "set-folder" || action === "save-folder") {
            const folder =
              "folder" in body && typeof (body as { folder: unknown }).folder === "string"
                ? (body as { folder: string }).folder
                : "";
            const result = setNmapOutputFolder(folder);
            if ("error" in result) return jsonError(result.error);
            return Response.json(result, { headers: { "cache-control": "no-store" } });
          }
          if (action === "reset-folder") {
            return Response.json(resetNmapOutputFolder(), { headers: { "cache-control": "no-store" } });
          }
          return jsonError("That action is not supported.");
        }
        return nmapHttp(body);
      },
    },
  },
});
