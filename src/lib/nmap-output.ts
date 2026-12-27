export const NMAP_OUTPUT_EVENT = "oscp-nmap-output";

export type NmapOutputState = {
  folder: string;
  isCustom: boolean;
  defaultFolder: string;
};

export function nmapOutputStatusText(state: NmapOutputState): string {
  if (!state.isCustom) return "Default: scans/";
  return `Saving .nmap, .xml, .gnmap to: ${state.folder}`;
}
