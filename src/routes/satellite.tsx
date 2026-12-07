import { createFileRoute } from "@tanstack/react-router";
import { SatelliteDesk } from "@/components/satellite-desk";

export const Route = createFileRoute("/satellite")({ component: SatellitePage });

function SatellitePage() {
  return <SatelliteDesk />;
}
