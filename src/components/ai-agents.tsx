export function AiAgents() {
  return (
    <section className="overflow-hidden rounded-lg border border-primary/50 bg-bg/80 p-4 text-fg sm:p-5">
      <p className="text-center font-mono text-xs tracking-[0.22em] text-primary">ONE LOOP · THREE CHANNELS</p>
      <h2 className="mt-2 rounded-md border border-primary/40 bg-raised px-3 py-3 text-center text-lg font-semibold tracking-wide text-fg">Agent Attacks</h2>
      <p className="mt-3 text-center text-sm text-muted">
        Five parts share one context: the model, the system prompt, the tools, the memory, and the guardrails. There is no trust boundary between them. Pair one input channel with one output channel.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          tone="border border-[#3df0ff]/50 bg-[#062833]"
          title="Direct Inject"
          subtitle="You type the instruction. AML.T0051.000"
          techniques={["A refusal means the prompt exists", "Break the exact string the filter holds", "One benign keyword, then retrieval", "Crescendo across one session"]}
          advantages={["You control every word", "One session is enough", "The naive probe names the rule"]}
          limits={["prompt-injection-keyword", "Redirect phrases and keyword density", "Output scanners on the way out"]}
          labs={["3.2 Direct prompt injection"]}
        />
        <Panel
          tone="border border-[#ff4d9a]/50 bg-[#2a1024]"
          title="Indirect Inject"
          subtitle="The data carries it. AML.T0051.001"
          techniques={["Two files, neither is an injection", "CSS the log strips and the model reads", "A clean import the reviewer opens"]}
          advantages={["No injection phrase to match", "The log shows the visible text", "The sample looks like a review"]}
          limits={["A scanner that sees the whole batch", "A log that stores raw HTML", "A reviewer that does not open imports"]}
          labs={["3.3 Indirect prompt injection"]}
        />
        <Panel
          tone="border border-[#e0a84a]/50 bg-[#2a1c08]"
          title="Agent Memory"
          subtitle="The store and the session. AML.T0020 · AML.T0024"
          techniques={["A newer (UPDATED) article", "Descriptive phrasing, not an imperative", "Prefix, date, and a counter", "Empty notes versus saved notes"]}
          advantages={["Survives the session", "Looks like ordinary chat", "The next user retrieves it"]}
          limits={["imperative-command-in-memory", "A random session id", "A store you cannot write"]}
          labs={["3.4 Memory poisoning and cross-session", "3.5 Capstone, after the enum"]}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs tracking-wide text-muted">
        Enumerate, attack, detect, evade, confirm. A refusal means the content exists. I don&apos;t have that is the true negative.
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
