import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  canSpawnFragment,
  fragmentLife,
  gazeOffset,
  headTilt,
  nextSpawnDelay,
  pickFragment,
  pickSlot,
  shouldAnimateTransferMenace,
  type FragmentSlot,
} from "@/lib/transfer-menace";

const LEFT_EYE = { x: 40, y: 52 };
const RIGHT_EYE = { x: 56, y: 52 };
/** Same frame gate as the matrix rain loop: one rAF, skip when hidden or under 50ms. */
const GAZE_GATE_MS = 50;

type VisibleFlag = RefObject<boolean>;

type LiveFragment = {
  id: number;
  text: string;
  slot: FragmentSlot;
  life: number;
};

function ElectricArcs() {
  return (
    <svg
      aria-hidden="true"
      className="xfer-arcs pointer-events-none absolute -inset-1 z-10 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] overflow-visible"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
    >
      <path
        className="xfer-arc xfer-arc-a"
        d="M1 6 L8 1 L14 7 L22 1 L27 6 L40 1 L46 8 L61 1 L70 6 L84 1 L92 5 L99 2"
      />
      <path
        className="xfer-arc xfer-arc-b"
        d="M98 6 L99 16 L94 22 L99 34 L95 42 L99 58 L94 66 L99 84 L96 96 L99 112 L97 128 L99 136"
      />
      <path
        className="xfer-arc xfer-arc-c"
        d="M98 138 L86 139 L78 134 L62 139 L54 133 L38 139 L24 134 L12 139 L2 136"
      />
      <path
        className="xfer-arc xfer-arc-d"
        d="M2 136 L1 120 L6 112 L1 98 L5 86 L1 70 L6 60 L1 44 L4 30 L1 16 L3 6"
      />
    </svg>
  );
}

function HackerWatcher({
  rootRef,
  visible,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
  visible: VisibleFlag;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const leftRef = useRef<SVGGElement>(null);
  const rightRef = useRef<SVGGElement>(null);
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!shouldAnimateTransferMenace(media.matches)) return;

    let alive = true;
    let raf = 0;
    let last = 0;
    let pending: { x: number; y: number } | null = null;
    let blinkTimer = 0;
    let shutTimer = 0;

    const apply = (clientX: number, clientY: number) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const point = svg.createSVGPoint();
      point.x = clientX;
      point.y = clientY;
      const local = point.matrixTransform(ctm.inverse());
      const left = gazeOffset(local.x - LEFT_EYE.x, local.y - LEFT_EYE.y);
      const right = gazeOffset(local.x - RIGHT_EYE.x, local.y - RIGHT_EYE.y);
      leftRef.current?.setAttribute(
        "transform",
        `translate(${left.x.toFixed(2)} ${left.y.toFixed(2)})`,
      );
      rightRef.current?.setAttribute(
        "transform",
        `translate(${right.x.toFixed(2)} ${right.y.toFixed(2)})`,
      );
      const panel = rootRef.current?.getBoundingClientRect();
      if (panel && headRef.current) {
        const nx = (clientX - (panel.left + panel.width / 2)) / (panel.width / 2 || 1);
        headRef.current.style.transform = `rotate(${headTilt(nx).toFixed(2)}deg)`;
      }
    };

    const flush = (now: number) => {
      raf = 0;
      if (!pending) return;
      if (document.hidden || !visible.current) {
        pending = null;
        return;
      }
      if (now - last < GAZE_GATE_MS) {
        raf = requestAnimationFrame(flush);
        return;
      }
      last = now;
      const point = pending;
      pending = null;
      apply(point.x, point.y);
    };

    const onMove = (event: MouseEvent) => {
      if (document.hidden || !visible.current) return;
      pending = { x: event.clientX, y: event.clientY };
      if (!raf) raf = requestAnimationFrame(flush);
    };

    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(
        () => {
          if (!alive) return;
          if (document.hidden || !visible.current) {
            scheduleBlink();
            return;
          }
          setBlinking(true);
          shutTimer = window.setTimeout(() => {
            if (!alive) return;
            setBlinking(false);
            scheduleBlink();
          }, 130);
        },
        2600 + Math.random() * 4200,
      );
    };

    document.addEventListener("mousemove", onMove, { passive: true });
    scheduleBlink();

    return () => {
      alive = false;
      document.removeEventListener("mousemove", onMove);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(blinkTimer);
      window.clearTimeout(shutTimer);
    };
  }, [rootRef, visible]);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="xfer-watcher pointer-events-none absolute right-1 top-1 z-30 h-[7.15rem] w-[5.4rem] text-alive"
      viewBox="0 0 96 120"
    >
      <defs>
        <linearGradient id="xfer-hood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a2428" />
          <stop offset="1" stopColor="#070b0c" />
        </linearGradient>
        <linearGradient id="xfer-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3df0ff" />
          <stop offset="0.55" stopColor="#7dcaa0" />
          <stop offset="1" stopColor="#b46cff" />
        </linearGradient>
        <filter id="xfer-eye-glow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="1.35" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="xfer-clip-l">
          <path d="M33 52 Q40 46.6 47 52 Q40 57.4 33 52 Z" />
        </clipPath>
        <clipPath id="xfer-clip-r">
          <path d="M49 52 Q56 46.6 63 52 Q56 57.4 49 52 Z" />
        </clipPath>
      </defs>
      <g ref={headRef} className="xfer-head">
        <path
          d="M8 118 C14 94 28 84 48 84 C68 84 82 94 88 118 Z"
          fill="#0b1012"
          stroke="#16302c"
          strokeWidth="1"
        />
        <path
          d="M48 8 C30 8 18 22 16 40 C14 56 20 72 30 82 L40 90 L48 94 L56 90 L66 82 C76 72 82 56 80 40 C78 22 66 8 48 8 Z"
          fill="url(#xfer-hood)"
          stroke="url(#xfer-rim)"
          strokeWidth="1.4"
        />
        <path
          d="M48 20 C34 22 26 36 26 50 C26 66 34 78 48 82 C62 78 70 66 70 50 C70 36 62 22 48 20 Z"
          fill="#050708"
        />
        <path
          d="M34 18 Q48 12 64 20"
          fill="none"
          stroke="#3df0ff"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <path
          d="M32 46 L44 49"
          fill="none"
          stroke="#1c3038"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M64 46 L52 49"
          fill="none"
          stroke="#1c3038"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <g
          className={blinking ? "xfer-eyes xfer-eyes-shut" : "xfer-eyes"}
          filter="url(#xfer-eye-glow)"
        >
          <g clipPath="url(#xfer-clip-l)">
            <path className="xfer-eye" d="M33 52 Q40 46.6 47 52 Q40 57.4 33 52 Z" fill="#8dffb4" />
            <g ref={leftRef}>
              <circle cx={LEFT_EYE.x} cy={LEFT_EYE.y} r="2.15" fill="#02110a" />
            </g>
          </g>
          <g clipPath="url(#xfer-clip-r)">
            <path className="xfer-eye" d="M49 52 Q56 46.6 63 52 Q56 57.4 49 52 Z" fill="#3df0ff" />
            <g ref={rightRef}>
              <circle cx={RIGHT_EYE.x} cy={RIGHT_EYE.y} r="2.15" fill="#021018" />
            </g>
          </g>
        </g>
        <path
          d="M32 90 L28 112"
          fill="none"
          stroke="#243832"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M64 90 L68 112"
          fill="none"
          stroke="#243832"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="48" cy="108" r="1.7" fill="#3df0ff" opacity="0.85" />
      </g>
    </svg>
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

/** Decorative electric frame, watcher, and code scraps around the transfer card. */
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
      <ElectricArcs />
      <CodeFragments visible={visible} />
      <HackerWatcher rootRef={rootRef} visible={visible} />
    </div>
  );
}
