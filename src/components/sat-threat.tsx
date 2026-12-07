export function SatThreat() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        THREE SEATS · ONE UPLINK
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Tasking, rogue station, ground station
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        The first seat already has the console. The second seat skips OpenC3 and still uses the
        uplink. The third seat takes the ground software itself. Indicators of what you did are the
        next section.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Malicious tasking"
          subtitle="Insider or phished operator. Hardware, not a memory poke"
          techniques={[
            "Console access is the whole foothold",
            "PASSIVE first, or SUNSAFE fights the wheel",
            "Many small torque sends. Each one resets to zero",
            "Watch 42 start to spin",
          ]}
          advantages={[
            "No exploit and no new tool",
            "The packet is a real operator command",
            "42 makes the effect obvious",
          ]}
          limits={[
            "Real contacts are short and delayed",
            "The dashboard log shows every send",
            "Recovery is BDOT or SUNSAFE, and it is slow",
          ]}
          labs={["Lab 3, malicious tasking"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Rogue ground station"
          subtitle="Command the vehicle without OpenC3"
          techniques={[
            "Same network as the uplink forwarder",
            "Read every field, including the ignored CCSDS header",
            "Holodeck Ready Room takes the command-definition zip",
            "Command TX sends outside COSMOS",
          ]}
          advantages={[
            "The OpenC3 command log does not grow",
            "The packet is the real one, not a made-up protocol",
            "Telemetry still returns, so you can check the mode",
          ]}
          limits={[
            "Operators still see the attitude change",
            "A missing definition means you are guessing fields",
            "A wrong mode number is a different command",
          ]}
          labs={["Lab 4, rogue ground station"]}
        />
        <Panel
          tone="border border-[#e0a84a]/50 bg-[#2a1c08]"
          title="Hacking the ground station"
          subtitle="The console is the soft side. CVE-2025-28381"
          techniques={[
            "Intercept the ground-to-vehicle path",
            "Script Runner is Ruby on the host",
            "run_script.rb scrubs secrets. The line numbers move",
            "The name to find is OPENC3_ROOT_PASSWORD",
            "Then a short port scan of the ground host",
          ]}
          advantages={[
            "One authenticated session can become the host",
            "The class of bug is public",
            "The scan uses the ground host you already have",
          ]}
          limits={[
            "A current build may have fixed the scrub",
            "Line numbers from a write-up will miss",
            "The secret value does not belong in your notes",
          ]}
          labs={["Lab 6, hacking the ground station"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Software commands came first. These three move hardware, skip the audit, or take the ground
        host.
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
