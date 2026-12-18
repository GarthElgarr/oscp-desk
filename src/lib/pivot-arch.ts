/** Architectures the pivot agents can be fetched as. The uploads name does not change. */

export const PIVOT_AGENT_NAMES = [
  "chisel_agent",
  "chisel_agent.exe",
  "ligolo_agent",
  "ligolo_agent.exe",
] as const;

export type PivotAgentName = (typeof PIVOT_AGENT_NAMES)[number];

/** Release token, matching the GitHub asset. amd64 is the default. */
export type PivotArchId = "amd64" | "386" | "arm64" | "armv5" | "armv6" | "armv7";

export type PivotArchOption = {
  id: PivotArchId;
  /** Selector label. amd64 is shown as x64, 386 as x86. */
  label: string;
};

export type PivotAgentArch = {
  name: PivotAgentName;
  tool: "Chisel" | "Ligolo";
  os: "linux" | "windows";
  arches: readonly PivotArchOption[];
};

const X64: PivotArchOption = { id: "amd64", label: "x64" };
const X86: PivotArchOption = { id: "386", label: "x86" };
const ARM64: PivotArchOption = { id: "arm64", label: "ARM64" };
const ARMV5: PivotArchOption = { id: "armv5", label: "ARMv5" };
const ARMV6: PivotArchOption = { id: "armv6", label: "ARMv6" };
const ARMV7: PivotArchOption = { id: "armv7", label: "ARMv7" };

/**
 * Latest release assets, checked against GitHub:
 * jpillora/chisel 1.12.0 linux .gz is 386, amd64, arm64, armv5, armv6, armv7.
 * jpillora/chisel 1.12.0 windows .zip is 386, amd64, arm64.
 * nicocha30/ligolo-ng 0.9.3 agent linux .tar.gz is amd64, arm64, armv6, armv7.
 * nicocha30/ligolo-ng 0.9.3 agent windows .zip is amd64, arm64.
 * Neither project publishes a plain "arm" file. 32-bit ARM is armv5, armv6, or armv7.
 */
export const PIVOT_AGENT_ARCHES: readonly PivotAgentArch[] = [
  {
    name: "chisel_agent",
    tool: "Chisel",
    os: "linux",
    arches: [X64, X86, ARM64, ARMV7, ARMV6, ARMV5],
  },
  {
    name: "chisel_agent.exe",
    tool: "Chisel",
    os: "windows",
    arches: [X64, X86, ARM64],
  },
  {
    name: "ligolo_agent",
    tool: "Ligolo",
    os: "linux",
    arches: [X64, ARM64, ARMV7, ARMV6],
  },
  {
    name: "ligolo_agent.exe",
    tool: "Ligolo",
    os: "windows",
    arches: [X64, ARM64],
  },
];

export const DEFAULT_PIVOT_ARCH: PivotArchId = "amd64";

export type PivotArchConfig = Record<PivotAgentName, PivotArchId>;

export function defaultPivotArch(): PivotArchConfig {
  return {
    chisel_agent: DEFAULT_PIVOT_ARCH,
    "chisel_agent.exe": DEFAULT_PIVOT_ARCH,
    ligolo_agent: DEFAULT_PIVOT_ARCH,
    "ligolo_agent.exe": DEFAULT_PIVOT_ARCH,
  };
}

export function pivotAgentArch(name: string): PivotAgentArch | undefined {
  return PIVOT_AGENT_ARCHES.find((agent) => agent.name === name);
}

export function isPivotAgent(name: string): name is PivotAgentName {
  return PIVOT_AGENT_NAMES.some((agent) => agent === name);
}

/** Exact release-asset pattern, or null when that project does not ship the arch. */
export function pivotAssetPattern(name: string, arch: string): string | null {
  const agent = pivotAgentArch(name);
  if (!agent) return null;
  const option = agent.arches.find((row) => row.id === arch);
  if (!option) return null;
  if (agent.name === "chisel_agent") return `^chisel_[0-9][0-9.]*_linux_${option.id}\\.gz$`;
  if (agent.name === "chisel_agent.exe") return `^chisel_[0-9][0-9.]*_windows_${option.id}\\.zip$`;
  if (agent.name === "ligolo_agent")
    return `^ligolo-ng_agent_[0-9][0-9.]*_linux_${option.id}\\.tar\\.gz$`;
  if (agent.name === "ligolo_agent.exe") {
    return `^ligolo-ng_agent_[0-9][0-9.]*_windows_${option.id}\\.zip$`;
  }
  return null;
}

export function normalizePivotArch(name: string, arch: unknown): PivotArchId {
  const agent = pivotAgentArch(name);
  if (!agent || typeof arch !== "string") return DEFAULT_PIVOT_ARCH;
  const option = agent.arches.find((row) => row.id === arch);
  return option ? option.id : DEFAULT_PIVOT_ARCH;
}

/** Drop unknown agents and arches the project does not publish. Missing keys stay amd64. */
export function normalizePivotArchConfig(input: unknown): PivotArchConfig {
  const config = defaultPivotArch();
  if (!input || typeof input !== "object") return config;
  const record = input as Record<string, unknown>;
  for (const name of PIVOT_AGENT_NAMES) config[name] = normalizePivotArch(name, record[name]);
  return config;
}
