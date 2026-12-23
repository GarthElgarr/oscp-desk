import { createFileRoute } from "@tanstack/react-router";
import { namedTargets } from "@/lib/exam-block";
import { mailRequest } from "@/lib/mail-card";
import { mailClose, mailConnect, mailSend } from "@/lib/mail.server";
import { examGuard } from "@/lib/scope-guard.server";
import { readJsonBody } from "@/lib/read-json";

export const Route = createFileRoute("/api/mail")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = await readJsonBody(request);
        if (!parsed.ok) return new Response(`${parsed.error}\n`, { status: parsed.status });
        const body = parsed.value;
        const job = mailRequest(body);
        if ("error" in job) return new Response(`${job.error}\n`, { status: 400 });
        if (job.op === "close") {
          await mailClose(job.id);
          return Response.json({ ok: true, text: "", closed: true, tls: false, data: false });
        }
        if (job.op === "send") {
          const sent = await mailSend(job.id, job.line);
          if (!sent.ok) {
            if (sent.invalid) return Response.json({ ok: false, error: sent.error, invalid: true, data: Boolean(sent.data) });
            return new Response(`${sent.error}\n`, { status: 400 });
          }
          return Response.json({ ok: true, text: sent.text, closed: sent.closed, tls: sent.tls, data: sent.data });
        }
        const command = `python3 tools/mail_client.py --protocol ${job.connect.protocol} --host ${job.connect.host} --port ${job.connect.port} --tls ${job.connect.tls}`;
        const blocked = examGuard(namedTargets(job.connect.host), command);
        if (blocked) return new Response(`${blocked}\n`, { status: 403 });
        const opened = await mailConnect(job.connect);
        if (!opened.ok) return new Response(`${opened.error}\n`, { status: 400 });
        return Response.json({ ok: true, text: opened.text, closed: opened.closed, tls: opened.tls, data: opened.data });
      },
    },
  },
});
