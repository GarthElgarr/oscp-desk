import { getRequest } from "@tanstack/react-start/server";
import { DEFAULT_WORKSPACE_ID, WORKSPACE_HEADER, isWorkspaceId } from "./workspaces.ts";

/**
 * Workspace that sent the current request, from the x-desk-workspace header the
 * desk adds to its own API calls. Server-only: getRequest needs AsyncLocalStorage.
 */
export function requestWorkspaceId(): string {
  try {
    const request = getRequest();
    const value = request?.headers.get(WORKSPACE_HEADER);
    return isWorkspaceId(value) ? value : DEFAULT_WORKSPACE_ID;
  } catch {
    return DEFAULT_WORKSPACE_ID;
  }
}
