export function SatIntercept() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        ROOT SHELL · QUIET UPLINK
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Command interception
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        Root on the ground host lets you redirect the command port. Holodeck edits the packet after
        OpenC3 has already written its log.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="IPTables redirect"
          subtitle="MITRE T0830 and T1078. Commands leave toward you"
          techniques={[
            "SSH as root using OPENC3_ROOT_PASSWORD from the scrub card",
            "DNAT UDP <cmd-port> from <sat-ip> to <attacker-ip>",
            "Add both OUTPUT and PREROUTING",
            "Hack Groundstation icon is the lab's Option B",
          ]}
          advantages={[
            "Invisible to a normal OpenC3 operator",
            "No new command appears from a second console",
            "You can delete the same rules you added",
          ]}
          limits={[
            "Needs root on the ground host",
            "A missing listen turns the redirect into a drop",
            "Leaving the rules up breaks the real contact",
          ]}
          labs={["Lab 7, IPTables man-in-the-middle"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Holodeck interceptor"
          subtitle="Edit after the log. MITRE T1562.003"
          techniques={[
            "Interceptor tab, toggle on",
            "ss -unl must show UDP <cmd-port>",
            "Demo: REACTION_WHEEL / RW_SET_TORQUE_CC",
            "Change one field, Send Command, watch 42",
          ]}
          advantages={[
            "OpenC3 logs the original send",
            "The vehicle receives your edit",
            "SPARTA IA-0007.02, EX-0012.08, EXF-0003.01",
          ]}
          limits={[
            "OpenC3 may show connection errors while redirected",
            "Without cleanup the ground station stays hostage",
            "Proof needs 42 or Packet Viewer, not the OpenC3 log alone",
          ]}
          labs={["Lab 7, Command Interceptor"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Redirect, listen, edit, prove, delete the rules. MITRE T1070 is the cleanup.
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
