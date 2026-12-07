export function SatFlying() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        ONE CONSOLE · ONE VEHICLE
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Flying the satellite
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        Command Sender talks to the flight software. 42 shows whether the vehicle actually moved.
        Read the mode before you touch a wheel.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Operator commands"
          subtitle="Built-in packets under the CFS target"
          techniques={[
            "Command Sender: pick the target, then the packet",
            "Most cFS and cFE built-ins live under CFS",
            "MM_PEEK reads memory. MM_POKE writes it",
            "CFE_ES_SHELL_CMD is a shell, and it is usually off",
            "CFE_ES_CLEAR_SYSLOG erases the vehicle log",
          ]}
          advantages={[
            "Same console a real operator uses",
            "You can name the packet before you send it",
            "The result shows up in Packet Viewer",
          ]}
          limits={[
            "OpenC3 records the command",
            "The shell packet is often rejected",
            "A poke you do not understand can crash the sim",
          ]}
          labs={["Lab 2, command sender and the scary built-ins"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Attitude"
          subtitle="Which way it points, and what moves it"
          techniques={[
            "Sensors decide the pointing. Wheels and magnetorquers change it",
            "The star tracker is the accurate camera, and it goes blind",
            "PASSIVE drifts. BDOT detumbles. SUNSAFE finds the Sun. INERTIAL holds",
            "Read ADCS_GNC before you command a wheel",
            "Nudge, wait until the tracker is valid, hold, then return to SUNSAFE",
          ]}
          advantages={[
            "42 shows the move, so you are not guessing from a quaternion",
            "Packet Viewer is the mode the software believes",
            "A small torque is reversible if you stop",
          ]}
          limits={[
            "A fast spin streaks the stars and the tracker goes invalid",
            "Detumble can take several orbits",
            "SUNSAFE undoes you if you forget to leave it",
          ]}
          labs={["Lab 2, telemetry, modes, and the manual fly"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Enable telemetry first. A command you cannot see in Packet Viewer or in 42 did not happen.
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
