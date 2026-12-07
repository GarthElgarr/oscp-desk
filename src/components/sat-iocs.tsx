export function SatIocs() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        TWO LOGS · ONE ACTION
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Indicators and cleanup
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        An indicator here is often unique to this ground system or this vehicle. Deleting the whole
        log is louder than the line you wanted to hide.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Ground logs"
          subtitle="OpenC3 records almost every action"
          techniques={[
            "The live status log shows a command as it runs",
            "Clear-all looks worse than one odd line",
            "Text logs live in the logs bucket. Edit your lines. Do not delete the file",
            "A SIEM copy can disagree with your edit",
            "decom logs are binary telemetry, not the command text",
          ]}
          advantages={[
            "The text log is readable",
            "You can see which line is yours",
            "Telemetry still proves the mode changed",
          ]}
          limits={[
            "A shipped SIEM makes a local edit a new indicator",
            "Binary decom is hard to forge cleanly",
            "An empty bucket is louder than a bad command",
          ]}
          labs={["Lab 5, OpenC3 text and binary logs"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Vehicle logs"
          subtitle="You cannot browse the satellite disk"
          techniques={[
            "Housekeeping command counters, one per app",
            "A count you cannot explain is the indicator",
            "A cFE command resets that counter",
            "The system log usually stays in RAM until a command writes it",
            "Built-in clear-log commands sit under the CFS target",
          ]}
          advantages={[
            "The counter does not depend on the ground log you edited",
            "Search CFS for log instead of guessing a path",
            "A clear command can itself be contradicted later",
          ]}
          limits={[
            "No shell, unless the shell packet is actually enabled",
            "A RAM log disappears on reboot if nobody wrote it out",
            "Clear-log is maintenance and anti-forensics at once",
          ]}
          labs={["Lab 5, housekeeping counters and the cFS log"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Ground text, ground telemetry, vehicle counters, vehicle log. Check all four before you call
        it clean.
      </p>
    </section>
  );
}

function Panel({
  tone,
  title,
  subtitle,
  techniques,
  advantages,
  limits,
  labs,
}: {
  tone: string;
  title: string;
  subtitle: string;
  techniques: string[];
  advantages: string[];
  limits: string[];
  labs: string[];
}) {
  return (
    <div className={"rounded-lg p-3 text-white " + tone}>
      <p className="text-center text-lg font-semibold">{title}</p>
      <p className="text-center text-xs text-white/80">{subtitle}</p>
      <div className="mt-3 rounded-md bg-white/15 p-3">
        <p className="text-center text-xs font-semibold tracking-wide">Techniques</p>
        <ul className="mt-2 space-y-1 text-sm">
          {techniques.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-md border border-alive/40 bg-alive-bg p-2 text-xs text-fg">
          <p className="font-semibold">Advantages</p>
          <ul className="mt-1 space-y-1">
            {advantages.map((item) => (
              <li key={item}>+ {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-md border border-primary/30 bg-raised p-2 text-xs text-fg">
          <p className="font-semibold">Limitations</p>
          <ul className="mt-1 space-y-1">
            {limits.map((item) => (
              <li key={item}>- {item}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-2 rounded-md bg-white/15 p-2 text-xs">
        <p className="font-semibold">Lab sections</p>
        <ul className="mt-1 space-y-1">
          {labs.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
