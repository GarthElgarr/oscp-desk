import { portPills, portPillsFromOutput, type OpenPort, type PortJump } from "@/lib/nmap-ports";

const mappedPill =
  "inline-flex min-h-8 items-center rounded-full border border-primary bg-raised px-2.5 font-mono text-xs text-primary";
const infoPill =
  "inline-flex min-h-8 items-center rounded-full border border-border bg-bg px-2.5 font-mono text-xs text-muted";

export function OpenPortPills({
  output,
  ports,
  onJump,
}: {
  output?: string;
  ports?: OpenPort[];
  onJump?: (jump: PortJump) => void;
}) {
  const pills = ports ? portPills(ports) : portPillsFromOutput(output ?? "");
  if (pills.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2" aria-label="Open ports">
      {pills.map((pill) => {
        const className = pill.jump.mapped ? mappedPill : infoPill;
        if (!onJump) {
          return (
            <span key={`${pill.port}/${pill.proto}`} className={className}>
              {pill.text}
            </span>
          );
        }
        return (
          <button
            key={`${pill.port}/${pill.proto}`}
            type="button"
            onClick={() => onJump(pill.jump)}
            className={className}
            title={`Open ${pill.jump.section}${pill.jump.tool ? ` / ${pill.jump.tool}` : ""}`}
          >
            {pill.text}
          </button>
        );
      })}
    </div>
  );
}
