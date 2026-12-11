import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAIL_COMMANDS,
  MAIL_PORTS,
  formatBanner,
  formatExchange,
  mailCommand,
  mailLine,
  mailPortAfter,
  mailRequest,
  mailTarget,
} from "./mail-card.ts";
import { mailClose, mailConnect, mailSend, mailShutdown } from "./mail.server.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));

const REQUIRED: Record<string, string[]> = {
  smtp: ["EHLO", "HELO", "MAIL FROM", "RCPT TO", "DATA", "VRFY", "EXPN", "NOOP", "RSET", "QUIT", "STARTTLS", "AUTH"],
  pop3: ["USER", "PASS", "STAT", "LIST", "RETR", "DELE", "NOOP", "RSET", "TOP", "UIDL", "QUIT", "STLS"],
  imap: ["LOGIN", "CAPABILITY", "LIST", "SELECT", "EXAMINE", "FETCH", "SEARCH", "STORE", "LOGOUT", "STARTTLS"],
};

function run(command: string, args: string[], timeoutMs = 30000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`timeout\n${stdout}\n${stderr}`));
    }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function listenSmtp(): Promise<{ port: number; close: () => Promise<void> }> {
  const server: Server = createServer((socket) => {
    socket.write("220 lab ESMTP\r\n");
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let nl = buf.indexOf("\n");
      while (nl >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        nl = buf.indexOf("\n");
        const verb = line.split(" ")[0]?.toUpperCase() ?? "";
        if (verb === "EHLO" || verb === "HELO") socket.write("250-lab\r\n250 HELP\r\n");
        else if (verb === "QUIT") {
          socket.write("221 bye\r\n");
          socket.end();
        } else socket.write("502 no\r\n");
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("no port"));
        return;
      }
      resolve({
        port: address.port,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

test("the mail card lists the common commands and the default ports", () => {
  for (const [protocol, names] of Object.entries(REQUIRED)) {
    const rows = MAIL_COMMANDS[protocol as "smtp"];
    const have = rows.map((row) => row.name);
    for (const name of names) assert.ok(have.includes(name), `${protocol} ${name}`);
    assert.equal(new Set(have).size, have.length, protocol);
    for (const row of rows) {
      assert.equal(row.text.includes("\n"), false, row.name);
      assert.equal(row.sample.includes("\n"), false, row.name);
    }
  }
  assert.equal(MAIL_PORTS.smtp.plain, "25");
  assert.equal(MAIL_PORTS.smtp.starttls, "587");
  assert.equal(MAIL_PORTS.smtp.implicit, "465");
  assert.equal(MAIL_PORTS.pop3.implicit, "995");
  assert.equal(MAIL_PORTS.imap.implicit, "993");
  assert.equal(mailPortAfter("25", "25", "587"), "587");
  assert.equal(mailPortAfter("2525", "25", "587"), "2525");
});

test("the exchange shows the command and the raw reply", () => {
  assert.equal(formatExchange("EHLO exam.local", "250-lab\n250 HELP"), ">> EHLO exam.local\n<< 250-lab\n<< 250 HELP\n");
  assert.equal(formatExchange("Subject: hi", ""), ">> Subject: hi\n");
  assert.equal(formatExchange("RETR 1", "Subject: hi\n\nhello"), ">> RETR 1\n<< Subject: hi\n<< \n<< hello\n");
  assert.equal(formatBanner("220 lab ESMTP"), "<< 220 lab ESMTP\n");
});

test("the copied command is one client invocation, and a bad target is refused", () => {
  const plan = mailCommand({ protocol: "imap", host: "mail.lab", port: "143", tls: "starttls" });
  assert.deepEqual(plan, { command: "python3 tools/mail_client.py --protocol imap --host mail.lab --port 143 --tls starttls" });
  assert.equal("command" in mailCommand({ protocol: "smtp", host: "10.10.10.0/24", port: "25", tls: "plain" }), false);
  assert.equal(mailTarget("169.254.169.254"), null);
  assert.equal(mailTarget("127.0.0.1"), "127.0.0.1");
  assert.equal(mailLine("EHLO exam.local"), "EHLO exam.local");
  assert.equal(mailLine("EHLO one\nMAIL FROM:<a@a.com>"), null);
  assert.equal(mailLine(""), null);
  const missing = mailRequest({ op: "connect", host: "10.10.10.5", port: "25", protocol: "smtp", tls: "plain" });
  assert.equal("error" in missing, true);
  const bad = mailRequest({ op: "send", id: "mail-1", line: "EHLO\nQUIT" });
  assert.deepEqual(bad, { error: "Type one protocol line." });
  const ok = mailRequest({ op: "connect", id: "mail-1", host: "10.10.10.5", port: "25", protocol: "smtp", tls: "plain" });
  assert.equal("connect" in ok && ok.op === "connect", true);
});

test("the python module, the command list, and the self-test match this card", async () => {
  const imported = await run("python3", ["-c", "import sys; sys.path.insert(0, 'tools'); import mail_client; sys.stdout.write(mail_client.format_exchange('NOOP', '250 ok'))"]);
  assert.equal(imported.code, 0, imported.stderr);
  assert.equal(imported.stdout, ">> NOOP\n<< 250 ok\n");
  const listed = await run("python3", ["tools/mail_client.py", "--list", "--json"]);
  assert.equal(listed.code, 0, listed.stderr);
  const body = JSON.parse(listed.stdout) as { commands: typeof MAIL_COMMANDS; ports: typeof MAIL_PORTS };
  assert.deepEqual(body.commands, MAIL_COMMANDS);
  assert.deepEqual(body.ports, MAIL_PORTS);
  const self = await run("python3", ["tools/mail_client.py", "--self-test"], 40000);
  assert.equal(self.code, 0, self.stderr || self.stdout);
  assert.match(self.stdout, /^ok\n/);
});

test("a session prints each command and the server reply", async () => {
  const smtp = await listenSmtp();
  try {
    const cli = await run("python3", ["tools/mail_client.py", "--protocol", "smtp", "--host", "127.0.0.1", "--port", String(smtp.port), "--command", "EHLO exam.local", "--command", "QUIT"]);
    assert.equal(cli.code, 0, cli.stderr);
    assert.match(cli.stdout, /<< 220 lab ESMTP/);
    assert.match(cli.stdout, />> EHLO exam.local/);
    assert.match(cli.stdout, /<< 250-lab/);
    assert.match(cli.stdout, /<< 250 HELP/);
    assert.match(cli.stdout, />> QUIT/);
    assert.match(cli.stdout, /<< 221 bye/);

    const opened = await mailConnect({ id: "mail-test", host: "127.0.0.1", port: String(smtp.port), protocol: "smtp", tls: "plain" });
    assert.equal(opened.ok, true, "error" in opened ? opened.error : "");
    if (opened.ok) assert.match(opened.text, /<< 220 lab ESMTP/);
    const sent = await mailSend("mail-test", "EHLO exam.local");
    assert.equal(sent.ok, true, "error" in sent ? sent.error : "");
    if (sent.ok) {
      assert.match(sent.text, />> EHLO exam.local/);
      assert.match(sent.text, /<< 250 HELP/);
    }
    const quit = await mailSend("mail-test", "QUIT");
    assert.equal(quit.ok, true, "error" in quit ? quit.error : "");
    if (quit.ok) {
      assert.match(quit.text, />> QUIT/);
      assert.equal(quit.closed, true);
    }
    await mailClose("mail-test");
  } finally {
    await mailShutdown();
    await smtp.close();
  }
});

function listenSmtpData(): Promise<{ port: number; received: string[]; close: () => Promise<void> }> {
  const received: string[] = [];
  const server: Server = createServer((socket) => {
    socket.write("220 lab ESMTP\r\n");
    let buf = "";
    let inData = false;
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let nl = buf.indexOf("\n");
      while (nl >= 0) {
        const raw = buf.slice(0, nl).replace(/\r$/, "");
        buf = buf.slice(nl + 1);
        nl = buf.indexOf("\n");
        received.push(raw);
        if (inData) {
          if (raw === ".") {
            inData = false;
            socket.write("250 queued\r\n");
          }
          continue;
        }
        const verb = raw.trim().split(" ")[0]?.toUpperCase() ?? "";
        if (verb === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else if (verb === "QUIT") {
          socket.write("221 bye\r\n");
          socket.end();
        } else socket.write("250 ok\r\n");
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("no port"));
        return;
      }
      resolve({ port: address.port, received, close: () => new Promise((done) => server.close(() => done())) });
    });
  });
}

function listenImapLiteral(): Promise<{ port: number; close: () => Promise<void> }> {
  const server: Server = createServer((socket) => {
    socket.write("* OK imap\r\n");
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let nl = buf.indexOf("\n");
      while (nl >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        nl = buf.indexOf("\n");
        const tag = line.split(" ")[0] ?? "a1";
        if (line.toUpperCase().includes("FETCH")) {
          const body = `hello\r\n${tag} OK fake\r\n  world\r\n`;
          socket.write(`* 1 FETCH (BODY[] {${Buffer.byteLength(body)}}\r\n${body})\r\n${tag} OK FETCH done\r\n`);
        } else if (line.toUpperCase().includes("LOGOUT")) {
          socket.write(`* BYE\r\n${tag} OK bye\r\n`);
          socket.end();
        } else socket.write(`* 0 EXISTS\r\n${tag} OK noop\r\n`);
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("no port"));
        return;
      }
      resolve({ port: address.port, close: () => new Promise((done) => server.close(() => done())) });
    });
  });
}

test("an SMTP DATA message with a blank separator line reaches the server intact", async () => {
  assert.equal(mailLine("", true), "");
  assert.equal(mailLine("   ", true), "   ");
  assert.equal(mailLine("  indented", true), "  indented");
  assert.equal(mailLine("", false), null);
  assert.equal(mailLine("   ", false), null);
  const kept = mailRequest({ op: "send", id: "mail-1", line: "  indented" });
  assert.deepEqual(kept, { op: "send", id: "mail-1", line: "  indented" });

  const smtp = await listenSmtpData();
  try {
    const opened = await mailConnect({ id: "mail-data", host: "127.0.0.1", port: String(smtp.port), protocol: "smtp", tls: "plain" });
    assert.equal(opened.ok, true, "error" in opened ? opened.error : "");
    if (opened.ok) assert.equal(opened.data, false);

    const early = await mailSend("mail-data", "");
    assert.equal(early.ok, false);
    if (!early.ok) {
      assert.equal(early.error, "Type one protocol line.");
      assert.equal(early.invalid, true);
    }
    const still = await mailSend("mail-data", "NOOP");
    assert.equal(still.ok, true, "a rejected blank line outside DATA keeps the session");

    const data = await mailSend("mail-data", "DATA");
    assert.equal(data.ok, true, "error" in data ? data.error : "");
    if (data.ok) assert.equal(data.data, true);
    for (const bodyLine of ["Subject: hi", "", "  indented line", "   ", ".", "QUIT"]) {
      const sent = await mailSend("mail-data", bodyLine);
      assert.equal(sent.ok, true, `body line ${JSON.stringify(bodyLine)}: ${"error" in sent ? sent.error : ""}`);
      if (bodyLine === ".") {
        assert.match(sent.ok ? sent.text : "", /250 queued/);
        if (sent.ok) assert.equal(sent.data, false);
      }
    }
    await new Promise((done) => setTimeout(done, 100));
    assert.deepEqual(smtp.received, ["NOOP", "DATA", "Subject: hi", "", "  indented line", "   ", ".", "QUIT"]);
    await mailClose("mail-data");
  } finally {
    await mailShutdown();
    await smtp.close();
  }
});

test("an IMAP FETCH reply with a literal that contains the tag is read in full", async () => {
  const imap = await listenImapLiteral();
  try {
    const opened = await mailConnect({ id: "mail-imap", host: "127.0.0.1", port: String(imap.port), protocol: "imap", tls: "plain" });
    assert.equal(opened.ok, true, "error" in opened ? opened.error : "");
    const fetched = await mailSend("mail-imap", "a1 FETCH 1 BODY[]");
    assert.equal(fetched.ok, true, "error" in fetched ? fetched.error : "");
    if (fetched.ok) {
      assert.equal(fetched.text, ">> a1 FETCH 1 BODY[]\n<< * 1 FETCH (BODY[] {28}\n<< hello\n<< a1 OK fake\n<<   world\n<< )\n<< a1 OK FETCH done\n");
    }
    const after = await mailSend("mail-imap", "a2 NOOP");
    assert.equal(after.ok, true, "error" in after ? after.error : "");
    if (after.ok) assert.equal(after.text, ">> a2 NOOP\n<< * 0 EXISTS\n<< a2 OK noop\n");
    await mailSend("mail-imap", "a3 LOGOUT");
    await mailClose("mail-imap");
  } finally {
    await mailShutdown();
    await imap.close();
  }
});
