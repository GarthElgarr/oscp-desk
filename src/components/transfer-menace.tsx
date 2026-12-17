import type { ReactNode } from "react";

const CORNERS = [
  { place: "xfer-corner-tl", d: "M1.5 9.5 V1.5 H9.5 M1.5 5.2 H4.2 M5.2 1.5 V4.2" },
  { place: "xfer-corner-tr", d: "M14.5 1.5 H22.5 V9.5 M19.8 1.5 V4.2 M22.5 5.2 H19.8" },
  { place: "xfer-corner-bl", d: "M1.5 14.5 V22.5 H9.5 M1.5 18.8 H4.2 M5.2 22.5 V19.8" },
  { place: "xfer-corner-br", d: "M14.5 22.5 H22.5 V14.5 M19.8 22.5 V19.8 M22.5 18.8 H19.8" },
] as const;

/** Static electric edge. No dash offset and no timer. */
function ElectricFrame() {
  return (
    <svg
      aria-hidden="true"
      className="xfer-arcs pointer-events-none absolute -inset-1 z-10 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] overflow-visible"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
    >
      <path className="xfer-arc xfer-arc-a" d="M1 6 L8 1 L14 7 L22 1 L27 6 L40 1 L46 8 L61 1 L70 6 L84 1 L92 5 L99 2" />
      <path className="xfer-arc xfer-arc-b" d="M98 6 L99 16 L94 22 L99 34 L95 42 L99 58 L94 66 L99 84 L96 96 L99 112 L97 128 L99 136" />
      <path className="xfer-arc xfer-arc-c" d="M98 138 L86 139 L78 134 L62 139 L54 133 L38 139 L24 134 L12 139 L2 136" />
      <path className="xfer-arc xfer-arc-d" d="M2 136 L1 120 L6 112 L1 98 L5 86 L1 70 L6 60 L1 44 L4 30 L1 16 L3 6" />
    </svg>
  );
}

/** Corner brackets and a static footer grid. Decorative only. */
function HudOverlay() {
  return (
    <div aria-hidden="true" className="xfer-hud pointer-events-none absolute inset-0 z-[11] overflow-hidden rounded-lg">
      <div className="xfer-scan" />
      {CORNERS.map((corner) => (
        <svg key={corner.place} className={`xfer-corner ${corner.place}`} viewBox="0 0 24 24">
          <path d={corner.d} />
        </svg>
      ))}
      <div className="xfer-band">
        <div className="xfer-grid" />
        <svg className="xfer-wave" viewBox="0 0 640 32" preserveAspectRatio="none">
          <polyline points="0,18 36,18 52,8 68,26 84,18 140,18 156,6 172,28 188,18 248,18 264,11 280,24 296,18 360,18 376,5 392,27 408,18 472,18 488,10 504,25 520,18 584,18 600,12 616,22 640,18" />
        </svg>
        <div className="xfer-bars">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="xfer-win xfer-win-a" />
        <div className="xfer-win xfer-win-b" />
        <div className="xfer-win xfer-win-c" />
      </div>
    </div>
  );
}

/** Static electric frame and HUD chrome around the transfer card. */
export function TransferMenace({ children }: { children: ReactNode }) {
  return (
    <div className="xfer-menace relative isolate">
      <div aria-hidden="true" className="xfer-halo pointer-events-none absolute -inset-3 -z-10 rounded-xl" />
      {children}
      <HudOverlay />
      <ElectricFrame />
    </div>
  );
}
