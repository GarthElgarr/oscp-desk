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
  "sat-int-root",
  "sat-int-iptables",
  "sat-int-listen",
  "sat-int-edit",
  "sat-int-cleanup",
  "sat-cloak-goal",
  "sat-cloak-toggle",
  "sat-cloak-redirect",
  "sat-cloak-loop",
  "sat-cloak-cleanup",
  "sat-bd-plan",
  "sat-bd-ftp",
  "sat-bd-cfdp",
  "sat-bd-activate",
  "sat-bd-load",
  "sat-bd-exec",
  "sat-bd-quiet",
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
  "sat-int-root": "Command Interception",
  "sat-int-iptables": "Command Interception",
  "sat-int-listen": "Command Interception",
  "sat-int-edit": "Command Interception",
  "sat-int-cleanup": "Command Interception",
  "sat-cloak-goal": "Cloaking Device",
  "sat-cloak-toggle": "Cloaking Device",
  "sat-cloak-redirect": "Cloaking Device",
  "sat-cloak-loop": "Cloaking Device",
  "sat-cloak-cleanup": "Cloaking Device",
  "sat-bd-plan": "Backdoor",
  "sat-bd-ftp": "Backdoor",
  "sat-bd-cfdp": "Backdoor",
  "sat-bd-activate": "Backdoor",
  "sat-bd-load": "Backdoor",
  "sat-bd-exec": "Backdoor",
  "sat-bd-quiet": "Backdoor",
};

const LEAKS = [
  "10.10.20.10",
  "10.10.10.10",
  "10.10.20.20",
  "cosmos.groundstation.earth",
  "192.168.",
  "holodeck_commands.zip",
  "OPENC3_ROOT_PASSWORD=",
  "127.0.0.1",
  "localhost:",
  "5012",
  "MoonLighter",
  "R6dduYerdbMhYvge_FXVo_4yWx2vYyMaNiEW",
];

function card(id: (typeof ORDER)[number]) {
  const item = SAT_TECHNIQUES.find((entry) => entry.id === id);
  assert.ok(item, id);
  return item;
}

test("satellite sections are present and in order", () => {
  assert.deepEqual(
    [...SAT_SECTIONS],
    ["Stack", "Flying", "Tasking", "Rogue GS", "IOCs", "Hacking GS", "Command Interception", "Cloaking Device", "Backdoor"],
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

  const intRoot = card("sat-int-root");
  assert.match(intRoot.cmd, /ssh root@<groundstation-host>/);
  assert.match(intRoot.cmd, /OPENC3_ROOT_PASSWORD/);
  assert.match(intRoot.look, /T1078/);

  const intTables = card("sat-int-iptables");
  assert.match(intTables.cmd, /iptables -t nat -A OUTPUT/);
  assert.match(intTables.cmd, /iptables -t nat -A PREROUTING/);
  assert.match(intTables.cmd, /<sat-ip>/);
  assert.match(intTables.cmd, /<attacker-ip>/);
  assert.match(intTables.cmd, /<cmd-port>/);
  assert.match(intTables.look, /T0830/);

  const intListen = card("sat-int-listen");
  assert.match(intListen.cmd, /ss -unl \| grep <cmd-port>/);

  const intEdit = card("sat-int-edit");
  assert.match(intEdit.cmd, /REACTION_WHEEL/);
  assert.match(intEdit.cmd, /RW_SET_TORQUE_CC/);
  assert.match(intEdit.look, /T1562\.003/);
  assert.match(intEdit.look, /IA-0007\.02/);

  const intCleanup = card("sat-int-cleanup");
  assert.match(intCleanup.cmd, /iptables -t nat -D OUTPUT/);
  assert.match(intCleanup.look, /T1070/);

  const cloakGoal = card("sat-cloak-goal");
  assert.match(cloakGoal.look, /DE-0002/);
  assert.match(cloakGoal.look, /EXF-0003\.02/);

  const cloakToggle = card("sat-cloak-toggle");
  assert.match(cloakToggle.cmd, /Cloaking Device/);

  const cloakRedirect = card("sat-cloak-redirect");
  assert.match(cloakRedirect.cmd, /TO_DEBUG_ENABLE_OUTPUT_CC/);
  assert.match(cloakRedirect.cmd, /<attacker-ip>/);

  const cloakLoop = card("sat-cloak-loop");
  assert.match(cloakLoop.look, /IA-0007\.02/);

  const cloakCleanup = card("sat-cloak-cleanup");
  assert.match(cloakCleanup.cmd, /<groundstation-ip>/);
  assert.match(cloakCleanup.cmd, /TO_DEBUG_ENABLE_OUTPUT_CC/);

  const bdPlan = card("sat-bd-plan");
  assert.equal(bdPlan.section, "Backdoor");
  assert.match(bdPlan.look, /window|pass/i);
  assert.match(bdPlan.look, /Persistence/i);

  const bdFtp = card("sat-bd-ftp");
  assert.match(bdFtp.cmd, /ftp <groundstation-host>/);
  assert.match(bdFtp.cmd, /put backdoor\.so/);
  assert.match(bdFtp.cmd, /UPLINK/);
  assert.match(bdFtp.look, /T1105/);

  const bdCfdp = card("sat-bd-cfdp");
  assert.match(bdCfdp.cmd, /UPLOAD_TO_SATELLITE_CC/);
  assert.match(bdCfdp.cmd, /\/cf\/backdoor\.so/);
  assert.match(bdCfdp.cmd, /DOWNLINK_FILE_PKT/);
  assert.match(bdCfdp.cmd, /DIRECTION/);

  const bdActivate = card("sat-bd-activate");
  assert.match(bdActivate.cmd, /CFE_ES_START_APP/);
  assert.match(bdActivate.cmd, /BACKDOOR_AppMain/);
  assert.match(bdActivate.cmd, /\/cf\/backdoor\.so/);

  const bdLoad = card("sat-bd-load");
  assert.match(bdLoad.cmd, /backdoor_commands\.zip/);
  assert.match(bdLoad.cmd, /NOOP/);
  assert.match(bdLoad.look, /Ready Room/);

  const bdExec = card("sat-bd-exec");
  assert.match(bdExec.cmd, /CFE_EVS_PACKET/);
  assert.match(bdExec.cmd, /Data Extractor/);
  assert.match(bdExec.cmd, /BACKDOOR>/);
  assert.match(bdExec.look, /110/);
  assert.match(bdExec.look, /T1059/);

  const bdQuiet = card("sat-bd-quiet");
  assert.match(bdQuiet.cmd, /DOWNLOAD_FROM_SATELLITE_CC/);
  assert.match(bdQuiet.cmd, /DOWNLINK/);
  assert.match(bdQuiet.look, /T1070/);
  assert.match(bdQuiet.look, /EXF-0003/);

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
    readFileSync(new URL("../components/sat-intercept.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-cloak.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../components/sat-backdoor.tsx", import.meta.url), "utf8"),
  ];
  const blob = parts.join("\n");
  for (const literal of LEAKS) assert.equal(blob.includes(literal), false, literal);
  assert.equal(/password\s*[:=]\s*['"][^'"]+['"]/i.test(blob), false);

  const desk = readFileSync(new URL("../components/satellite-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /SatStack/);
  assert.match(desk, /SatFlying/);
  assert.match(desk, /SatThreat/);
  assert.match(desk, /SatIocs/);
  assert.match(desk, /SatIntercept/);
  assert.match(desk, /SatCloak/);
  assert.match(desk, /SatBackdoor/);
  assert.match(desk, /section === "Stack" \|\| section === "All" \? <SatStack \/>/);
  assert.match(desk, /section === "Flying" \|\| section === "All" \? <SatFlying \/>/);
  assert.match(desk, /section === "Tasking" \|\| section === "All" \? <SatThreat \/>/);
  assert.match(desk, /section === "IOCs" \|\| section === "All" \? <SatIocs \/>/);
  assert.match(desk, /section === "Command Interception" \|\| section === "All" \? <SatIntercept \/>/);
  assert.match(desk, /section === "Cloaking Device" \|\| section === "All" \? <SatCloak \/>/);
  assert.match(desk, /section === "Backdoor" \|\| section === "All" \? <SatBackdoor \/>/);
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

  const intercept = readFileSync(new URL("../components/sat-intercept.tsx", import.meta.url), "utf8");
  assert.match(intercept, /IPTables redirect/);
  assert.match(intercept, /Holodeck interceptor/);
  assert.match(intercept, /T1562\.003/);

  const cloak = readFileSync(new URL("../components/sat-cloak.tsx", import.meta.url), "utf8");
  assert.match(cloak, /Cloaking device/);
  assert.match(cloak, /DE-0002/);
  assert.match(cloak, /TO_DEBUG_ENABLE_OUTPUT_CC/);

  const backdoor = readFileSync(new URL("../components/sat-backdoor.tsx", import.meta.url), "utf8");
  assert.match(backdoor, /Backdoor/);
  assert.match(backdoor, /CFE_ES_START_APP/);
  assert.match(backdoor, /BACKDOOR>/);

  const home = readFileSync(new URL("../components/method-desk.tsx", import.meta.url), "utf8");
  assert.match(home, /function satHref\(\)/);
  assert.match(home, /\/satellite/);
  assert.match(home, /Kerberos Satellite Desk/);
});
