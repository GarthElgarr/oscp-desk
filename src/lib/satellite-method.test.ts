import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SAT_SECTIONS, SAT_TECHNIQUES } from "../data/pen300.ts";
import { SAT_WHY } from "../data/pen300-why.ts";

const FIELDS = ["id", "section", "title", "look", "cmd", "alive", "dead", "next"] as const;

const ORDER = [
  "sat-stack-ground",
  "sat-stack-flight",
  "sat-stack-adcs",
  "sat-stack-viz",
  "sat-stack-nos3",
  "sat-fly-builtins",
  "sat-fly-scary",
  "sat-fly-telem",
  "sat-fly-adcs",
  "sat-fly-star",
  "sat-fly-modes",
  "sat-fly-read",
  "sat-fly-manual",
  "sat-task-insider",
  "sat-task-window",
  "sat-task-spin",
  "sat-task-recover",
  "sat-rogue-net",
  "sat-rogue-defs",
  "sat-rogue-holodeck",
  "sat-rogue-tx",
  "sat-rogue-demo",
  "sat-ioc-what",
  "sat-ioc-live",
  "sat-ioc-text",
  "sat-ioc-decom",
  "sat-ioc-hk",
  "sat-ioc-satlog",
  "sat-gs-weak",
  "sat-gs-mitm",
  "sat-gs-cve",
  "sat-gs-scrub",
  "sat-gs-scan",
] as const;

const SECTION_OF: Record<(typeof ORDER)[number], (typeof SAT_SECTIONS)[number]> = {
  "sat-stack-ground": "Stack",
  "sat-stack-flight": "Stack",
  "sat-stack-adcs": "Stack",
  "sat-stack-viz": "Stack",
  "sat-stack-nos3": "Stack",
  "sat-fly-builtins": "Flying",
  "sat-fly-scary": "Flying",
  "sat-fly-telem": "Flying",
  "sat-fly-adcs": "Flying",
  "sat-fly-star": "Flying",
  "sat-fly-modes": "Flying",
  "sat-fly-read": "Flying",
  "sat-fly-manual": "Flying",
  "sat-task-insider": "Tasking",
  "sat-task-window": "Tasking",
  "sat-task-spin": "Tasking",
  "sat-task-recover": "Tasking",
  "sat-rogue-net": "Rogue GS",
  "sat-rogue-defs": "Rogue GS",
  "sat-rogue-holodeck": "Rogue GS",
  "sat-rogue-tx": "Rogue GS",
  "sat-rogue-demo": "Rogue GS",
  "sat-ioc-what": "IOCs",
  "sat-ioc-live": "IOCs",
  "sat-ioc-text": "IOCs",
  "sat-ioc-decom": "IOCs",
  "sat-ioc-hk": "IOCs",
  "sat-ioc-satlog": "IOCs",
  "sat-gs-weak": "Hacking GS",
  "sat-gs-mitm": "Hacking GS",
  "sat-gs-cve": "Hacking GS",
  "sat-gs-scrub": "Hacking GS",
  "sat-gs-scan": "Hacking GS",
};

const LEAKS = [
  "10.10.20.10",
  "cosmos.groundstation.earth",
  "192.168.",
  "holodeck_commands.zip",
  "OPENC3_ROOT_PASSWORD=",
  "127.0.0.1",
  "localhost:",
];

function card(id: (typeof ORDER)[number]) {
  const item = SAT_TECHNIQUES.find((entry) => entry.id === id);
  assert.ok(item, id);
  return item;
}

test("satellite sections are present and in order", () => {
  assert.deepEqual(
    [...SAT_SECTIONS],
    ["Stack", "Flying", "Tasking", "Rogue GS", "IOCs", "Hacking GS"],
  );
  assert.deepEqual(
    SAT_TECHNIQUES.map((item) => item.id),
    [...ORDER],
  );
  let last = -1;
  for (const item of SAT_TECHNIQUES) {
    const index = SAT_SECTIONS.indexOf(item.section as (typeof SAT_SECTIONS)[number]);
    assert.ok(index >= last, item.id);
    last = index;
    assert.equal(item.section, SECTION_OF[item.id as (typeof ORDER)[number]], item.id);
  }
  for (const name of SAT_SECTIONS) {
    assert.ok(
      SAT_TECHNIQUES.some((item) => item.section === name),
      name,
    );
  }
});

test("every satellite card has the technique fields and why coverage is 1:1", () => {
  const seen = new Set<string>();
  for (const item of SAT_TECHNIQUES) {
    assert.equal(seen.has(item.id), false, item.id);
    seen.add(item.id);
    for (const field of FIELDS) {
      assert.equal(typeof item[field], "string", `${item.id} ${field}`);
      assert.ok(item[field].trim().length > 0, `${item.id} ${field}`);
    }
    assert.ok(item.look.length > 80, item.id);
    const why = SAT_WHY[item.id];
    assert.equal(typeof why, "string", item.id);
    assert.ok(why.length > 80, item.id);
  }
  const whyIds = Object.keys(SAT_WHY);
  assert.deepEqual([...whyIds].sort(), [...ORDER].sort());
  assert.equal(whyIds.length, ORDER.length);
});

test("satellite cards keep the method and leak no lab literals", () => {
  const telem = card("sat-fly-telem");
  assert.match(telem.cmd, /TO_DEBUG_ENABLE_OUTPUT_CC/);
  assert.match(telem.cmd, /<groundstation-ip>/);
  assert.match(telem.look, /RX Bytes/);

  const scary = card("sat-fly-scary");
  assert.match(scary.cmd, /MM_PEEK/);
  assert.match(scary.cmd, /MM_POKE/);
  assert.match(scary.cmd, /CFE_ES_SHELL_CMD/);
  assert.match(scary.cmd, /CFE_ES_CLEAR_SYSLOG/);

  const star = card("sat-fly-star");
  assert.match(star.cmd, /ADCS_AD/);
  assert.match(star.cmd, /ST_VALID/);
  assert.match(star.look, /Sun/);

  const modes = card("sat-fly-modes");
  assert.match(modes.cmd, /ADCS_SET_MODE_CC/);
  assert.match(modes.cmd, /PASSIVE/);
  assert.match(modes.cmd, /BDOT_MODE/);
  assert.match(modes.cmd, /SUNSAFE_MODE/);
  assert.match(modes.cmd, /INERTIAL_MODE/);

  const manual = card("sat-fly-manual");
  assert.match(manual.cmd, /<torque>/);
  assert.match(manual.cmd, /<wheel>/);
  assert.match(manual.cmd, /<quat>/);
  assert.match(manual.cmd, /SUNSAFE_MODE/);
  assert.match(manual.cmd, /ADCS_INERTIAL_QUATERNION_CC/);

  const spin = card("sat-task-spin");
  assert.equal(spin.section, "Tasking");
  assert.match(spin.cmd, /RW_SET_TORQUE_CC/);
  assert.match(spin.cmd, /<wheel>/);
  assert.match(spin.cmd, /<torque>/);
  assert.match(spin.look, /dozens/i);

  const recover = card("sat-task-recover");
  assert.match(recover.cmd, /BDOT_MODE/);
  assert.match(recover.look, /several orbits/);

  const defs = card("sat-rogue-defs");
  assert.match(defs.cmd, /Show Ignored Packets/);
  assert.match(defs.cmd, /<cosmos-defs-zip>/);

  const holodeck = card("sat-rogue-holodeck");
  assert.match(holodeck.cmd, /<holodeck-url>/);
  assert.match(holodeck.cmd, /<cosmos-defs-zip>/);
  assert.match(holodeck.look, /Ready Room/);

  const tx = card("sat-rogue-tx");
  assert.match(tx.look, /Command TX/);
  assert.match(tx.look, /audit/);

  const demo = card("sat-rogue-demo");
  assert.match(demo.cmd, /ADCS_CMD/);
  assert.match(demo.cmd, /ADCS_SET_MODE_CC/);
  assert.match(demo.cmd, /ADCS_GNC/);

  const text = card("sat-ioc-text");
  assert.match(text.cmd, /<log-bucket-path>/);
  assert.match(text.look, /SIEM/);
  assert.match(text.cmd, /text_logs\/openc3_log_messages/);

  const cve = card("sat-gs-cve");
  assert.match(cve.look, /CVE-2025-28381/);
  assert.match(
    cve.cmd,
    /visionspace\.com\/openc3-cosmos-a-security-assessment-of-an-open-source-mission-framework/,
  );

  const scrub = card("sat-gs-scrub");
  assert.match(scrub.cmd, /run_script\.rb/);
  assert.match(scrub.cmd, /version-specific/);
  assert.match(scrub.cmd, /OPENC3_ROOT_PASSWORD/);
  assert.match(scrub.cmd, /printenv \| grep -i password/);
  assert.match(
    scrub.cmd,
    /github\.com\/OpenC3\/cosmos\/blob\/main\/openc3-cosmos-script-runner-api\/scripts\/run_script\.rb/,
  );
  assert.match(SAT_WHY["sat-gs-scrub"], /OPENC3_ROOT_PASSWORD/);
  assert.equal(scrub.cmd.includes("OPENC3_ROOT_PASSWORD="), false);

  const scan = card("sat-gs-scan");
  assert.match(scan.cmd, /nmap -Pn --top-ports=100 -sV -sT <groundstation-host>/);

  const parts = [
    ...SAT_TECHNIQUES.map((item) =>
      [
        item.section,
        item.title,
        item.look,
        item.cmd,
        item.alive,
        item.dead,
        item.next,
        SAT_WHY[item.id],
      ].join("\n"),
    ),
    readFileSync(new URL("../components/satellite-desk.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-stack.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-flying.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-threat.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-iocs.tsx", import.meta.url), "utf8"),
  ];
  const blob = parts.join("\n");
  for (const literal of LEAKS) assert.equal(blob.includes(literal), false, literal);
  assert.equal(/password\s*[:=]\s*['"][^'"]+['"]/i.test(blob), false);

  const desk = readFileSync(new URL("../components/satellite-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /SatStack/);
  assert.match(desk, /SatFlying/);
  assert.match(desk, /SatThreat/);
  assert.match(desk, /SatIocs/);
  assert.match(desk, /section === "Stack" \|\| section === "All" \? <SatStack \/>/);
  assert.match(desk, /section === "Flying" \|\| section === "All" \? <SatFlying \/>/);
  assert.match(desk, /section === "Tasking" \|\| section === "All" \? <SatThreat \/>/);
  assert.match(desk, /section === "IOCs" \|\| section === "All" \? <SatIocs \/>/);
  assert.match(desk, /WHAT IT DOES/);
  assert.match(desk, /PURSUE/);
  assert.match(desk, /STOP/);

  const flying = readFileSync(new URL("../components/sat-flying.tsx", import.meta.url), "utf8");
  assert.match(flying, /Operator commands/);
  assert.match(flying, /Attitude/);
  assert.match(flying, /ST_VALID|star tracker/i);

  const threat = readFileSync(new URL("../components/sat-threat.tsx", import.meta.url), "utf8");
  assert.match(threat, /Malicious tasking/);
  assert.match(threat, /Rogue ground station/);
  assert.match(threat, /CVE-2025-28381/);
  assert.match(threat, /OPENC3_ROOT_PASSWORD/);

  const home = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(home, /function satHref\(\)/);
  assert.match(home, /\/satellite/);
  assert.match(home, /Kerberos Satellite Desk/);
});
