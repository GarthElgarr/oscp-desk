import assert from "node:assert/strict";
import test from "node:test";
import {
  addShotMeta,
  addStep,
  blankReport,
  figureCaption,
  figureMap,
  flagRows,
  hostShotList,
  hostStarted,
  hostTemplate,
  httpUrl,
  migrateReport,
  moveBlock,
  moveBlockToStep,
  moveHost,
  moveShotBlock,
  moveShots,
  moveStep,
  moveStepToPhase,
  parseReport,
  phaseHasContent,
  privescPlaceholder,
  removeHost,
  removeShotMeta,
  removeStep,
  reportFigures,
  stepBlocks,
  reportGaps,
  reportReferences,
  stepsForExport,
  updateShotCaption,
  withPhaseSteps,
  withStepBlocks,
} from "./report-model.ts";

test("an older saved host keeps its text and its proof screenshots", () => {
  const legacy = {
    name: "A. Student",
    osid: "OS-11111",
    intro: "custom intro",
    hosts: [
      {
        id: "standalone-1",
        kind: "standalone",
        hostname: "WEB",
        ip: "10.10.10.7",
        os: "Linux",
        access: "full",
        accessSet: true,
        localFlag: "loc",
        proofFlag: "prf",
        enumeration: "nmap -sC -sV",
        foothold: "python exploit.py",
        privesc: "sudo -l then vim",
        fix: "remove sudo",
        vulnName: "Widget 1.0",
        vulnExplanation: "command injection",
        severity: "high",
        exploitUrl: "https://example.test/1",
        exploitCode: "print(1)",
        exploitChanges: "set the ip",
        shots: [{ id: "shot-old", caption: "proof.txt as root" }],
      },
    ],
  };
  const report = migrateReport(legacy);
  assert.ok(report);
  const host = report.hosts[0];
  assert.equal(host.enumeration, "nmap -sC -sV");
  assert.equal(host.foothold, "python exploit.py");
  assert.equal(host.privesc, "sudo -l then vim");
  assert.equal(host.fix, "remove sudo");
  assert.equal(host.vulnName, "Widget 1.0");
  assert.equal(host.exploitCode, "print(1)");
  assert.deepEqual(host.shots, [{ id: "shot-old", caption: "proof.txt as root" }]);
  assert.deepEqual(host.enumerationSteps, []);
  assert.deepEqual(host.footholdSteps, []);
  assert.deepEqual(host.privescSteps, []);
  assert.equal(report.intro, "custom intro");
  assert.equal(report.name, "A. Student");
  const again = parseReport(JSON.stringify(legacy));
  assert.deepEqual(again?.hosts[0].shots, host.shots);
  assert.deepEqual(again?.hosts[0].enumerationSteps, []);
  assert.equal(
    hostShotList(host)
      .map((shot) => shot.id)
      .join(),
    "shot-old",
  );
});

test("steps round-trip, and a broken step row is dropped without dropping the host", () => {
  const report = blankReport();
  report.hosts[0].enumerationSteps = [
    { id: "s1", text: "one", shots: [{ id: "a", caption: "A" }] },
  ];
  const saved = parseReport(JSON.stringify(report));
  assert.equal(saved?.hosts[0].enumerationSteps[0].text, "one");
  assert.deepEqual(saved?.hosts[0].enumerationSteps[0].shots, [{ id: "a", caption: "A" }]);
  assert.deepEqual(
    saved?.hosts[0].enumerationSteps[0].blocks?.map((block) => block.kind),
    ["text", "shot"],
  );
  assert.deepEqual(saved?.hosts[0].shots, []);

  const messy = migrateReport({
    hosts: [
      {
        id: "standalone-1",
        kind: "standalone",
        enumeration: "kept",
        shots: [{ id: "keep", caption: "kept shot" }, { id: 1, caption: "no" }, null],
        enumerationSteps: [
          { id: "s1", text: "first", shots: [{ id: "a", caption: "cap" }] },
          { id: "s1", text: "second", shots: [{ id: "b", caption: "bee" }] },
          { id: "", text: "drop" },
          null,
          { text: "no id" },
          { id: "s3", text: 4, shots: "nope" },
          "nope",
        ],
        footholdSteps: "not-an-array",
      },
    ],
  });
  assert.ok(messy);
  assert.equal(messy.hosts[0].enumeration, "kept");
  assert.deepEqual(messy.hosts[0].shots, [{ id: "keep", caption: "kept shot" }]);
  assert.deepEqual(
    messy.hosts[0].enumerationSteps.map((step) => ({
      id: step.id,
      text: step.text,
      shots: step.shots,
    })),
    [
      { id: "s1", text: "first", shots: [{ id: "a", caption: "cap" }] },
      { id: "s1-2", text: "second", shots: [{ id: "b", caption: "bee" }] },
      { id: "s3", text: "", shots: [] },
    ],
  );
  assert.deepEqual(
    messy.hosts[0].enumerationSteps[0].blocks?.map((block) => block.kind),
    ["text", "shot"],
  );
  assert.deepEqual(messy.hosts[0].footholdSteps, []);
  assert.deepEqual(messy.hosts[0].privescSteps, []);
});

test("steps can be added, moved, and removed", () => {
  let steps = addStep([], "a");
  steps = addStep(steps, "b");
  steps = addStep(steps, "c");
  assert.deepEqual(
    steps.map((step) => step.id),
    ["a", "b", "c"],
  );
  assert.equal(steps[0].text, "");
  assert.deepEqual(steps[0].shots, []);
  assert.equal(moveStep(steps, "a", -1), steps);
  assert.equal(moveStep(steps, "c", 1), steps);
  assert.equal(moveStep(steps, "missing", 1), steps);
  steps = moveStep(steps, "c", -1);
  assert.deepEqual(
    steps.map((step) => step.id),
    ["a", "c", "b"],
  );
  steps = moveStep(steps, "a", 1);
  assert.deepEqual(
    steps.map((step) => step.id),
    ["c", "a", "b"],
  );
  assert.equal(removeStep(steps, "missing"), steps);
  steps = removeStep(steps, "a");
  assert.deepEqual(
    steps.map((step) => step.id),
    ["c", "b"],
  );
  assert.deepEqual(stepsForExport([{ id: "blank", text: "  ", shots: [] }]), []);
  assert.equal(
    stepsForExport([{ id: "shot-only", text: "", shots: [{ id: "s", caption: "" }] }]).length,
    1,
  );
});

test("a screenshot stays on its step, and a missing step keeps the file on the host", () => {
  const host = withPhaseSteps(hostTemplate("standalone", "h1"), "foothold", addStep([], "step-1"));
  const placed = addShotMeta(
    host,
    { where: "step", phase: "foothold", stepId: "step-1" },
    {
      id: "shot",
      caption: "",
    },
  );
  assert.equal(placed.footholdSteps[0].shots[0].id, "shot");
  assert.equal(placed.shots.length, 0);
  const captioned = updateShotCaption(placed, "shot", "id and the IP");
  assert.equal(captioned.footholdSteps[0].shots[0].caption, "id and the IP");
  assert.equal(removeShotMeta(captioned, "shot").footholdSteps[0].shots.length, 0);
  const orphan = addShotMeta(
    host,
    { where: "step", phase: "foothold", stepId: "gone" },
    {
      id: "orphan",
      caption: "kept",
    },
  );
  assert.deepEqual(orphan.shots, [{ id: "orphan", caption: "kept" }]);
  assert.deepEqual(
    hostShotList(placed).map((shot) => shot.id),
    ["shot"],
  );
});

test("step text and step screenshots count toward the host checks", () => {
  const quiet = blankReport();
  assert.equal(hostStarted(quiet.hosts[0]), false);
  quiet.hosts[0].privescSteps = [{ id: "p", text: "found a sudo", shots: [] }];
  assert.equal(hostStarted(quiet.hosts[0]), true);

  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.5";
  host.access = "full";
  host.accessSet = true;
  host.localFlag = "L";
  host.proofFlag = "P";
  host.vulnName = "Widget";
  host.enumerationSteps = [{ id: "e", text: "nmap -sV", shots: [] }];
  host.footholdSteps = [
    { id: "f", text: "ran the exploit", shots: [{ id: "shot-f", caption: "www-data" }] },
  ];
  host.privescSteps = [{ id: "p2", text: "sudo vim", shots: [] }];
  const gaps = reportGaps(report, new Set(["shot-f"])).map((gap) => gap.text);
  assert.equal(
    gaps.some((text) => text.includes("service enumeration is empty")),
    false,
  );
  assert.equal(
    gaps.some((text) => text.includes("initial access has no command")),
    false,
  );
  assert.equal(
    gaps.some((text) => text.includes("privilege escalation is empty")),
    false,
  );
  assert.equal(
    gaps.some((text) => text.includes("no screenshot")),
    false,
  );
  assert.equal(
    gaps.some((text) => text.includes("file is missing")),
    false,
  );

  host.footholdSteps = [{ id: "f", text: "", shots: [{ id: "only-shot", caption: "frame" }] }];
  const commandGaps = reportGaps(report, new Set()).map((gap) => gap.text);
  assert.ok(commandGaps.some((text) => text.includes("initial access has no command")));
  assert.equal(
    commandGaps.some((text) => text.includes("no screenshot")),
    false,
  );
  assert.ok(commandGaps.some((text) => text.includes("screenshot file is missing (frame)")));
});

test("blocks move, code and links round-trip, and only http links are kept", () => {
  const blocks = [
    { id: "t", kind: "text" as const, text: "first" },
    { id: "c", kind: "code" as const, label: "p.py", language: "python", code: "print(1)" },
    { id: "s", kind: "shot" as const, shotId: "shot-a", caption: "id" },
  ];
  assert.equal(moveBlock(blocks, "t", -1), blocks);
  assert.deepEqual(
    moveBlock(blocks, "s", -1).map((block) => block.id),
    ["t", "s", "c"],
  );
  assert.equal(httpUrl("javascript:alert(1)"), null);
  assert.equal(httpUrl("https://user:pass@example.com/a"), null);
  assert.equal(
    httpUrl("https://gtfobins.github.io/gtfobins/sudo/"),
    "https://gtfobins.github.io/gtfobins/sudo/",
  );

  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.9";
  host.hostname = "WEB";
  host.privescSteps = [
    withStepBlocks({ id: "p", text: "", shots: [] }, [
      { id: "t", kind: "text", text: "sudo -l" },
      { id: "c", kind: "code", label: "vim", language: "bash", code: "!/bin/sh <script>" },
      { id: "bad", kind: "link", title: "<img>", url: "javascript:alert(1)" },
      {
        id: "l",
        kind: "link",
        title: "GTFOBins",
        url: "https://gtfobins.github.io/gtfobins/sudo/",
      },
    ]),
  ];
  const saved = parseReport(JSON.stringify(report));
  const step = saved?.hosts[0].privescSteps[0];
  assert.equal(step?.blocks?.[1].kind, "code");
  if (step?.blocks?.[1].kind === "code") assert.equal(step.blocks[1].code, "!/bin/sh <script>");
  assert.equal(step?.text, "sudo -l");
  assert.equal(phaseHasContent(host.privesc, host.privescSteps), true);
  assert.equal(privescPlaceholder(host), "");
  host.access = "local";
  host.accessSet = true;
  assert.equal(privescPlaceholder(host), "");
  host.privescSteps = [];
  assert.equal(privescPlaceholder(host), "Privilege escalation was not reached.");
  const refs = reportReferences(saved ?? report);
  assert.deepEqual(refs, [
    { host: "WEB", title: "GTFOBins", url: "https://gtfobins.github.io/gtfobins/sudo/" },
  ]);
});

test("proof screenshots move up and down and stop at the ends", () => {
  let shots = [
    { id: "a", caption: "first" },
    { id: "b", caption: "second" },
    { id: "c", caption: "third" },
  ];
  assert.equal(moveShots(shots, "a", -1), shots);
  assert.equal(moveShots(shots, "c", 1), shots);
  assert.equal(moveShots(shots, "missing", 1), shots);
  shots = moveShots(shots, "c", -1);
  assert.deepEqual(
    shots.map((shot) => shot.id),
    ["a", "c", "b"],
  );
  shots = moveShots(shots, "a", 1);
  assert.deepEqual(
    shots.map((shot) => shot.id),
    ["c", "a", "b"],
  );
  const host = hostTemplate("standalone", "h");
  host.ip = "192.0.2.20";
  host.shots = shots;
  const report = blankReport();
  report.hosts = [host];
  const saved = parseReport(JSON.stringify(report));
  assert.deepEqual(
    saved?.hosts[0].shots.map((shot) => shot.id),
    ["c", "a", "b"],
  );
});

test("a step screenshot moves among the other screenshots in that step", () => {
  const blocks = [
    { id: "t1", kind: "text" as const, text: "before" },
    { id: "s1", kind: "shot" as const, shotId: "a", caption: "alpha" },
    { id: "t2", kind: "text" as const, text: "between" },
    { id: "s2", kind: "shot" as const, shotId: "b", caption: "beta" },
  ];
  assert.equal(moveShotBlock(blocks, "a", -1), blocks);
  assert.equal(moveShotBlock(blocks, "b", 1), blocks);
  assert.equal(moveShotBlock(blocks, "missing", -1), blocks);
  const moved = moveShotBlock(blocks, "b", -1);
  assert.deepEqual(
    moved.map((block) => (block.kind === "shot" ? block.shotId : block.kind)),
    ["text", "b", "text", "a"],
  );
  assert.equal(moved[0].kind === "text" ? moved[0].text : "", "before");
  assert.equal(moved[2].kind === "text" ? moved[2].text : "", "between");
});

test("figure numbers follow export order and change when a shot or host moves", () => {
  const report = blankReport();
  const first = report.hosts[0];
  const second = report.hosts[1];
  first.ip = "192.0.2.1";
  first.hostname = "ONE";
  first.enumerationSteps = [
    withStepBlocks({ id: "e", text: "", shots: [] }, [
      { id: "t", kind: "text", text: "scan" },
      { id: "sa", kind: "shot", shotId: "step-a", caption: "alpha shot" },
      { id: "sb", kind: "shot", shotId: "step-b", caption: "beta shot" },
    ]),
  ];
  first.shots = [{ id: "proof-a", caption: "proof alpha" }];
  second.ip = "192.0.2.2";
  second.hostname = "TWO";
  second.shots = [{ id: "proof-b", caption: "proof beta" }];
  assert.deepEqual(
    reportFigures(report).map((shot) => [shot.id, shot.figure, shot.caption]),
    [
      ["step-a", 1, "alpha shot"],
      ["step-b", 2, "beta shot"],
      ["proof-a", 3, "proof alpha"],
      ["proof-b", 4, "proof beta"],
    ],
  );
  assert.equal(figureCaption(3, "proof alpha"), "Figure 3 \u2014 proof alpha");
  first.enumerationSteps = [
    withStepBlocks(
      first.enumerationSteps[0],
      moveShotBlock(stepBlocks(first.enumerationSteps[0]), "step-b", -1),
    ),
  ];
  assert.equal(figureMap(report).get("step-b"), 1);
  assert.equal(figureMap(report).get("step-a"), 2);
  report.hosts = moveHost(report.hosts, second.id, -1);
  assert.equal(figureMap(report).get("proof-b"), 1);
  assert.equal(figureMap(report).get("step-b"), 2);
  assert.equal(figureMap(report).get("proof-a"), 4);
});

test("hosts move and remove inside their group, and complete is opt-in", () => {
  const report = blankReport();
  const stand = report.hosts.filter((host) => host.kind === "standalone").map((host) => host.id);
  assert.equal(moveHost(report.hosts, stand[0], -1), report.hosts);
  assert.equal(moveHost(report.hosts, stand[2], 1), report.hosts);
  const moved = moveHost(report.hosts, stand[2], -1);
  assert.deepEqual(
    moved.filter((host) => host.kind === "standalone").map((host) => host.id),
    [stand[0], stand[2], stand[1]],
  );
  assert.equal(removeHost(moved, "missing"), moved);
  const left = removeHost(moved, stand[1]);
  assert.equal(
    left.some((host) => host.id === stand[1]),
    false,
  );
  assert.equal(left.length, moved.length - 1);

  const legacy = migrateReport({
    hosts: [{ id: "standalone-1", kind: "standalone", ip: "192.0.2.8", hostname: "OLD" }],
  });
  assert.ok(legacy);
  assert.equal(legacy.hosts[0].complete, false);
  assert.equal(legacy.theme, "kerberos");
  assert.equal(legacy.logoId, "");
  const marked = migrateReport({
    theme: "ivory-formal",
    logoId: "logo-1",
    hosts: [{ id: "ad-9", kind: "ad", complete: true, hostname: "DC" }],
  });
  assert.ok(marked);
  assert.equal(marked.theme, "ivory-formal");
  assert.equal(marked.logoId, "logo-1");
  assert.equal(marked.hosts[0].complete, true);
  const unknown = migrateReport({
    theme: "not-a-theme",
    logoId: "  ",
    hosts: [{ id: "standalone-1", kind: "standalone", complete: "yes" }],
  });
  assert.equal(unknown?.theme, "kerberos");
  assert.equal(unknown?.logoId, "");
  assert.equal(unknown?.hosts[0].complete, false);
  const retired = migrateReport({
    theme: "blueprint",
    hosts: [{ id: "standalone-1", kind: "standalone" }],
  });
  assert.equal(retired?.theme, "kerberos");
});

test("the flags table follows host order and leaves empty proofs visible", () => {
  const report = blankReport();
  report.hosts[0].hostname = "ONE";
  report.hosts[0].ip = "10.1.1.1";
  report.hosts[0].localFlag = "local-one";
  report.hosts[0].proofFlag = "proof-one";
  report.hosts[3].hostname = "TWO";
  report.hosts[3].ip = "10.2.2.2";
  report.hosts[3].localFlag = "local-two";
  assert.deepEqual(flagRows(report), [
    {
      host: "ONE",
      ip: "10.1.1.1",
      type: "Standalone",
      local: "local-one",
      proof: "proof-one",
    },
    {
      host: "TWO",
      ip: "10.2.2.2",
      type: "Active Directory",
      local: "local-two",
      proof: "Not obtained",
    },
  ]);
});

function placedHost() {
  const host = hostTemplate("standalone", "host-1");
  host.hostname = "HOST01";
  host.enumerationSteps = [
    withStepBlocks({ id: "e1", text: "", shots: [] }, [
      { id: "t", kind: "text", text: "Scan note for example_user." },
      { id: "c", kind: "code", label: "note.sh", language: "bash", code: "id" },
    ]),
    withStepBlocks({ id: "e2", text: "", shots: [] }, [
      { id: "e2t", kind: "text", text: "Open port note." },
    ]),
  ];
  host.footholdSteps = [
    withStepBlocks({ id: "f1", text: "", shots: [] }, [
      { id: "ft", kind: "text", text: "Landed as example_user." },
      { id: "fl", kind: "link", title: "Public note", url: "https://example.com/note" },
      { id: "fs", kind: "shot", shotId: "shot-1", caption: "example_user on HOST01" },
    ]),
  ];
  host.privescSteps = [
    withStepBlocks({ id: "p1", text: "", shots: [] }, [
      { id: "pt", kind: "text", text: "Privilege check." },
    ]),
  ];
  return host;
}

function cloneHost(host: ReturnType<typeof placedHost>) {
  return JSON.parse(JSON.stringify(host)) as ReturnType<typeof placedHost>;
}

test("up and down walk every block kind through the step", () => {
  const original = [
    { id: "t", kind: "text" as const, text: "Scan note for example_user." },
    { id: "c", kind: "code" as const, label: "note.sh", language: "bash", code: "id" },
    { id: "l", kind: "link" as const, title: "Public note", url: "https://example.com/note" },
    { id: "s", kind: "shot" as const, shotId: "shot-1", caption: "example_user on HOST01" },
  ];
  assert.equal(moveBlock(original, "t", -1), original);
  assert.equal(moveBlock(original, "s", 1), original);
  assert.equal(moveBlock(original, "missing", -1), original);

  let blocks = moveBlock(original, "s", -1);
  blocks = moveBlock(blocks, "s", -1);
  blocks = moveBlock(blocks, "s", -1);
  assert.deepEqual(
    blocks.map((block) => block.id),
    ["s", "t", "c", "l"],
  );
  blocks = moveBlock(blocks, "c", 1);
  assert.deepEqual(
    blocks.map((block) => block.id),
    ["s", "t", "l", "c"],
  );
  blocks = moveBlock(blocks, "l", -1);
  blocks = moveBlock(blocks, "l", -1);
  assert.deepEqual(
    blocks.map((block) => block.id),
    ["l", "s", "t", "c"],
  );
  const link = blocks[0];
  const shot = blocks[1];
  const text = blocks[2];
  const code = blocks[3];
  assert.equal(link.kind === "link" && link.title, "Public note");
  assert.equal(link.kind === "link" && link.url, "https://example.com/note");
  assert.equal(shot.kind === "shot" && shot.shotId, "shot-1");
  assert.equal(shot.kind === "shot" && shot.caption, "example_user on HOST01");
  assert.equal(text.kind === "text" && text.text, "Scan note for example_user.");
  assert.equal(code.kind === "code" && code.label, "note.sh");
  assert.equal(code.kind === "code" && code.language, "bash");
  assert.equal(code.kind === "code" && code.code, "id");
  assert.equal(shot, original[3]);
  assert.equal(text, original[0]);
});

test("a block moves to another step or phase and the source host stays put", () => {
  const host = placedHost();
  const before = cloneHost(host);

  const samePhase = moveBlockToStep(host, { phase: "enumeration", stepId: "e1" }, "c", {
    phase: "enumeration",
    stepId: "e2",
  });
  assert.deepEqual(host, before);
  assert.notEqual(samePhase, host);
  assert.equal(samePhase.footholdSteps, host.footholdSteps);
  assert.equal(samePhase.privescSteps, host.privescSteps);
  assert.deepEqual(
    samePhase.enumerationSteps[0].blocks?.map((block) => block.id),
    ["t"],
  );
  assert.equal(samePhase.enumerationSteps[0].text, "Scan note for example_user.");
  assert.deepEqual(
    samePhase.enumerationSteps[1].blocks?.map((block) => block.id),
    ["e2t", "c"],
  );
  const movedCode = samePhase.enumerationSteps[1].blocks?.[1];
  assert.equal(movedCode?.kind, "code");
  if (movedCode?.kind === "code") {
    assert.equal(movedCode.label, "note.sh");
    assert.equal(movedCode.language, "bash");
    assert.equal(movedCode.code, "id");
  }
  assert.equal(movedCode, host.enumerationSteps[0].blocks?.[1]);

  const otherPhase = moveBlockToStep(host, { phase: "foothold", stepId: "f1" }, "fl", {
    phase: "privesc",
    stepId: "p1",
  });
  assert.deepEqual(host, before);
  assert.equal(otherPhase.enumerationSteps, host.enumerationSteps);
  assert.deepEqual(
    otherPhase.footholdSteps[0].blocks?.map((block) => block.id),
    ["ft", "fs"],
  );
  assert.deepEqual(
    otherPhase.privescSteps[0].blocks?.map((block) => block.id),
    ["pt", "fl"],
  );
  const movedLink = otherPhase.privescSteps[0].blocks?.[1];
  assert.equal(movedLink?.kind, "link");
  if (movedLink?.kind === "link") {
    assert.equal(movedLink.title, "Public note");
    assert.equal(movedLink.url, "https://example.com/note");
  }
  assert.deepEqual(otherPhase.footholdSteps[0].shots, [
    { id: "shot-1", caption: "example_user on HOST01" },
  ]);

  const created = moveBlockToStep(host, { phase: "foothold", stepId: "f1" }, "fs", {
    phase: "privesc",
    stepId: "fresh",
    create: true,
  });
  assert.deepEqual(host, before);
  assert.deepEqual(
    created.footholdSteps[0].blocks?.map((block) => block.id),
    ["ft", "fl"],
  );
  assert.deepEqual(created.footholdSteps[0].shots, []);
  assert.equal(created.privescSteps[0], host.privescSteps[0]);
  assert.equal(created.privescSteps[1].id, "fresh");
  assert.deepEqual(created.privescSteps[1].blocks, [
    { id: "fs", kind: "shot", shotId: "shot-1", caption: "example_user on HOST01" },
  ]);
  assert.deepEqual(created.privescSteps[1].shots, [
    { id: "shot-1", caption: "example_user on HOST01" },
  ]);

  const emptied = moveBlockToStep(
    withPhaseSteps(hostTemplate("standalone", "solo"), "enumeration", [
      withStepBlocks({ id: "only", text: "", shots: [] }, [
        { id: "solo", kind: "text", text: "Only block." },
      ]),
    ]),
    { phase: "enumeration", stepId: "only" },
    "solo",
    { phase: "foothold", stepId: "landed", create: true },
  );
  assert.equal(emptied.enumerationSteps.length, 1);
  assert.deepEqual(emptied.enumerationSteps[0].blocks, []);
  assert.equal(emptied.enumerationSteps[0].text, "");
  assert.equal(emptied.footholdSteps[0].blocks?.[0].kind, "text");

  assert.equal(
    moveBlockToStep(host, { phase: "enumeration", stepId: "e1" }, "c", {
      phase: "enumeration",
      stepId: "e1",
    }),
    host,
  );
  assert.equal(
    moveBlockToStep(host, { phase: "enumeration", stepId: "e1" }, "missing", {
      phase: "foothold",
      stepId: "f1",
    }),
    host,
  );
  assert.equal(
    moveBlockToStep(host, { phase: "enumeration", stepId: "gone" }, "t", {
      phase: "foothold",
      stepId: "f1",
    }),
    host,
  );
  assert.equal(
    moveBlockToStep(host, { phase: "foothold", stepId: "f1" }, "fs", {
      phase: "privesc",
      stepId: "missing",
    }),
    host,
  );

  const crowded = placedHost();
  crowded.enumerationSteps[1] = withStepBlocks({ id: "e2", text: "", shots: [] }, [
    { id: "t", kind: "text", text: "Different note." },
  ]);
  const clash = moveBlockToStep(crowded, { phase: "enumeration", stepId: "e1" }, "t", {
    phase: "enumeration",
    stepId: "e2",
  });
  assert.equal(clash.enumerationSteps[1].blocks?.[0].id, "t");
  assert.equal(
    clash.enumerationSteps[1].blocks?.[0].kind === "text" &&
      clash.enumerationSteps[1].blocks[0].text,
    "Different note.",
  );
  const renamed = clash.enumerationSteps[1].blocks?.[1];
  assert.equal(renamed?.id, "t-2");
  assert.equal(renamed?.kind === "text" && renamed.text, "Scan note for example_user.");
  assert.equal(crowded.enumerationSteps[0].blocks?.[0].id, "t");

  const forced = moveBlockToStep(host, { phase: "foothold", stepId: "f1" }, "fs", {
    phase: "privesc",
    stepId: "p1",
    create: true,
  });
  assert.equal(forced.privescSteps[0].id, "p1");
  assert.equal(forced.privescSteps[1].id, "p1-2");
  assert.equal(forced.privescSteps[1].blocks?.[0].kind, "shot");
  if (forced.privescSteps[1].blocks?.[0].kind === "shot") {
    assert.equal(forced.privescSteps[1].blocks[0].shotId, "shot-1");
    assert.equal(forced.privescSteps[1].blocks[0].caption, "example_user on HOST01");
  }
});

test("a whole step moves to another phase without rewriting its blocks", () => {
  const host = placedHost();
  const before = cloneHost(host);
  const moved = moveStepToPhase(host, "foothold", "f1", "privesc");
  assert.deepEqual(host, before);
  assert.notEqual(moved, host);
  assert.equal(moved.enumerationSteps, host.enumerationSteps);
  assert.deepEqual(moved.footholdSteps, []);
  assert.equal(moved.privescSteps[0], host.privescSteps[0]);
  assert.equal(moved.privescSteps[1], host.footholdSteps[0]);
  assert.deepEqual(
    stepBlocks(moved.privescSteps[1]).map((block) => block.kind),
    ["text", "link", "shot"],
  );
  assert.equal(moved.privescSteps[1].text, "Landed as example_user.");
  assert.deepEqual(moved.privescSteps[1].shots, [
    { id: "shot-1", caption: "example_user on HOST01" },
  ]);
  const code = stepBlocks(moved.enumerationSteps[0])[1];
  assert.equal(code.kind === "code" && code.code, "id");

  assert.equal(moveStepToPhase(host, "foothold", "f1", "foothold"), host);
  assert.equal(moveStepToPhase(host, "foothold", "missing", "privesc"), host);

  const clash = moveStepToPhase(
    {
      ...host,
      privescSteps: [
        host.privescSteps[0],
        withStepBlocks({ id: "f1", text: "", shots: [] }, [
          { id: "already", kind: "text", text: "Already here." },
        ]),
      ],
    },
    "foothold",
    "f1",
    "privesc",
  );
  assert.deepEqual(
    clash.privescSteps.map((step) => step.id),
    ["p1", "f1", "f1-2"],
  );
  assert.equal(clash.privescSteps[2].blocks?.[0].id, "ft");
  assert.equal(clash.footholdSteps.length, 0);
  assert.equal(host.footholdSteps[0].id, "f1");
});
