import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  canSpawnFragment,
  fragmentLife,
  nextSpawnDelay,
  pickFragment,
  pickSlot,
  shouldAnimateTransferMenace,
  type FragmentSlot,
} from "@/lib/transfer-menace";

type VisibleFlag = RefObject<boolean>;

type LiveFragment = {
  id: number;
  text: string;
  slot: FragmentSlot;
  life: number;
};

const CORNERS = [
  { place: "xfer-corner-tl", d: "M1.5 9.5 V1.5 H9.5 M1.5 5.2 H4.2 M5.2 1.5 V4.2" },
  { place: "xfer-corner-tr", d: "M14.5 1.5 H22.5 V9.5 M19.8 1.5 V4.2 M22.5 5.2 H19.8" },
  { place: "xfer-corner-bl", d: "M1.5 14.5 V22.5 H9.5 M1.5 18.8 H4.2 M5.2 22.5 V19.8" },
  { place: "xfer-corner-br", d: "M14.5 22.5 H22.5 V14.5 M19.8 22.5 V19.8 M22.5 18.8 H19.8" },
] as const;

/** Corner brackets, scanlines, and footer window frames. Decorative only. */
function HudOverlay() {
  return (
    <div aria-hidden="true" className="xfer-hud pointer-events-none absolute inset-0 z-[11] overflow-hidden rounded-lg">
      <div className="xfer-scan" />
      <div className="xfer-sweep" />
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

function CodeFragments({ visible }: { visible: VisibleFlag }) {
  const [items, setItems] = useState<LiveFragment[]>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!shouldAnimateTransferMenace(media.matches)) return;

    let alive = true;
    let timer = 0;
    let seq = 0;

    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!alive) return;
        // count 0: this only pauses when hidden, off-screen, or reduced. The cap is checked below.
        const allowed = canSpawnFragment({
          count: 0,
          hidden: document.hidden,
          visible: visible.current,
          reducedMotion: media.matches,
        });
        if (allowed) {
          seq += 1;
          const id = seq;
          const text = pickFragment(Math.random);
          const life = fragmentLife(Math.random);
          setItems((current) => {
            if (
              !canSpawnFragment({
                count: current.length,
                hidden: document.hidden,
                visible: visible.current,
                reducedMotion: media.matches,
              })
            ) {
              return current;
            }
            return [
              ...current,
              {
                id,
                text,
                slot: pickSlot(
                  Math.random,
                  current.map((item) => item.slot),
                ),
                life,
              },
            ];
          });
        }
        schedule();
      }, nextSpawnDelay(Math.random));
    };

    const onReduce = () => {
      if (media.matches) setItems([]);
    };

    schedule();
    media.addEventListener("change", onReduce);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      media.removeEventListener("change", onReduce);
    };
  }, [visible]);

  if (items.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {items.map((item) => (
        <pre
          key={item.id}
          className={`xfer-frag xfer-frag-${item.slot}`}
          style={{ animationDuration: `${item.life}ms` }}
          onAnimationEnd={() => setItems((current) => current.filter((row) => row.id !== item.id))}
        >
          {item.text}
        </pre>
      ))}
    </div>
  );
}

/** Decorative electric frame and HUD chrome around the transfer card. */
export function TransferMenace({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const visible = useRef(true);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible.current = Boolean(entry?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="xfer-menace relative isolate">
      <div
        aria-hidden="true"
        className="xfer-halo pointer-events-none absolute -inset-3 -z-10 rounded-xl"
      />
      {children}
      <HudOverlay />
      <CodeFragments visible={visible} />
    </div>
  );
}
