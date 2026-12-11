#!/usr/bin/env python3
"""Interactive SMTP, POP3, and IMAP client.

Connect, type one protocol command, and read the raw reply. Plain sockets,
STARTTLS (SMTP and IMAP), STLS (POP3), and implicit TLS. The certificate is
not checked. This is a line-at-a-time client, not a scanner.

    python3 tools/mail_client.py --protocol smtp --host 127.0.0.1 --port 25
    python3 tools/mail_client.py --protocol pop3 --host mail.lab --tls implicit
    python3 tools/mail_client.py --list
    python3 tools/mail_client.py --list --json

Import the same code:

    import mail_client
    client = mail_client.MailClient("127.0.0.1", 25, "smtp")
    print(client.connect(), end="")
    print(client.send("EHLO exam.local"), end="")
    client.close()
"""

from __future__ import annotations

import argparse
import json
import os
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import threading

COMMANDS: dict[str, list[dict[str, str]]] = {
    "smtp": [
        {"name": "EHLO", "text": "Identify yourself and ask which extensions this server supports.", "sample": "EHLO exam.local"},
        {"name": "HELO", "text": "Identify yourself. Older servers expect HELO instead of EHLO.", "sample": "HELO exam.local"},
        {"name": "STARTTLS", "text": "Ask the server to upgrade this plain connection to TLS.", "sample": "STARTTLS"},
        {"name": "AUTH", "text": "Authenticate. The method is one the server listed after EHLO, such as AUTH LOGIN.", "sample": "AUTH LOGIN"},
        {"name": "MAIL FROM", "text": "Start a message and name the sender.", "sample": "MAIL FROM:<a@a.com>"},
        {"name": "RCPT TO", "text": "Name one recipient of the message you just started.", "sample": "RCPT TO:<b@b.com>"},
        {"name": "DATA", "text": "Send the message. The server answers 354, then you type the headers and body, then a line that is only a dot.", "sample": "DATA"},
        {"name": "VRFY", "text": "Ask whether this name is a mailbox.", "sample": "VRFY root"},
        {"name": "EXPN", "text": "Ask for the members of a mailing list.", "sample": "EXPN staff"},
        {"name": "NOOP", "text": "Do nothing. The reply shows the connection is still open.", "sample": "NOOP"},
        {"name": "RSET", "text": "Abort the current message and start over.", "sample": "RSET"},
        {"name": "QUIT", "text": "Close the session.", "sample": "QUIT"},
    ],
    "pop3": [
        {"name": "CAPA", "text": "List what this server supports, including STLS.", "sample": "CAPA"},
        {"name": "STLS", "text": "Ask the server to upgrade this plain connection to TLS.", "sample": "STLS"},
        {"name": "USER", "text": "Name the mailbox. PASS is the next line.", "sample": "USER ada"},
        {"name": "PASS", "text": "Send the password for the USER you just named.", "sample": "PASS <password>"},
        {"name": "STAT", "text": "Report how many messages are in the mailbox and how many octets they use.", "sample": "STAT"},
        {"name": "LIST", "text": "List message numbers and sizes. LIST with a number is one line.", "sample": "LIST"},
        {"name": "UIDL", "text": "Show the unique id of one message, or of every message when you omit the number.", "sample": "UIDL"},
        {"name": "RETR", "text": "Download one whole message.", "sample": "RETR 1"},
        {"name": "TOP", "text": "Show the headers and the first lines of one message.", "sample": "TOP 1 5"},
        {"name": "DELE", "text": "Mark one message for deletion. QUIT is what commits it.", "sample": "DELE 1"},
        {"name": "NOOP", "text": "Do nothing. The reply shows the connection is still open.", "sample": "NOOP"},
        {"name": "RSET", "text": "Unmark every message you marked for deletion.", "sample": "RSET"},
        {"name": "QUIT", "text": "Commit deletions and close the session.", "sample": "QUIT"},
    ],
    "imap": [
        {"name": "CAPABILITY", "text": "List what this server supports.", "sample": "a1 CAPABILITY"},
        {"name": "STARTTLS", "text": "Ask the server to upgrade this plain connection to TLS.", "sample": "a2 STARTTLS"},
        {"name": "LOGIN", "text": "Authenticate with a username and a password.", "sample": "a3 LOGIN ada <password>"},
        {"name": "AUTHENTICATE", "text": "Authenticate with a SASL mechanism the server advertised.", "sample": "a4 AUTHENTICATE PLAIN"},
        {"name": "LIST", "text": "List mailboxes that match a pattern.", "sample": 'a5 LIST "" "*"'},
        {"name": "SELECT", "text": "Open a mailbox for reading and writing.", "sample": "a6 SELECT INBOX"},
        {"name": "EXAMINE", "text": "Open a mailbox read-only.", "sample": "a7 EXAMINE INBOX"},
        {"name": "SEARCH", "text": "Find messages that match a criterion, such as ALL or UNSEEN.", "sample": "a8 SEARCH ALL"},
        {"name": "FETCH", "text": "Read the headers or the body of a message.", "sample": "a9 FETCH 1 BODY[]"},
        {"name": "STORE", "text": "Change the flags on messages, such as \\Seen.", "sample": "a10 STORE 1 +FLAGS (\\Seen)"},
        {"name": "NOOP", "text": "Do nothing. The reply shows the connection is still open.", "sample": "a11 NOOP"},
        {"name": "LOGOUT", "text": "Close the session.", "sample": "a12 LOGOUT"},
    ],
}

PORTS: dict[str, dict[str, str]] = {
    "smtp": {"plain": "25", "starttls": "587", "implicit": "465"},
    "pop3": {"plain": "110", "starttls": "110", "implicit": "995"},
    "imap": {"plain": "143", "starttls": "143", "implicit": "993"},
}

TLS_NOTE = "-- the connection is now TLS\n"


class MailError(Exception):
    pass


class MailInputError(MailError):
    """The line you typed was not valid. The connection stays open."""


def format_exchange(sent: str, response: str) -> str:
    """The command that was sent, then each raw reply line."""
    lines = [f">> {sent}"]
    for line in response.splitlines():
        lines.append(f"<< {line}")
    return "\n".join(lines) + "\n"


def format_banner(response: str) -> str:
    lines = [line for line in response.splitlines() if line != ""]
    return "".join(f"<< {line}\n" for line in lines)


class MailClient:
    """One connection. send() writes one line and returns the tidy exchange."""

    def __init__(self, host: str, port: int, protocol: str, tls: str = "plain", timeout: float = 20.0):
        if protocol not in COMMANDS:
            raise MailError("Pick SMTP, POP3, or IMAP.")
        if tls not in {"plain", "starttls", "implicit"}:
            raise MailError("Pick plain, STARTTLS, or implicit TLS.")
        if port < 1 or port > 65535:
            raise MailError("The port is a number from 1 to 65535.")
        self.host = host
        self.port = port
        self.protocol = protocol
        self.tls = tls
        self.timeout = timeout
        self.sock: socket.socket | None = None
        self.buf = bytearray()
        self.data_mode = False
        self.upgraded = False
        self.closed = False
        self.banner = ""
        self.last_response = ""

    def connect(self) -> str:
        if self.sock is not None:
            raise MailError("Already connected.")
        try:
            raw = socket.create_connection((self.host, self.port), timeout=self.timeout)
        except socket.timeout as exc:
            raise MailError("The server did not answer in time.") from exc
        except OSError as exc:
            raise MailError(f"Could not connect to {self.host}:{self.port}.") from exc
        raw.settimeout(self.timeout)
        self._nodelay(raw)
        self.sock = raw
        self.buf = bytearray()
        self.closed = False
        try:
            if self.tls == "implicit":
                self._upgrade()
            banner = self._read_greeting()
            self.banner = banner
            parts = [format_banner(banner)]
            if self.tls == "starttls":
                if self.protocol == "imap":
                    command = "a0 STARTTLS"
                elif self.protocol == "pop3":
                    command = "STLS"
                else:
                    command = "STARTTLS"
                parts.append(self._exchange(command))
            return "".join(parts)
        except Exception:
            self.close()
            raise

    def in_data(self) -> bool:
        """True while SMTP is reading the message body after DATA and 354."""
        return self.protocol == "smtp" and self.data_mode and not self.closed and self.sock is not None

    def send(self, line: str) -> str:
        if "\n" in line or "\r" in line:
            raise MailInputError("Type one protocol line.")
        if self.in_data():
            # Inside DATA every line is message text: a blank line separates
            # the headers from the body, and indentation is part of the body.
            if len(line) > 998:
                raise MailInputError("Type one protocol line.")
            return self._exchange(line)
        text = line.strip()
        if not text or len(text) > 998:
            raise MailInputError("Type one protocol line.")
        return self._exchange(text)

    def close(self) -> None:
        sock = self.sock
        self.sock = None
        self.closed = True
        if sock is None:
            return
        try:
            sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        try:
            sock.close()
        except OSError:
            pass

    def _nodelay(self, sock: socket.socket) -> None:
        try:
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass

    def _upgrade(self) -> None:
        if self.buf:
            raise MailError("The server sent extra data before TLS started.")
        if self.sock is None:
            raise MailError("The session is closed.")
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        try:
            wrapped = ctx.wrap_socket(self.sock, server_hostname=self.host)
        except (ssl.SSLError, OSError) as exc:
            raise MailError("TLS did not start.") from exc
        wrapped.settimeout(self.timeout)
        self._nodelay(wrapped)
        self.sock = wrapped
        self.upgraded = True

    def _exchange(self, line: str) -> str:
        if self.closed or self.sock is None:
            raise MailError("The session is closed.")
        self._write_line(line)
        if self.protocol == "smtp" and self.data_mode:
            if line == ".":
                self.data_mode = False
                response = self._read_smtp()
            else:
                response = ""
            self.last_response = response
            return format_exchange(line, response)
        response = self._read_reply(line)
        self.last_response = response
        note = ""
        if self.protocol == "smtp" and self._verb(line) == "DATA" and response.startswith("354"):
            self.data_mode = True
        if self._is_upgrade(line) and self._positive(line, response) and not self.upgraded:
            self._upgrade()
            note = TLS_NOTE
        text = format_exchange(line, response) + note
        if self._is_quit(line):
            self.close()
        return text

    def _verb(self, line: str) -> str:
        parts = line.strip().split()
        if self.protocol == "imap":
            return parts[1].upper() if len(parts) > 1 else ""
        return parts[0].upper() if parts else ""

    def _imap_tag(self, line: str) -> str:
        parts = line.strip().split()
        if not parts or parts[0].startswith(("*", "+")):
            return ""
        return parts[0]

    def _is_upgrade(self, line: str) -> bool:
        verb = self._verb(line)
        if self.protocol == "pop3":
            return verb == "STLS"
        return verb == "STARTTLS"

    def _is_quit(self, line: str) -> bool:
        verb = self._verb(line)
        if self.protocol == "imap":
            return verb == "LOGOUT"
        return verb == "QUIT"

    def _positive(self, command: str, response: str) -> bool:
        lines = response.splitlines() or [""]
        if self.protocol == "smtp":
            return lines[0].startswith("220")
        if self.protocol == "pop3":
            return lines[0].upper().startswith("+OK")
        tag = self._imap_tag(command).upper()
        return any(line.upper().startswith(tag + " OK") for line in lines)

    def _pop_multiline(self, line: str) -> bool:
        parts = line.strip().split()
        if not parts:
            return False
        verb = parts[0].upper()
        if verb in {"RETR", "TOP", "CAPA"}:
            return True
        if verb in {"LIST", "UIDL"} and len(parts) == 1:
            return True
        return False

    def _read_greeting(self) -> str:
        if self.protocol == "smtp":
            return self._read_smtp()
        return self._read_line()

    def _read_reply(self, line: str) -> str:
        if self.protocol == "smtp":
            return self._read_smtp()
        if self.protocol == "pop3":
            return self._read_pop3(self._pop_multiline(line))
        return self._read_imap(self._imap_tag(line))

    def _read_smtp(self) -> str:
        lines: list[str] = []
        while True:
            line = self._read_line()
            lines.append(line)
            if len(line) >= 4 and line[:3].isdigit() and line[3] == " ":
                return "\n".join(lines)
            if len(line) < 4 or not line[:3].isdigit() or line[3] != "-":
                return "\n".join(lines)

    def _read_pop3(self, multiline: bool) -> str:
        first = self._read_line()
        lines = [first]
        if multiline and first.upper().startswith("+OK"):
            while True:
                line = self._read_line()
                lines.append(line)
                if line == ".":
                    break
        return "\n".join(lines)

    def _read_imap(self, tag: str) -> str:
        if not tag:
            return self._read_line()
        chunks: list[str] = []
        want = tag.upper()
        while True:
            line = self._read_line()
            chunks.append(line + "\n")
            size = _imap_literal_size(line)
            if size is not None:
                # A literal is exactly `size` bytes of raw data, which may hold
                # CRLFs and lines that look like the tagged reply. Read all of
                # it before looking for the end of the reply.
                chunks.append(self._read_exact(size).decode("utf-8", "replace").replace("\r\n", "\n"))
                continue
            if line.startswith("+"):
                break
            head = line.split(" ", 1)[0]
            if head.upper() == want:
                break
        return "".join(chunks).rstrip("\n")

    def _read_line(self) -> str:
        if self.sock is None:
            raise MailError("The session is closed.")
        while b"\n" not in self.buf:
            try:
                chunk = self.sock.recv(4096)
            except socket.timeout as exc:
                raise MailError("The server did not answer in time.") from exc
            except OSError as exc:
                raise MailError("The connection closed.") from exc
            if not chunk:
                raise MailError("The server closed the connection.")
            self.buf.extend(chunk)
            if len(self.buf) > 2_000_000:
                raise MailError("The response is too large.")
        idx = self.buf.index(b"\n")
        raw = bytes(self.buf[: idx + 1])
        del self.buf[: idx + 1]
        return raw.decode("utf-8", "replace").rstrip("\r\n")

    def _read_exact(self, size: int) -> bytes:
        if self.sock is None:
            raise MailError("The session is closed.")
        while len(self.buf) < size:
            try:
                chunk = self.sock.recv(4096)
            except socket.timeout as exc:
                raise MailError("The server did not answer in time.") from exc
            except OSError as exc:
                raise MailError("The connection closed.") from exc
            if not chunk:
                raise MailError("The server closed the connection.")
            self.buf.extend(chunk)
            if len(self.buf) > 2_000_000:
                raise MailError("The response is too large.")
        raw = bytes(self.buf[:size])
        del self.buf[:size]
        return raw

    def _write_line(self, line: str) -> None:
        if self.sock is None:
            raise MailError("The session is closed.")
        try:
            self.sock.sendall((line + "\r\n").encode("utf-8", "replace"))
        except OSError as exc:
            raise MailError("The connection closed.") from exc


_LITERAL_END = re.compile(r"\{(\d+)\+?\}$")


def _imap_literal_size(line: str) -> int | None:
    """Byte count of a literal announced at the end of an IMAP reply line."""
    match = _LITERAL_END.search(line)
    if not match:
        return None
    size = int(match.group(1))
    if size > 2_000_000:
        raise MailError("The response is too large.")
    return size


def _reply(obj: dict) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def print_commands(protocol: str | None) -> None:
    names = [protocol] if protocol else ["smtp", "pop3", "imap"]
    for name in names:
        print(name.upper())
        for row in COMMANDS[name]:
            print(f"  {row['name']:<14} {row['text']}")
            print(f"  {'':<14} {row['sample']}")


def json_loop() -> int:
    client: MailClient | None = None
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            _reply({"ok": False, "error": "That line was not JSON."})
            continue
        if not isinstance(msg, dict):
            _reply({"ok": False, "error": "That line was not JSON."})
            continue
        op = msg.get("op")
        try:
            if op == "connect":
                if client is not None:
                    client.close()
                protocol = msg.get("protocol")
                tls = msg.get("tls")
                host = msg.get("host")
                port = msg.get("port")
                if protocol not in COMMANDS:
                    _reply({"ok": False, "error": "Pick SMTP, POP3, or IMAP."})
                    continue
                if tls not in {"plain", "starttls", "implicit"}:
                    _reply({"ok": False, "error": "Pick plain, STARTTLS, or implicit TLS."})
                    continue
                if not isinstance(host, str) or not host.strip():
                    _reply({"ok": False, "error": "Name the host."})
                    continue
                try:
                    port_n = int(port)
                except (TypeError, ValueError):
                    _reply({"ok": False, "error": "The port is a number from 1 to 65535."})
                    continue
                try:
                    timeout_n = float(msg.get("timeout", 20))
                except (TypeError, ValueError):
                    timeout_n = 20.0
                client = MailClient(host.strip(), port_n, protocol, tls, timeout_n)
                text = client.connect()
                _reply({"ok": True, "text": text, "closed": client.closed, "tls": client.upgraded, "data": client.in_data(), "banner": client.banner})
            elif op == "send":
                if client is None or client.sock is None:
                    _reply({"ok": False, "error": "Connect first."})
                    continue
                line = msg.get("line")
                if not isinstance(line, str):
                    _reply({"ok": False, "error": "Type one protocol line."})
                    continue
                try:
                    text = client.send(line)
                except MailInputError as exc:
                    _reply({"ok": False, "error": str(exc), "invalid": True, "closed": False, "data": client.in_data()})
                    continue
                closed = client.closed or client.sock is None
                _reply({"ok": True, "text": text, "closed": closed, "tls": client.upgraded, "data": client.in_data(), "response": client.last_response})
                if closed:
                    client = None
            elif op == "close":
                if client is not None:
                    client.close()
                    client = None
                _reply({"ok": True, "text": "", "closed": True, "tls": False, "data": False})
            elif op == "commands":
                _reply({"ok": True, "commands": COMMANDS, "ports": PORTS})
            else:
                _reply({"ok": False, "error": "Unknown request."})
        except MailError as exc:
            _reply({"ok": False, "error": str(exc)})
            if client is not None:
                client.close()
                client = None
        except Exception:
            _reply({"ok": False, "error": "The mail client failed."})
            if client is not None:
                client.close()
                client = None
    return 0


def _readline(conn: socket.socket, buf: bytearray) -> str:
    while b"\n" not in buf:
        try:
            chunk = conn.recv(4096)
        except socket.timeout:
            return ""
        if not chunk:
            return ""
        buf.extend(chunk)
    idx = buf.index(b"\n")
    raw = bytes(buf[:idx])
    del buf[: idx + 1]
    return raw.decode("utf-8", "replace").rstrip("\r")


def _listen() -> socket.socket:
    sock = socket.socket()
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(("127.0.0.1", 0))
    sock.listen(1)
    sock.settimeout(5)
    return sock


def _serve(handler) -> tuple[int, threading.Thread, socket.socket]:
    sock = _listen()
    port = sock.getsockname()[1]

    def run() -> None:
        try:
            conn, _ = sock.accept()
        except OSError:
            return
        conn.settimeout(5)
        try:
            handler(conn)
        finally:
            try:
                conn.close()
            except OSError:
                pass

    thread = threading.Thread(target=run, daemon=True)
    thread.start()
    return port, thread, sock


def _finish(thread: threading.Thread, sock: socket.socket) -> None:
    try:
        sock.close()
    except OSError:
        pass
    thread.join(timeout=5)


def _make_cert(directory: str) -> tuple[str, str]:
    key = os.path.join(directory, "key.pem")
    cert = os.path.join(directory, "cert.pem")
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-keyout", key, "-out", cert, "-days", "1", "-nodes", "-subj", "/CN=localhost"],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return cert, key


def _server_ctx(cert: str, key: str) -> ssl.SSLContext:
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    return ctx


def self_test() -> int:
    failures: list[str] = []

    def check(cond: bool, label: str) -> None:
        if not cond:
            failures.append(label)

    sample = format_exchange("EHLO exam.local", "250-lab\n250 HELP")
    check(sample == ">> EHLO exam.local\n<< 250-lab\n<< 250 HELP\n", "format")
    check(format_banner("220 lab ESMTP") == "<< 220 lab ESMTP\n", "banner")
    for protocol, names in {
        "smtp": ["EHLO", "HELO", "MAIL FROM", "RCPT TO", "DATA", "VRFY", "EXPN", "NOOP", "RSET", "QUIT", "STARTTLS", "AUTH"],
        "pop3": ["USER", "PASS", "STAT", "LIST", "RETR", "DELE", "NOOP", "RSET", "TOP", "UIDL", "QUIT", "STLS"],
        "imap": ["LOGIN", "CAPABILITY", "LIST", "SELECT", "EXAMINE", "FETCH", "SEARCH", "STORE", "LOGOUT", "STARTTLS"],
    }.items():
        have = [row["name"] for row in COMMANDS[protocol]]
        for name in names:
            check(name in have, f"missing {protocol} {name}")
        for row in COMMANDS[protocol]:
            check("\n" not in row["text"] and "\n" not in row["sample"], f"line {row['name']}")

    def smtp_plain(conn: socket.socket) -> None:
        buf = bytearray()
        conn.sendall(b"220 lab ESMTP\r\n")
        line = _readline(conn, buf)
        if line.upper().startswith("EHLO"):
            conn.sendall(b"250-lab\r\n250 HELP\r\n")
            line = _readline(conn, buf)
        if line.upper() == "DATA":
            conn.sendall(b"354 go\r\n")
            while True:
                line = _readline(conn, buf)
                if line == "" or line == ".":
                    break
            conn.sendall(b"250 queued\r\n")
            line = _readline(conn, buf)
        conn.sendall(b"221 bye\r\n")

    port, thread, sock = _serve(smtp_plain)
    try:
        client = MailClient("127.0.0.1", port, "smtp", "plain", 3)
        text = client.connect()
        text += client.send("EHLO exam.local")
        body = client.send("DATA")
        subject = client.send("Subject: hi")
        dot = client.send(".")
        text += client.send("QUIT")
        client.close()
        check("<< 220 lab ESMTP" in text, "smtp banner")
        check(">> EHLO exam.local" in text and "<< 250-lab" in text and "<< 250 HELP" in text, "smtp ehlo")
        check("354" in body, "smtp data")
        check(subject == ">> Subject: hi\n", "smtp body has no reply yet")
        check("250 queued" in dot, "smtp dot")
        check("221 bye" in text, "smtp quit")
    except MailError as exc:
        check(False, f"smtp plain {exc}")
    finally:
        _finish(thread, sock)

    blank_body: list[str] = []

    def smtp_blank(conn: socket.socket) -> None:
        conn.sendall(b"220 lab ESMTP\r\n")
        buf = b""
        indata = False
        while True:
            chunk = conn.recv(4096)
            if not chunk:
                return
            buf += chunk
            while b"\n" in buf:
                raw, buf = buf.split(b"\n", 1)
                line = raw.rstrip(b"\r").decode()
                blank_body.append(line)
                if indata:
                    if line == ".":
                        indata = False
                        conn.sendall(b"250 queued\r\n")
                    continue
                verb = line.upper()
                if verb == "DATA":
                    indata = True
                    conn.sendall(b"354 go\r\n")
                elif verb == "":
                    conn.sendall(b"500 empty\r\n")
                elif verb == "QUIT":
                    conn.sendall(b"221 bye\r\n")
                    return
                else:
                    conn.sendall(b"250 ok\r\n")

    port, thread, sock = _serve(smtp_blank)
    try:
        client = MailClient("127.0.0.1", port, "smtp", "plain", 3)
        client.connect()
        try:
            client.send("")
            check(False, "blank line outside DATA is refused")
        except MailInputError:
            check(not client.closed, "blank line outside DATA keeps the session")
        client.send("DATA")
        check(client.in_data(), "DATA enters data mode")
        subject = client.send("Subject: hi")
        blank = client.send("")
        indented = client.send("  indented line")
        spaces = client.send("   ")
        dot = client.send(".")
        check(not client.in_data(), "the lone dot leaves data mode")
        client.send("QUIT")
        client.close()
        thread.join(timeout=3)
        check(subject == ">> Subject: hi\n" and blank == ">> \n", "blank body line is shown as sent")
        check(indented == ">>   indented line\n" and spaces == ">>    \n", "body whitespace is kept")
        check("250 queued" in dot, "smtp dot after blank lines")
        check(
            blank_body[:6] == ["DATA", "Subject: hi", "", "  indented line", "   ", "."],
            f"blank separator and indented body reach the server intact: {blank_body!r}",
        )
    except MailError as exc:
        check(False, f"smtp blank body {exc}")
    finally:
        _finish(thread, sock)

    def imap_literal(conn: socket.socket) -> None:
        buf = bytearray()
        conn.sendall(b"* OK imap\r\n")
        while True:
            line = _readline(conn, buf)
            if not line:
                return
            tag = line.split(" ", 1)[0]
            if "FETCH" in line.upper():
                body = b"hello\r\n" + tag.encode() + b" OK fake\r\n  world\r\n"
                conn.sendall(
                    b"* 1 FETCH (BODY[] {%d}\r\n" % len(body) + body + b")\r\n" + tag.encode() + b" OK FETCH done\r\n"
                )
            elif line.upper().endswith("LOGOUT"):
                conn.sendall(b"* BYE\r\n" + tag.encode() + b" OK bye\r\n")
                return
            else:
                conn.sendall(b"* 0 EXISTS\r\n" + tag.encode() + b" OK noop\r\n")

    port, thread, sock = _serve(imap_literal)
    try:
        client = MailClient("127.0.0.1", port, "imap", "plain", 3)
        client.connect()
        fetched = client.send("a1 FETCH 1 BODY[]")
        after = client.send("a2 NOOP")
        client.send("a3 LOGOUT")
        client.close()
        check(
            fetched == ">> a1 FETCH 1 BODY[]\n<< * 1 FETCH (BODY[] {28}\n<< hello\n<< a1 OK fake\n<<   world\n<< )\n<< a1 OK FETCH done\n",
            f"imap literal is read in full: {fetched!r}",
        )
        check(after == ">> a2 NOOP\n<< * 0 EXISTS\n<< a2 OK noop\n", f"imap stays in step after a literal: {after!r}")
        check(_imap_literal_size("* 1 FETCH (BODY[] {12}") == 12, "literal size")
        check(_imap_literal_size("* 1 FETCH (BODY[] {12+}") == 12, "literal+ size")
        check(_imap_literal_size("a1 OK done") is None, "no literal")
    except MailError as exc:
        check(False, f"imap literal {exc}")
    finally:
        _finish(thread, sock)

    def pop_ok(conn: socket.socket) -> None:
        buf = bytearray()
        conn.sendall(b"+OK pop\r\n")
        _readline(conn, buf)
        conn.sendall(b"+OK 12 octets\r\nSubject: hi\r\n\r\nhello\r\n.\r\n")
        _readline(conn, buf)
        conn.sendall(b"+OK bye\r\n")

    port, thread, sock = _serve(pop_ok)
    try:
        client = MailClient("127.0.0.1", port, "pop3", "plain", 3)
        text = client.connect() + client.send("RETR 1") + client.send("QUIT")
        client.close()
        check("<< +OK pop" in text and "<< Subject: hi" in text and "<< ." in text and "<< +OK bye" in text, "pop3 retr")
    except MailError as exc:
        check(False, f"pop3 {exc}")
    finally:
        _finish(thread, sock)

    def pop_err(conn: socket.socket) -> None:
        buf = bytearray()
        conn.sendall(b"+OK pop\r\n")
        _readline(conn, buf)
        conn.sendall(b"-ERR no such message\r\n")
        line = _readline(conn, buf)
        if line.upper() == "QUIT":
            conn.sendall(b"+OK bye\r\n")

    port, thread, sock = _serve(pop_err)
    try:
        client = MailClient("127.0.0.1", port, "pop3", "plain", 3)
        text = client.connect() + client.send("RETR 9") + client.send("QUIT")
        client.close()
        check("-ERR no such message" in text and "+OK bye" in text, "pop3 err is one line")
    except MailError as exc:
        check(False, f"pop3 err {exc}")
    finally:
        _finish(thread, sock)

    def imap_plain(conn: socket.socket) -> None:
        buf = bytearray()
        conn.sendall(b"* OK imap\r\n")
        line = _readline(conn, buf)
        tag = line.split(" ", 1)[0] if line else "a1"
        conn.sendall(f"* CAPABILITY IMAP4rev1\r\n{tag} OK done\r\n".encode())
        line = _readline(conn, buf)
        tag = line.split(" ", 1)[0] if line else "a12"
        conn.sendall(f"* BYE\r\n{tag} OK bye\r\n".encode())

    port, thread, sock = _serve(imap_plain)
    try:
        client = MailClient("127.0.0.1", port, "imap", "plain", 3)
        text = client.connect() + client.send("a1 CAPABILITY") + client.send("a12 LOGOUT")
        client.close()
        check("<< * OK imap" in text and "<< * CAPABILITY IMAP4rev1" in text and "<< a1 OK done" in text and "<< a12 OK bye" in text, "imap")
    except MailError as exc:
        check(False, f"imap {exc}")
    finally:
        _finish(thread, sock)

    try:
        with tempfile.TemporaryDirectory() as directory:
            cert, key = _make_cert(directory)
            ctx = _server_ctx(cert, key)

            def smtp_starttls(conn: socket.socket) -> None:
                buf = bytearray()
                conn.sendall(b"220 lab ESMTP\r\n")
                line = _readline(conn, buf)
                conn.sendall(b"220 ready\r\n")
                tls = ctx.wrap_socket(conn, server_side=True)
                try:
                    line = _readline(tls, bytearray())
                    tls.sendall(b"250-lab\r\n250 HELP\r\n")
                    _readline(tls, bytearray())
                    tls.sendall(b"221 bye\r\n")
                finally:
                    tls.close()

            port, thread, sock = _serve(smtp_starttls)
            try:
                client = MailClient("127.0.0.1", port, "smtp", "starttls", 3)
                text = client.connect()
                text += client.send("EHLO exam.local")
                text += client.send("QUIT")
                check(client.upgraded, "starttls upgraded")
                client.close()
                check("<< 220 ready" in text and TLS_NOTE.strip() in text and "<< 250 HELP" in text, "smtp starttls")
            except MailError as exc:
                check(False, f"smtp starttls {exc}")
            finally:
                _finish(thread, sock)

            def smtp_refuse(conn: socket.socket) -> None:
                buf = bytearray()
                conn.sendall(b"220 lab ESMTP\r\n")
                _readline(conn, buf)
                conn.sendall(b"454 no\r\n")
                line = _readline(conn, buf)
                if line.upper().startswith("EHLO"):
                    conn.sendall(b"250 HELP\r\n")
                    _readline(conn, buf)
                conn.sendall(b"221 bye\r\n")

            port, thread, sock = _serve(smtp_refuse)
            try:
                client = MailClient("127.0.0.1", port, "smtp", "starttls", 3)
                text = client.connect() + client.send("EHLO exam.local") + client.send("QUIT")
                check(not client.upgraded, "refused starttls stays plain")
                client.close()
                check("454 no" in text and "250 HELP" in text and TLS_NOTE.strip() not in text, "smtp starttls refused")
            except MailError as exc:
                check(False, f"smtp refuse {exc}")
            finally:
                _finish(thread, sock)

            def smtp_implicit(conn: socket.socket) -> None:
                tls = ctx.wrap_socket(conn, server_side=True)
                try:
                    tls.sendall(b"220 tls ESMTP\r\n")
                    _readline(tls, bytearray())
                    tls.sendall(b"221 bye\r\n")
                finally:
                    tls.close()

            port, thread, sock = _serve(smtp_implicit)
            try:
                client = MailClient("127.0.0.1", port, "smtp", "implicit", 3)
                text = client.connect() + client.send("QUIT")
                check(client.upgraded, "implicit upgraded")
                client.close()
                check("<< 220 tls ESMTP" in text and "221 bye" in text, "smtp implicit")
            except MailError as exc:
                check(False, f"smtp implicit {exc}")
            finally:
                _finish(thread, sock)

            def pop_stls(conn: socket.socket) -> None:
                conn.sendall(b"+OK pop\r\n")
                _readline(conn, bytearray())
                conn.sendall(b"+OK begin TLS\r\n")
                tls = ctx.wrap_socket(conn, server_side=True)
                try:
                    line = _readline(tls, bytearray())
                    tls.sendall(b"+OK 0 0\r\n" if line.upper() == "STAT" else b"+OK\r\n")
                    _readline(tls, bytearray())
                    tls.sendall(b"+OK bye\r\n")
                finally:
                    tls.close()

            port, thread, sock = _serve(pop_stls)
            try:
                client = MailClient("127.0.0.1", port, "pop3", "starttls", 3)
                text = client.connect() + client.send("STAT") + client.send("QUIT")
                check(client.upgraded, "stls upgraded")
                client.close()
                check("+OK begin TLS" in text and "+OK 0 0" in text, "pop3 stls")
            except MailError as exc:
                check(False, f"pop3 stls {exc}")
            finally:
                _finish(thread, sock)

            def imap_starttls(conn: socket.socket) -> None:
                conn.sendall(b"* OK imap\r\n")
                line = _readline(conn, bytearray())
                tag = line.split(" ", 1)[0] if line else "a0"
                conn.sendall(f"{tag} OK begin TLS\r\n".encode())
                tls = ctx.wrap_socket(conn, server_side=True)
                try:
                    line = _readline(tls, bytearray())
                    got = line.split(" ", 1)[0] if line else "a1"
                    tls.sendall(f"* CAPABILITY IMAP4rev1\r\n{got} OK done\r\n".encode())
                    line = _readline(tls, bytearray())
                    got = line.split(" ", 1)[0] if line else "a2"
                    tls.sendall(f"* BYE\r\n{got} OK bye\r\n".encode())
                finally:
                    tls.close()

            port, thread, sock = _serve(imap_starttls)
            try:
                client = MailClient("127.0.0.1", port, "imap", "starttls", 3)
                text = client.connect() + client.send("a1 CAPABILITY") + client.send("a2 LOGOUT")
                check(client.upgraded and "a0 STARTTLS" in text, "imap starttls command")
                client.close()
                check("CAPABILITY IMAP4rev1" in text and "a2 OK bye" in text, "imap starttls")
            except MailError as exc:
                check(False, f"imap starttls {exc}")
            finally:
                _finish(thread, sock)
    except (OSError, subprocess.CalledProcessError) as exc:
        check(False, f"tls setup {exc}")

    if failures:
        sys.stderr.write("\n".join(failures) + "\n")
        return 1
    sys.stdout.write("ok\n")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="mail_client.py",
        description="Interactive SMTP, POP3, and IMAP client. Type one command, read the reply, repeat.",
    )
    parser.add_argument("--protocol", choices=["smtp", "pop3", "imap"])
    parser.add_argument("--host", default="")
    parser.add_argument("--port", default="")
    parser.add_argument("--tls", choices=["plain", "starttls", "implicit"], default="plain")
    parser.add_argument("--timeout", type=float, default=20.0)
    parser.add_argument("--command", action="append", default=[])
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    if args.self_test:
        return self_test()
    if args.json and not args.list:
        return json_loop()
    if args.list:
        if args.json:
            commands = COMMANDS if not args.protocol else {args.protocol: COMMANDS[args.protocol]}
            _reply({"ok": True, "commands": commands, "ports": PORTS})
            return 0
        print_commands(args.protocol)
        return 0
    host = args.host.strip()
    if not host or any(ch.isspace() or ord(ch) < 32 for ch in host) or len(host) > 253:
        parser.error("Give a host name or an IPv4 address.")
    protocol = args.protocol or "smtp"
    if args.port:
        if not args.port.isdigit() or not 1 <= int(args.port) <= 65535:
            parser.error("The port is a number from 1 to 65535.")
        port = int(args.port)
    else:
        port = int(PORTS[protocol][args.tls])
    client = MailClient(host, port, protocol, args.tls, args.timeout)
    try:
        if args.command:
            sys.stdout.write(client.connect())
            for command in args.command:
                sys.stdout.write(client.send(command if client.in_data() else command.strip()))
                if client.closed:
                    break
            client.close()
            return 0
        sys.stdout.write(client.connect())
        sys.stdout.flush()
        prompt = f"{protocol}> "
        while not client.closed:
            try:
                line = input(prompt)
            except EOFError:
                sys.stdout.write("\n")
                break
            except KeyboardInterrupt:
                sys.stdout.write("\n")
                break
            if client.in_data():
                # A blank line is the header/body separator of the message.
                sys.stdout.write(client.send(line))
                sys.stdout.flush()
                continue
            stripped = line.strip()
            if not stripped:
                continue
            if stripped in {":help", ":commands", "?"}:
                print_commands(protocol)
                continue
            if stripped in {":quit", ":close"}:
                break
            sys.stdout.write(client.send(stripped))
            sys.stdout.flush()
        client.close()
        return 0
    except MailError as exc:
        sys.stderr.write(f"{exc}\n")
        client.close()
        return 1


if __name__ == "__main__":
    sys.exit(main())
