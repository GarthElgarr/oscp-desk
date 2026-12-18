import { readFile } from "node:fs/promises";
import path from "node:path";
import { writePrivateFileAsync } from "./private-file.ts";
import { PIVOT_AGENT_NAMES, normalizePivotArchConfig, type PivotArchConfig } from "./pivot-arch.ts";

/** OSCP_PIVOT_ARCH_CONFIG overrides the saved pivot architectures. The default is data/pivot-arch.json. */
export function pivotArchConfigPath(): string {
  const fromEnv = process.env.OSCP_PIVOT_ARCH_CONFIG?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "pivot-arch.json");
}

/** Saved architectures, or amd64 for every pivot agent when the file is missing or unreadable. */
export async function readPivotArch(): Promise<PivotArchConfig> {
  try {
    const raw = await readFile(pivotArchConfigPath(), "utf8");
    return normalizePivotArchConfig(JSON.parse(raw) as unknown);
  } catch {
    return normalizePivotArchConfig(null);
  }
}

/** Keep only the four pivot agents, and only architectures that project publishes. */
export async function writePivotArch(input: unknown): Promise<PivotArchConfig> {
  const config = normalizePivotArchConfig(input);
  const ordered = Object.fromEntries(PIVOT_AGENT_NAMES.map((name) => [name, config[name]]));
  await writePrivateFileAsync(pivotArchConfigPath(), `${JSON.stringify(ordered, null, 2)}\n`);
  return config;
}
