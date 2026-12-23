import { createFileRoute } from "@tanstack/react-router";
import { nmapReportHtml } from "@/lib/nmap-html";
import { listScanNames, nmapHttp, readScanNmap, readScanXml } from "@/lib/nmap-scan.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/nmap")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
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
        return nmapHttp(body);
      },
    },
  },
});