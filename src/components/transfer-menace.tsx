import type { ReactNode } from "react";

const CORNERS = [
  { place: "xfer-corner-tl", d: "M1.5 9.5 V1.5 H9.5 M1.5 5.2 H4.2 M5.2 1.5 V4.2" },
  { place: "xfer-corner-tr", d: "M14.5 1.5 H22.5 V9.5 M19.8 1.5 V4.2 M22.5 5.2 H19.8" },
  { place: "xfer-corner-bl", d: "M1.5 14.5 V22.5 H9.5 M1.5 18.8 H4.2 M5.2 22.5 V19.8" },
  { place: "xfer-corner-br", d: "M14.5 22.5 H22.5 V14.5 M19.8 22.5 V19.8 M22.5 18.8 H19.8" },
] as const;

/** Corner brackets and scan lines around the transfer card. */
function HudOverlay() {
  return (
    <div aria-hidden="true" className="xfer-hud pointer-events-none absolute inset-0 z-[11] overflow-hidden rounded-lg">
      <div className="xfer-scan" />
      {CORNERS.map((corner) => (
        <svg key={corner.place} className={`xfer-corner ${corner.place}`} viewBox="0 0 24 24">
          <path d={corner.d} />
        </svg>
      ))}
    </div>
  );
}

/** Static electric frame around the transfer card. */
export function TransferMenace({ children }: { children: ReactNode }) {
  return (
    <div className="xfer-menace relative isolate">
      <div aria-hidden="true" className="xfer-halo pointer-events-none absolute -inset-3 -z-10 rounded-xl" />
      {children}
      <HudOverlay />
    </div>
  );
}
