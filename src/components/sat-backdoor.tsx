export function SatBackdoor() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">
        PERSISTENCE · COVERT TASKING
      </p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">
        Backdoor
      </h2>
      <p className="mt-3 text-center text-sm text-muted">
        Plant your own cFS app on the software bus, then task it across passes without going through
        OpenC3.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Deliver and start the app"
          subtitle="FTP + CFDP + CFE_ES_START_APP"
          techniques={[
            "FTP backdoor.so to the ground station UPLINK folder",
            "CFDP UPLOAD_TO_SATELLITE_CC to /cf/backdoor.so",
            "Watch DOWNLINK_FILE_PKT DIRECTION: 2 then 99",
            "CFE_ES_START_APP: BACKDOOR / BACKDOOR_AppMain",
          ]}
          advantages={[
            "Anonymous FTP, ports 21 and 22 from the GS nmap",
            "Verify the load by the CFE app count rising by one",
            "MITRE ATT&CK T1105, then Persistence",
          ]}
          limits={[
            "CFDP is slow by design (~40KB = minutes)",
            "Async link gives no instant confirmation",
            "Wrong path or entry point means no app loads",
          ]}
          labs={["Lab 9, upload and activate the backdoor"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Task it loud or quiet"
          subtitle="EXEC via EVS, EXEC_QUIET via CFDP"
          techniques={[
            "Load backdoor_commands.zip in Holodeck Ready Room",
            "NOOP heartbeat, then EXEC or EXEC_QUIET",
            "EXEC: read CFE_EVS_PACKET MESSAGE via Data Extractor",
            "EXEC_QUIET: write a file, pull it with CFDP download",
          ]}
          advantages={[
            "Find your output by the BACKDOOR> identifier",
            "EXEC_QUIET skips EVS and the 110-char cap",
            "MITRE ATT&CK T1059 execution, T1070 evasion",
          ]}
          limits={[
            "EVS MESSAGE is capped at 110 characters",
            "Packet Viewer refreshes EVS too fast to read by eye",
            "Leaving a running backdoor behind is not cleanup",
          ]}
          labs={["Lab 9, using the backdoor"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Upload, CFDP up, start the app, load its commands, EXEC or EXEC_QUIET, then collect on a
        later pass.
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
