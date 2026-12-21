import assert from "node:assert/strict";
import test from "node:test";
import {
  activeCommand,
  activeStep,
  addCustomTunnelStep,
  addTunnelStep,
  COMMAND_EDITS_KEY,
  createTunnelStepId,
  emptyCommandEdits,
  exportCommandEdits,
  getCommandEdits,
  importCommandEdits,
  installCommandEditStorage,
  isCommandSaved,
  parseCommandEdits,
  reloadCommandEdits,
  removeTunnelStep,
  resetAllCommandEdits,
  resetOverride,
  resetTunnelToFactory,
  saveCommandOverride,
  saveOverride,
  serialiseCommandEdits,
  tunnelStepKey,
  updateTunnelStep,
} from "./command-edits.ts";

const FACTORY = {
  command: "chisel server -p 8000 --reverse",
  title: "On Kali, start the listener and leave that window open",
  notes: "Leave the window open.",
  side: "Kali",
};

test("a saved command replaces the factory command until reset", () => {
  const key = tunnelStepKey("linux", "chisel-listen");
  const saved = saveOverride(
    emptyCommandEdits(),
    key,
    { ...FACTORY, command: "chisel server -p 8000 --reverse\n# wait for the session" },
    FACTORY,
  );
  assert.equal(saved.error, null);
  assert.equal(
    activeCommand(saved.doc, key, FACTORY.command),
    "chisel server -p 8000 --reverse\n# wait for the session",
  );
  assert.equal(isCommandSaved(saved.doc, key), true);
  const cleared = resetOverride(saved.doc, key);
  assert.equal(activeCommand(cleared, key, FACTORY.command), FACTORY.command);
  assert.equal(isCommandSaved(cleared, key), false);
});

test("saving the factory command clears the override, and a title edit keeps the live command", () => {
  const key = "builder:udp:all";
  const same = saveOverride(emptyCommandEdits(), key, { command: "udp-proto-scanner -p all 192.0.2.10" }, { command: "udp-proto-scanner -p all 192.0.2.10" });
  assert.equal(same.error, null);
  assert.equal(isCommandSaved(same.doc, key), false);

  const titled = saveOverride(emptyCommandEdits(), tunnelStepKey("linux", "chisel-listen"), { ...FACTORY, title: "Listener" }, FACTORY);
  assert.equal(titled.error, null);
  const live = activeStep(titled.doc, tunnelStepKey("linux", "chisel-listen"), {
    ...FACTORY,
    command: "chisel server -p 9000 --reverse",
  });
  assert.equal(live.title, "Listener");
  assert.equal(live.command, "chisel server -p 9000 --reverse");
  assert.equal(live.saved, true);
});

test("an empty command is refused", () => {
  const result = saveOverride(emptyCommandEdits(), "builder:wfuzz:dir", { command: "   " }, { command: "wfuzz" });
  assert.equal(result.error, "The command cannot be empty.");
  assert.equal(isCommandSaved(result.doc, "builder:wfuzz:dir"), false);
});

test("custom tunnel steps can be added, edited, and removed", () => {
  const id = createTunnelStepId(1_700_000_000_000, 0.5);
  const added = addTunnelStep(
    emptyCommandEdits(),
    {
      title: "Check the route",
      side: "Kali",
      notes: "The route has to exist before the scan.",
      command: "ip route",
      tool: "ligolo",
    },
    id,
  );
  assert.equal(added.error, null);
  assert.equal(added.doc.tunnelSteps.length, 1);
  assert.equal(added.doc.tunnelSteps[0].command, "ip route");
  assert.equal(added.doc.tunnelSteps[0].tool, "ligolo");

  const edited = updateTunnelStep(added.doc, id, {
    title: "Check the route",
    side: "Pivot",
    notes: "",
    command: "ip route show",
  });
  assert.equal(edited.error, null);
  assert.equal(edited.doc.tunnelSteps[0].side, "Pivot");
  assert.equal(edited.doc.tunnelSteps[0].command, "ip route show");
  assert.equal(edited.doc.tunnelSteps[0].tool, "ligolo");

  const removed = removeTunnelStep(edited.doc, id);
  assert.equal(removed.tunnelSteps.length, 0);
  assert.equal(removed.version, 1);
  assert.equal(removed.overrides, edited.doc.overrides);
  assert.equal(removeTunnelStep(removed, id), removed);
});

test("a custom step needs a title and a command", () => {
  const id = "cstep01";
  const missingTitle = addTunnelStep(emptyCommandEdits(), { title: " ", side: "Kali", notes: "", command: "id", tool: "chisel" }, id);
  assert.equal(missingTitle.error, "The title cannot be empty.");
  const missingCommand = addTunnelStep(emptyCommandEdits(), { title: "Who", side: "Pivot", notes: "", command: "\n", tool: "chisel" }, id);
  assert.equal(missingCommand.error, "The command cannot be empty.");
});

test("resetting the tunnel restores factory steps and drops custom steps", () => {
  const key = tunnelStepKey("windows", "chisel-serve");
  let doc = saveOverride(
    emptyCommandEdits(),
    key,
    { command: "python3 -m http.server 8080", title: "Serve", notes: "Serve the file.", side: "Kali" },
    { command: "python3 -m http.server 80", title: "Serve", notes: "Serve the file.", side: "Kali" },
  ).doc;
  doc = saveOverride(doc, "builder:hashcat:1000:wordlist", { command: "hashcat -m 1000 hashes.txt rockyou.txt" }, { command: "hashcat" }).doc;
  doc = addTunnelStep(doc, { title: "Extra", side: "Kali", notes: "", command: "ss -lnt", tool: "chisel" }, "cstep02").doc;
  const reset = resetTunnelToFactory(doc);
  assert.equal(isCommandSaved(reset, key), false);
  assert.equal(reset.tunnelSteps.length, 0);
  assert.equal(activeCommand(reset, "builder:hashcat:1000:wordlist", "hashcat"), "hashcat -m 1000 hashes.txt rockyou.txt");
});

test("export and import keep saved edits and drop a broken row", () => {
  const doc = addTunnelStep(
    saveOverride(emptyCommandEdits(), "ad:bh-all", { command: "bloodhound-python -u <user> -p <pass> -d <domain> -ns 192.0.2.10" }, { command: "" }).doc,
    { title: "Notes", side: "", notes: "Placeholder only.", command: "whoami", tool: "chisel" },
    "cnote01",
  ).doc;
  const raw = serialiseCommandEdits(doc);
  const parsed = parseCommandEdits(raw);
  assert.ok(parsed);
  assert.equal(parsed.overrides["ad:bh-all"]?.command?.includes("192.0.2.10"), true);
  assert.equal(parsed.tunnelSteps[0].side, "Kali");
  assert.equal(parseCommandEdits(""), null);
  assert.equal(parseCommandEdits("{}"), null);
  assert.equal(parseCommandEdits("[]"), null);
  const dirty = JSON.parse(raw) as { overrides: Record<string, unknown>; tunnelSteps: unknown[] };
  dirty.overrides["bad key"] = { command: "id" };
  dirty.overrides["snmp:commands"] = { command: "snmpwalk -v2c -c public 192.0.2.10\u0000" };
  dirty.tunnelSteps.push({ id: "nope", title: "x", command: "id" });
  dirty.tunnelSteps.push(null);
  const cleaned = parseCommandEdits(JSON.stringify(dirty));
  assert.ok(cleaned);
  assert.equal(cleaned.overrides["bad key"], undefined);
  assert.equal(cleaned.overrides["snmp:commands"]?.command, "snmpwalk -v2c -c public 192.0.2.10");
  assert.equal(cleaned.tunnelSteps.length, 1);
});

test("the list stops at 40 custom steps", () => {
  let doc = emptyCommandEdits();
  for (let n = 0; n < 40; n += 1) {
    const id = `c${n.toString(36).padStart(4, "0")}ok`;
    const next = addTunnelStep(doc, { title: `Step ${n}`, side: "Kali", notes: "", command: "true", tool: "" }, id);
    assert.equal(next.error, null);
    doc = next.doc;
  }
  const overflow = addTunnelStep(doc, { title: "One more", side: "Kali", notes: "", command: "true", tool: "" }, "coverflow");
  assert.equal(overflow.error, "The tunnel list already has 40 custom steps.");
  assert.equal(overflow.doc.tunnelSteps.length, 40);
});

test("saved edits persist in storage and import replaces them", () => {
  const data = new Map<string, string>();
  installCommandEditStorage({
    getItem(key) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  });
  try {
    assert.equal(saveCommandOverride("udp:tftp", { command: "udp-proto-scanner -p tftp 192.0.2.10" }, { command: "" }), null);
    assert.equal(data.has(COMMAND_EDITS_KEY), true);
    reloadCommandEdits();
    assert.equal(getCommandEdits().overrides["udp:tftp"]?.command, "udp-proto-scanner -p tftp 192.0.2.10");
    const exported = exportCommandEdits();
    assert.equal(saveCommandOverride("udp:tftp", { command: "udp-proto-scanner -p ntp 192.0.2.10" }, { command: "" }), null);
    assert.equal(importCommandEdits("not json"), null);
    assert.equal(getCommandEdits().overrides["udp:tftp"]?.command, "udp-proto-scanner -p ntp 192.0.2.10");
    const restored = importCommandEdits(exported);
    assert.ok(restored);
    assert.equal(getCommandEdits().overrides["udp:tftp"]?.command, "udp-proto-scanner -p tftp 192.0.2.10");
    assert.equal(
      addCustomTunnelStep({ title: "Route", side: "Kali", notes: "", command: "ip route", tool: "ligolo" }),
      null,
    );
    assert.equal(getCommandEdits().tunnelSteps.length, 1);
    resetAllCommandEdits();
    assert.deepEqual(getCommandEdits().overrides, {});
    assert.deepEqual(getCommandEdits().tunnelSteps, []);
    assert.equal(data.has(COMMAND_EDITS_KEY), false);
  } finally {
    installCommandEditStorage(null);
  }
});
