import assert from "node:assert/strict";
import test from "node:test";
import {
  addShotMeta,
  addStep,
  blankReport,
  flagRows,
  hostShotList,
  hostStarted,
  hostTemplate,
  httpUrl,
  migrateReport,
  moveBlock,
  moveStep,
  parseReport,
  phaseHasContent,
  privescPlaceholder,
  removeShotMeta,
  removeStep,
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
  assert.equal(httpUrl("https://gtfobins.github.io/gtfobins/sudo/"), "https://gtfobins.github.io/gtfobins/sudo/");

  const report = blankReport();
  const host = report.hosts[0];
  host.ip = "10.10.10.9";
  host.hostname = "WEB";
  host.privescSteps = [
    withStepBlocks({ id: "p", text: "", shots: [] }, [
      { id: "t", kind: "text", text: "sudo -l" },
      { id: "c", kind: "code", label: "vim", language: "bash", code: "!/bin/sh <script>" },
      { id: "bad", kind: "link", title: "<img>", url: "javascript:alert(1)" },
      { id: "l", kind: "link", title: "GTFOBins", url: "https://gtfobins.github.io/gtfobins/sudo/" },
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
