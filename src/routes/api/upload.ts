import { createFileRoute } from "@tanstack/react-router";
import { PIVOT_AGENT_NAMES } from "@/lib/pivot-arch";
import { readJsonBody } from "@/lib/read-json";

function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export const Route = createFileRoute("/api/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { saveUpload, uploadLengthStatus, UPLOAD_BATCH_CAP } =
          await import("@/lib/uploads.server");
        const lengthStatus = uploadLengthStatus(request.headers.get("content-length"));
        if (lengthStatus === 411)
          return new Response("Send the upload with a length.\n", { status: 411 });
        if (lengthStatus === 413)
          return new Response("That upload is over 210 MB.\n", { status: 413 });
        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("The upload was not a file.\n", { status: 400 });
        }
        const action = formText(form, "action") || "upload";
        if (action === "set-folder") {
          const { setCustomFolder } = await import("@/lib/uploads.server");
          const result = await setCustomFolder(formText(form, "folder"));
          if ("error" in result) return new Response(`${result.error}\n`, { status: 400 });
          return Response.json({ ok: true, customRoot: result.path });
        }
        if (action === "clear-folder") {
          const { clearCustomFolder } = await import("@/lib/uploads.server");
          await clearCustomFolder();
          return Response.json({ ok: true, customRoot: "" });
        }
        if (action === "set-pivot-arch") {
          const { writePivotArch } = await import("@/lib/pivot-arch.server");
          const fields: Record<string, string> = {};
          for (const name of PIVOT_AGENT_NAMES) fields[name] = formText(form, name);
          try {
            const pivotArch = await writePivotArch(fields);
            return Response.json({ ok: true, pivotArch });
          } catch {
            return new Response("The architecture was not saved.\n", { status: 500 });
          }
        }
        if (action !== "upload")
          return new Response("That action is not supported.\n", { status: 400 });
        const rawTarget = form.get("target");
        const target = rawTarget === "custom" ? "custom" : "default";
        const files = form.getAll("file").filter((item): item is File => item instanceof File);
        if (files.length > UPLOAD_BATCH_CAP)
          return new Response("Ten files at a time.\n", { status: 400 });
        const overwrite = form.get("overwrite") === "1";
        const saved: string[] = [];
        const errors: string[] = [];
        for (const item of files) {
          const bytes = Buffer.from(await item.arrayBuffer());
          const result = await saveUpload(item.name, bytes, overwrite, target);
          if ("error" in result) errors.push(result.error);
          else saved.push(result.name);
        }
        if (saved.length === 0) {
          return new Response(`${errors[0] ?? "Choose a file."}\n`, { status: 400 });
        }
        return Response.json({ ok: true, saved, errors });
      },
      DELETE: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        const name =
          body && typeof body === "object" && "name" in body && typeof body.name === "string"
            ? body.name
            : "";
        const source =
          body && typeof body === "object" && "source" in body && body.source === "custom"
            ? "custom"
            : "default";
        const { removeUpload } = await import("@/lib/uploads.server");
        const result = await removeUpload(name, source);
        if ("error" in result) return new Response(`${result.error}\n`, { status: 400 });
        return Response.json({ ok: true, name: result.name });
      },
    },
  },
});
