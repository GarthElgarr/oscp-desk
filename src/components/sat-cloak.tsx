export function SatCloak() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        DOWNLINK · REPLAY LOOP
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Cloaking device
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        Telemetry is what the ground station believes. Replay a calm past while you move the real
        vehicle.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Redirect the downlink"
          subtitle="TO_DEBUG_ENABLE_OUTPUT_CC to <attacker-ip>"
          techniques={[
            "Arm Holodeck Cloaking Device first",
            "Command Sender: TO / TO_DEBUG_ENABLE_OUTPUT_CC",
            "DEST_IP = <attacker-ip>",
            "Real networks would ARP-poison or IPTables-route instead",
          ]}
          advantages={[
            "Same TO technique as the Flying section",
            "Holodeck records real packets, not invented ones",
            "MITRE T0830 still names the position",
          ]}
          limits={[
            "Wrong DEST_IP with the cloak off mutes the vehicle",
            "Lab shortcut is not how a real uplink path works",
            "You must restore <groundstation-ip> later",
          ]}
          labs={["Lab 8, point telemetry at Holodeck"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Replay and deceive"
          subtitle="SPARTA DE-0002 and EXF-0003.02"
          techniques={[
            "Collect about a hundred packets, then loop them",
            "Replay uses the source IP OpenC3 already trusts",
            "OpenC3 counters climb. 42 is the truth",
            "Command through Holodeck while the picture stays calm",
          ]}
          advantages={[
            "Ground log and telemetry both look healthy",
            "SPARTA IA-0007.02 for the unseen commanding",
            "Cleanup is one more TO send",
          ]}
          limits={[
            "Believing OpenC3 alone fools you too",
            "A spinning vehicle still needs SUNSAFE after",
            "Leaving DEST_IP on the attacker is a downlink outage",
          ]}
          labs={["Lab 8, Cloaking Device"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Arm, redirect, wait for the loop, prove on 42, restore DEST_IP, park in SUNSAFE.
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
