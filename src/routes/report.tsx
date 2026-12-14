import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MatrixRain } from "@/components/matrix-rain";
import { ReportWriter } from "@/components/report-writer";
import { previewPathPrefix } from "@/lib/preview-path-prefix";

export const Route = createFileRoute("/report")({ component: ReportPage });

function homeHref(): string {
  if (typeof window === "undefined") return "/";
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/`;
}

function ReportPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = "OSCP exam report";
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="relative min-h-screen text-fg">
      <MatrixRain />
      <div className="relative z-10">
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 bg-bg px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs tracking-widest text-primary">FIELD NOTES</p>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">OSCP exam report</h1>
                <p className="mt-1 max-w-2xl text-sm text-muted">
                  The same report as the Security desk. The text and the screenshots are the ones already saved in this browser.
                </p>
              </div>
              <a
                href={homeHref()}
                className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
              >
                Kerberos Security Desk
              </a>
            </div>
          </div>
        </header>
        <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
          <ReportWriter />
        </main>
      </div>
    </div>
  );
}
