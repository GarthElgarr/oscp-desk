const chip =
  "rounded-md border border-white/30 bg-black/20 px-2 py-1 text-center text-xs text-white";

export function SatStack() {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-[#120818] p-4 sm:p-5">
      <div className="grid gap-4 lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-center">
        <h2 className="text-2xl font-semibold leading-tight text-white sm:text-3xl">
          Space system component stack
        </h2>
        <div className="flex flex-col gap-2 text-white">
          <Layer
            className="border-[#7f93b8]/50 bg-gradient-to-r from-[#243044] to-[#3d4f68]"
            title="Operator console"
            detail="Command Sender, Packet Viewer, CmdTlmServer, Script Runner, and Bucket Explorer. This is you. It is not the spacecraft."
          />
          <Layer
            className="border-[#6d8f78]/50 bg-gradient-to-r from-[#3d5a4c] to-[#1e3a32]"
            title="OpenC3 / COSMOS"
            detail="The ground software. A target is a subsystem. A packet is one command or one telemetry message. Almost every click is logged. COSMOS is the older name."
          />
          <div className="rounded-lg border border-[#9b7ec4]/50 bg-gradient-to-r from-[#4a3470] to-[#6a4d92] px-3 py-3 text-center">
            <p className="text-lg font-semibold">Uplink network</p>
            <p className="mt-1 text-xs text-white/80">
              Ordinary IP that carries space packets. The forwarder may not check who sent them.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <span className={chip}>Command forwarder</span>
              <span className={chip}>Telemetry return</span>
              <span className={chip}>Same LAN</span>
              <span className={chip}>Rogue station</span>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            <Box
              className="border-[#c47a8a]/40 bg-gradient-to-br from-[#6a3044] to-[#8a4058]"
              title="cFS / cFE"
              lines={[
                "Flight software on the vehicle",
                "CFS target holds the built-in commands",
                "cFE counts commands and keeps the log",
                "You cannot browse the disk",
              ]}
            />
            <Box
              className="border-[#c4a15a]/40 bg-gradient-to-br from-[#6a5020] to-[#8a6a30]"
              title="ADCS"
              lines={[
                "Sensors decide which way it points",
                "Wheels and magnetorquers move it",
                "Star tracker is the accurate camera",
                "Modes: drift, detumble, Sun, hold",
              ]}
            />
            <Box
              className="border-[#6aaa78]/40 bg-gradient-to-br from-[#1e4a32] to-[#2a6a44]"
              title="42 and NOS3"
              lines={[
                "42 draws the vehicle so you can see it",
                "NOS3 is the simulated spacecraft",
                "A still model means the dynamics did not change",
                "Sun-lock means SUNSAFE is still in charge",
              ]}
            />
          </div>
          <div className="rounded-lg border border-[#5a5070]/50 bg-[#1a1428] px-3 py-3 text-center">
            <p className="text-lg font-semibold">What you check</p>
            <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs">
              <Dot color="bg-[#5b9bd5]" label="Command packet" />
              <Dot color="bg-[#b07ad6]" label="RX bytes" />
              <Dot color="bg-[#6dbf7a]" label="Packet Viewer" />
              <Dot color="bg-[#d66a5a]" label="42 motion" />
              <Dot color="bg-[#e0a84a]" label="Text logs" />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Layer({ className, title, detail }: { className: string; title: string; detail: string }) {
  return (
    <div className={"rounded-lg border px-3 py-3 text-center " + className}>
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-1 text-xs text-white/80">{detail}</p>
    </div>
  );
}

function Box({ className, title, lines }: { className: string; title: string; lines: string[] }) {
  return (
    <div className={"rounded-lg border px-3 py-3 text-center " + className}>
      <p className="font-semibold">{title}</p>
      <ul className="mt-1 space-y-0.5 text-xs text-white/80">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function Dot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={"size-2 rounded-full " + color} />
      {label}
    </span>
  );
}
