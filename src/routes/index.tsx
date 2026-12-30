import { createFileRoute } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { MethodDesk } from "@/components/method-desk";
import {
  currentWorkspaceId,
  currentWorkspaceIdServer,
  subscribeWorkspaces,
} from "@/lib/workspaces-client";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  // Keying by workspace remounts the desk on a switch, so no field, tick, or
  // draft typed in the previous workspace stays on screen.
  const workspace = useSyncExternalStore(subscribeWorkspaces, currentWorkspaceId, currentWorkspaceIdServer);
  return <MethodDesk key={workspace} />;
}
