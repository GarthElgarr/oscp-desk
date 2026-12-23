/** Client-safe BloodHound CE launcher constants. The server never takes a host, port, or argv from the page. */

export const BLOODHOUND_CLI = "bloodhound-cli";
export const BLOODHOUND_UI_URL = "http://127.0.0.1:8080/ui/login";
export const BLOODHOUND_PROBE_URL = "http://127.0.0.1:8080";
export const BLOODHOUND_INSTALL_NOTE =
  "If bloodhound-cli is missing on Kali: sudo apt install bloodhound-cli, then bloodhound-cli install.";

export const BLOODHOUND_ACTIONS = ["start", "stop"] as const;
export type BloodhoundAction = (typeof BLOODHOUND_ACTIONS)[number];

export type BloodhoundStatus = {
  running: boolean;
  url: typeof BLOODHOUND_UI_URL;
  cliAvailable: boolean;
};

export type BloodhoundPlan = {
  action: BloodhoundAction;
  bin: typeof BLOODHOUND_CLI;
  args: readonly ["containers", "up"] | readonly ["containers", "down"];
  command: string;
  title: string;
};

export function parseBloodhoundAction(value: unknown): BloodhoundAction | null {
  return value === "start" || value === "stop" ? value : null;
}

export function bloodhoundPlan(action: BloodhoundAction): BloodhoundPlan {
  if (action === "stop") {
    return {
      action,
      bin: BLOODHOUND_CLI,
      args: ["containers", "down"],
      command: "bloodhound-cli containers down",
      title: "Stop BloodHound",
    };
  }
  return {
    action: "start",
    bin: BLOODHOUND_CLI,
    args: ["containers", "up"],
    command: "bloodhound-cli containers up",
    title: "Start BloodHound",
  };
}

export function bloodhoundStatusShape(value: unknown): value is BloodhoundStatus {
  if (!value || typeof value !== "object") return false;
  const row = value as { running?: unknown; url?: unknown; cliAvailable?: unknown };
  return typeof row.running === "boolean" && row.url === BLOODHOUND_UI_URL && typeof row.cliAvailable === "boolean";
}
