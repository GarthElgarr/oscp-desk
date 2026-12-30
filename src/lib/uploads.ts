import { createServerFn } from "@tanstack/react-start";
import type { PivotArchConfig } from "./pivot-arch.ts";
import type { UploadFile } from "./uploads.server";

export type UploadsListing = {
  root: string;
  customRoot: string;
  customError: string;
  files: UploadFile[];
  note: string;
  hostOk: boolean;
  hostError: string;
  hostPort: number;
  pivotArch: PivotArchConfig;
};

export const listUploadFiles = createServerFn({ method: "GET" }).handler(
  async (): Promise<UploadsListing> => {
    const { listHostedFiles } = await import("./uploads.server");
    const { fileHostStatus } = await import("./file-host.server");
    const { ensureStandardUploads } = await import("./peas.server");
    const peas = await ensureStandardUploads(false);
    const listing = await listHostedFiles();
    const host = await fileHostStatus();
    const { readPivotArch } = await import("./pivot-arch.server.ts");
    const failed = peas.lines.filter((line) => !/: (already|saved )/.test(line));
    const saved = peas.lines.filter((line) => /: saved /.test(line));
    const note = failed.length ? failed.join(" ") : saved.length ? saved.join(" ") : "";
    return {
      ...listing,
      note,
      hostOk: host.ok,
      hostError: host.error,
      hostPort: host.port,
      pivotArch: await readPivotArch(),
    };
  },
);

export const updateStandardPeas = createServerFn({ method: "POST" }).handler(
  async (): Promise<UploadsListing> => {
    const { listHostedFiles } = await import("./uploads.server");
    const { fileHostStatus } = await import("./file-host.server");
    const { ensureStandardUploads } = await import("./peas.server");
    const peas = await ensureStandardUploads(true);
    const listing = await listHostedFiles();
    const host = await fileHostStatus();
    const { readPivotArch } = await import("./pivot-arch.server.ts");
    return {
      ...listing,
      note: peas.lines.join(" "),
      hostOk: host.ok,
      hostError: host.error,
      hostPort: host.port,
      pivotArch: await readPivotArch(),
    };
  },
);

async function readUploadsListing(update: boolean): Promise<UploadsListing> {
  const { listHostedFiles } = await import("./uploads.server");
  const { fileHostStatus } = await import("./file-host.server");
  const { ensureStandardUploads } = await import("./peas.server");
  const peas = await ensureStandardUploads(update);
  const listing = await listHostedFiles();
  const host = await fileHostStatus();
  const { readPivotArch } = await import("./pivot-arch.server.ts");
  const failed = peas.lines.filter((line) => !/: (already|saved )/.test(line));
  const saved = peas.lines.filter((line) => /: saved /.test(line));
  const note = update
    ? peas.lines.join(" ")
    : failed.length
      ? failed.join(" ")
      : saved.length
        ? saved.join(" ")
        : "";
  return {
    ...listing,
    note,
    hostOk: host.ok,
    hostError: host.error,
    hostPort: host.port,
    pivotArch: await readPivotArch(),
  };
}

/**
 * Refresh re-reads both folders. It is a POST so no browser or proxy can answer
 * it from a cached GET of the earlier listing.
 */
export const refreshUploadFiles = createServerFn({ method: "POST" }).handler(
  async (): Promise<UploadsListing> => readUploadsListing(false),
);
