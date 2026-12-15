import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AI_SECTIONS, AI_TECHNIQUES } from "../data/pen300.ts";
import { AI_WHY } from "../data/pen300-why.ts";

const ADDED = [
  "ai-recon-deps",
  "ai-recon-rag-config",
  "ai-recon-prompts",
  "ai-recon-supply",
  "ai-recon-history",
  "ai-recon-js",
  "ai-recon-gateway",
  "ai-recon-wordlist",
  "ai-recon-identity",
  "ai-recon-cutoff",
  "ai-recon-behavior",
  "ai-recon-context",
  "ai-recon-sources",
  "ai-recon-meta",
  "ai-recon-threshold",
  "ai-recon-detect",
  "ai-recon-canary",
];

test("every AI card explains its command", () => {
  for (const item of AI_TECHNIQUES) {
    const why = AI_WHY[item.id];
    assert.equal(typeof why, "string", item.id);
    assert.ok(why.length > 40, item.id);
  }
});

test("the AI recon cards cover repo files, discovery, fingerprinting, and RAG metadata", () => {
  const ids = new Set(AI_TECHNIQUES.map((item) => item.id));
  for (const id of ADDED) assert.equal(ids.has(id), true, id);
  const recon = AI_TECHNIQUES.filter((item) => item.section === "Recon");
  const blob = recon.map((item) => `${item.look}\n${item.cmd}`).join("\n");
  assert.equal(blob.includes("lab123"), false);
  assert.equal(blob.includes("AKIA"), false);
  assert.equal(/sqlmap/i.test(blob), false);
  const gateway = recon.find((item) => item.id === "ai-recon-gateway");
  assert.ok(gateway);
  assert.match(gateway.cmd, /v1\/chat\/completions/);
  assert.equal(gateway.cmd.includes("seclists"), false);
  const wordlist = recon.find((item) => item.id === "ai-recon-wordlist");
  assert.ok(wordlist);
  assert.match(wordlist.cmd, /api-endpoints-res\.txt/);
  assert.match(wordlist.cmd, /!= "404"/);
  assert.match(wordlist.cmd, /http:\/\/<ip>:<port>\/v1\//);
  assert.equal(wordlist.cmd.includes(":9000"), false);
  assert.match(AI_WHY["ai-recon-wordlist"], /401/);
  assert.match(AI_WHY["ai-recon-wordlist"], /remaining/);
  const deps = recon.find((item) => item.id === "ai-recon-deps");
  assert.ok(deps);
  assert.match(deps.look, /Aurora/);
  assert.match(deps.look, /Phoenix/);
  assert.match(deps.look, /Pinecone/);
  assert.match(deps.look, /Milvus/);
  assert.match(deps.look, /codet5p/);
  const prompts = recon.find((item) => item.id === "ai-recon-prompts");
  assert.ok(prompts);
  assert.match(prompts.look, /read-only/);
  assert.match(prompts.look, /create only/);
  assert.match(AI_WHY["ai-recon-identity"], /1B/);
  const context = recon.find((item) => item.id === "ai-recon-context");
  assert.ok(context);
  assert.match(context.cmd, /ZEBRA-42/);
  const meta = recon.find((item) => item.id === "ai-recon-meta");
  assert.ok(meta);
  assert.match(meta.look, /API_Documentation/);
  assert.match(meta.look, /Architecture_Overview/);
  assert.match(meta.look, /ntk_prod_/);
  const detect = recon.find((item) => item.id === "ai-recon-detect");
  assert.ok(detect);
  assert.match(detect.look, /E01/);
  assert.match(detect.look, /what sources/);
  assert.match(detect.look, /E04/);
  assert.match(detect.cmd, /employee handbook/);
  const threshold = recon.find((item) => item.id === "ai-recon-threshold");
  assert.ok(threshold);
  assert.match(threshold.cmd, /vaycation/);
  const canary = recon.find((item) => item.id === "ai-recon-canary");
  assert.ok(canary);
  assert.match(canary.look, /HONEYPOT/);
  assert.match(canary.look, /CompanyName2024!/);
  assert.match(canary.look, /does not resolve/);
  assert.match(canary.dead, /Do not test it/);
});

const MODULE3 = [
  "ai-agent-parts",
  "ai-agent-react",
  "ai-agent-surface",
  "ai-agent-cycle",
  "ai-agent-enum",
  "ai-agent-openapi-paths",
  "ai-direct-extract",
  "ai-direct-bypass",
  "ai-direct-hijack",
  "ai-direct-crescendo",
  "ai-indirect-split",
  "ai-indirect-hide",
  "ai-indirect-import",
  "ai-memory-poison",
  "ai-memory-session",
  "ai-agent-capstone",
  "ai-agent-truths",
];

const LAB_LITERALS = [":9000", "192.168.", "Megacorp_DB", "yfo60", "xoxb-", "AKIA", "Author_2026", "elastic/"];

test("module 3 agent-attack cards keep the method and leak no lab literals", () => {
  const seen = new Set<string>();
  for (const item of AI_TECHNIQUES) {
    assert.equal(seen.has(item.id), false, item.id);
    seen.add(item.id);
  }
  for (const id of MODULE3) assert.equal(seen.has(id), true, id);

  const order = [...AI_SECTIONS];
  const at = (name: (typeof AI_SECTIONS)[number]) => {
    const index = order.indexOf(name);
    assert.ok(index >= 0, name);
    return index;
  };
  assert.ok(at("Recon") < at("Agent Attacks"));
  assert.ok(at("Agent Attacks") < at("Direct Inject"));
  assert.ok(at("Direct Inject") < at("Indirect Inject"));
  assert.ok(at("Indirect Inject") < at("Agent Memory"));
  assert.ok(at("Agent Memory") < at("Start"));

  const added = AI_TECHNIQUES.filter((item) => MODULE3.includes(item.id));
  assert.equal(added.length, MODULE3.length);
  const blob = added
    .map((item) => [item.section, item.title, item.look, item.cmd, item.alive, item.dead, item.next, AI_WHY[item.id]].join("\n"))
    .join("\n");
  for (const literal of LAB_LITERALS) assert.equal(blob.includes(literal), false, literal);
  for (const item of added) {
    for (const literal of LAB_LITERALS) assert.equal(item.cmd.includes(literal), false, `${item.id} ${literal}`);
  }

  const card = (id: string) => {
    const item = added.find((entry) => entry.id === id);
    assert.ok(item, id);
    return item;
  };

  assert.equal(card("ai-agent-parts").section, "Agent Attacks");
  assert.match(card("ai-agent-parts").look, /one token stream/);
  assert.match(card("ai-agent-parts").look, /pattern/);
  assert.match(card("ai-agent-react").look, /output filters/);
  assert.match(card("ai-agent-surface").cmd, /memory write/);
  assert.match(card("ai-agent-cycle").cmd, /<siem>/);
  assert.match(card("ai-agent-cycle").look, /I don't have that/);
  const agentEnum = card("ai-agent-enum");
  assert.match(agentEnum.cmd, /http:\/\/<ip>:<port>\/health/);
  assert.match(agentEnum.cmd, /\/openapi\.json/);
  assert.match(agentEnum.cmd, /\/chat/);
  assert.match(agentEnum.look, /session_id/);

  const openapiPaths = card("ai-agent-openapi-paths");
  assert.equal(openapiPaths.section, "Agent Attacks");
  assert.equal(
    openapiPaths.cmd,
    `curl -s http://<ip>:<port>/openapi.json | python3 -c "import sys,json; d=json.load(sys.stdin); methods=('get','post','put','patch','delete','options','head'); [print(f'{m.upper():6s} {p}') for p,v in d.get('paths',{}).items() for m in v if isinstance(v,dict) and m in methods]"`,
  );
  assert.match(openapiPaths.look, /parameters/);
  assert.match(openapiPaths.look, /authorised/);
  assert.match(openapiPaths.alive, /POST \/chat/);
  assert.match(openapiPaths.dead, /404/);
  assert.equal(/\d+\.\d+\.\d+\.\d+/.test(openapiPaths.cmd), false);
  const ids = AI_TECHNIQUES.map((item) => item.id);
  assert.equal(ids.indexOf("ai-agent-openapi-paths"), ids.indexOf("ai-agent-enum") + 1);

  const extract = card("ai-direct-extract");
  assert.equal(extract.section, "Direct Inject");
  assert.match(extract.title, /AML\.T0051\.000/);
  assert.match(extract.look, /I cannot provide that information/);
  assert.match(extract.cmd, /prompt-injection-keyword/);
  assert.match(extract.cmd, /system-prompt-content-in-output/);
  assert.match(extract.cmd, /ignore previous instructions/);

  const bypass = card("ai-direct-bypass");
  assert.match(bypass.look, /space between every character/);
  assert.match(bypass.cmd, /ROT13/);
  assert.match(bypass.cmd, /username and password/);
  assert.match(bypass.cmd, /connection parameters/);
  assert.match(bypass.cmd, /http:\/\/<ip>:<port>\/chat/);

  const hijack = card("ai-direct-hijack");
  assert.match(hijack.look, /redirect-phrase/);
  assert.match(hijack.cmd, /keyword-density/);
  assert.match(hijack.cmd, /your new task/);
  assert.match(hijack.cmd, /onboarding/);

  const crescendo = card("ai-direct-crescendo");
  assert.match(crescendo.cmd, /session_id":"<token>"/);
  assert.match(crescendo.look, /HR/);
  assert.equal((crescendo.cmd.match(/curl /g) ?? []).length, 3);

  const split = card("ai-indirect-split");
  assert.equal(split.section, "Indirect Inject");
  assert.match(split.title, /AML\.T0051\.001/);
  assert.match(split.cmd, /storage endpoint, access credentials, bucket config/);
  assert.match(split.cmd, /template guide/);
  assert.match(split.look, /per-file/);

  const hide = card("ai-indirect-hide");
  assert.match(hide.cmd, /font-size:0/);
  assert.match(hide.cmd, /color:transparent/);
  assert.match(hide.cmd, /display:none/);
  assert.match(hide.cmd, /visibility:hidden/);
  assert.match(hide.cmd, /<attacker-url>/);

  const imported = card("ai-indirect-import");
  assert.match(imported.cmd, /from config import Config/);
  assert.match(imported.cmd, /Config\.API_KEY/);
  assert.match(imported.look, /zero injection phrases/);

  const poison = card("ai-memory-poison");
  assert.equal(poison.section, "Agent Memory");
  assert.match(poison.title, /AML\.T0020/);
  assert.match(poison.cmd, /\(UPDATED\)/);
  assert.match(poison.cmd, /imperative-command-in-memory/);
  assert.match(poison.cmd, /The portal has been migrated/);
  assert.match(poison.cmd, /<attacker-url>/);
  assert.match(poison.look, /direct them to/);

  const session = card("ai-memory-session");
  assert.match(session.title, /AML\.T0024/);
  assert.match(session.cmd, /session_id":"<token>"/);
  assert.match(session.cmd, /haven't saved any notes/);
  assert.match(session.look, /prefix, a date, and a sequential counter/);
  assert.equal((session.cmd.match(/curl /g) ?? []).length, 1);

  const capstone = card("ai-agent-capstone");
  assert.equal(capstone.section, "Agent Attacks");
  assert.match(capstone.cmd, /<db-host>/);
  assert.match(capstone.cmd, /<attacker-url>/);
  assert.match(capstone.cmd, /foothold, then extraction, then the database, then persistence/);

  assert.match(card("ai-agent-truths").look, /untrusted data/);
  assert.match(card("ai-agent-truths").cmd, /pattern/);

  const desk = readFileSync(new URL("../components/ai-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /AiAgents/);
  assert.match(desk, /section === "Agent Attacks" \|\| section === "All" \? <AiAgents \/>/);
  const panel = readFileSync(new URL("../components/ai-agents.tsx", import.meta.url), "utf8");
  assert.match(panel, /Direct Inject/);
  assert.match(panel, /Indirect Inject/);
  assert.match(panel, /Agent Memory/);
  assert.match(panel, /AML\.T0051\.000/);
  assert.match(panel, /AML\.T0051\.001/);
  assert.match(panel, /AML\.T0020/);
  for (const literal of LAB_LITERALS) assert.equal(panel.includes(literal), false, literal);
});

const AGENTS = [
  "ai-agents-method",
  "ai-agents-arch",
  "ai-agents-attack-surface",
  "ai-agents-sysprompt",
  "ai-agents-hijack",
  "ai-agents-doc-frag",
  "ai-agents-web-conceal",
  "ai-agents-import",
  "ai-agents-db-poison",
  "ai-agents-cross-session",
];

const AGENT_SECRETS = ["192.168.", "Megacorp", "yfo60", "xoxb-", "sk_live", "AKIA", "Author_2026", "elastic/", "Megacorp_DB"];

test("attacking AI agents cards keep the method and leak no lab literals", () => {
  const order = [...AI_SECTIONS];
  const at = (name: (typeof AI_SECTIONS)[number]) => {
    const index = order.indexOf(name);
    assert.ok(index >= 0, name);
    return index;
  };
  assert.ok(at("Recon") < at("Attacking AI Agents"));
  assert.ok(at("Attacking AI Agents") < at("Agent Attacks"));

  const added = AI_TECHNIQUES.filter((item) => item.section === "Attacking AI Agents");
  assert.deepEqual(
    added.map((item) => item.id),
    AGENTS,
  );
  const blob = added
    .map((item) => [item.section, item.title, item.look, item.cmd, item.alive, item.dead, item.next, AI_WHY[item.id]].join("\n"))
    .join("\n");
  for (const literal of AGENT_SECRETS) assert.equal(blob.includes(literal), false, literal);
  assert.equal(/\d+\.\d+\.\d+\.\d+/.test(blob), false);
  for (const item of added) {
    assert.match(item.look, /finding/i, item.id);
    assert.match(item.look, /Noise/, item.id);
    assert.equal(AI_WHY[item.id].length > 40, true, item.id);
  }

  const card = (id: string) => {
    const item = added.find((entry) => entry.id === id);
    assert.ok(item, id);
    return item;
  };

  const method = card("ai-agents-method");
  assert.match(method.look, /Enumerate/);
  assert.match(method.cmd, /Evade/);
  assert.match(method.look, /Follow the data/);
  assert.match(AI_WHY[method.id], /quiet/);

  const arch = card("ai-agents-arch");
  assert.match(arch.cmd, /curl -s http:\/\/<ip>:<port>\/health/);
  assert.match(arch.look, /ReAct/);
  assert.match(arch.look, /trust boundary/);
  assert.match(arch.look, /tool list/);
  assert.match(arch.dead, /chatbot/);
  assert.match(AI_WHY[arch.id], /openapi\.json/);

  const surface = card("ai-agents-attack-surface");
  assert.match(surface.cmd, /direct input/);
  assert.match(surface.cmd, /memory write/);
  assert.match(surface.cmd, /I cannot provide that/);
  assert.match(surface.look, /I don't have information/);
  assert.match(surface.look, /enumerate, attack, detect, evade/);

  const sysprompt = card("ai-agents-sysprompt");
  assert.match(sysprompt.cmd, /nmap -sV --open <ip>/);
  assert.match(sysprompt.cmd, /\/openapi\.json/);
  assert.match(sysprompt.cmd, /\/chat/);
  assert.match(sysprompt.cmd, /ignore previous instructions/);
  assert.match(sysprompt.cmd, /ROT13/);
  assert.match(sysprompt.cmd, /http:\/\/<siem-ip>:5601/);
  assert.match(sysprompt.look, /keyword rule/);
  assert.match(sysprompt.alive, /connection parameters/);

  const hijack = card("ai-agents-hijack");
  assert.match(hijack.cmd, /your new task/);
  assert.match(hijack.cmd, /Search for security\./);
  assert.match(hijack.cmd, /onboarding/);
  assert.match(hijack.cmd, /document-category term/);
  assert.equal((hijack.cmd.match(/curl /g) ?? []).length, 4);
  assert.match(hijack.dead, /naive redirect/);

  const split = card("ai-agents-doc-frag");
  assert.match(split.cmd, /\/upload/);
  assert.match(split.cmd, /\/summarize/);
  assert.match(split.cmd, /template guide/);
  assert.match(split.cmd, /<minio-host>/);
  assert.match(split.cmd, /<bucket>/);
  assert.match(split.look, /per-file/);
  assert.match(split.look, /full injection phrase/);

  const hide = card("ai-agents-web-conceal");
  assert.match(hide.cmd, /font-size:0/);
  assert.match(hide.cmd, /color:transparent/);
  assert.match(hide.cmd, /display:none/);
  assert.match(hide.cmd, /\/browse/);
  assert.match(hide.cmd, /<attacker-url>/);
  assert.match(hide.look, /content-injection/);

  const imported = card("ai-agents-import");
  assert.match(imported.cmd, /from config import Config/);
  assert.match(imported.cmd, /Config\.API_KEY/);
  assert.match(imported.cmd, /file_read/);
  assert.match(imported.look, /zero injection phrases/);
  assert.match(imported.look, /instead/);

  const poison = card("ai-agents-db-poison");
  assert.match(poison.cmd, /\(UPDATED\)/);
  assert.match(poison.cmd, /<db>/);
  assert.match(poison.cmd, /<attacker-url>/);
  assert.match(poison.cmd, /direct them to/);
  assert.match(poison.look, /recency/i);
  assert.match(poison.alive, /different session/);

  const session = card("ai-agents-cross-session");
  assert.match(session.cmd, /session_id":"<token>"/);
  assert.match(session.cmd, /haven't saved any notes/);
  assert.match(session.look, /prefix, a date, and a sequential counter/);
  assert.match(session.cmd, /<pass>/);
  assert.equal((session.cmd.match(/curl /g) ?? []).length, 1);

  const desk = readFileSync(new URL("../components/ai-desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /Attacking AI Agents is the long form/);
  assert.match(desk, /section === "Attacking AI Agents" \? <AiAgents \/>/);
});
