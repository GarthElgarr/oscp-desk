export const LOOT_KINDS = [
  { id: "user", label: "User" },
  { id: "pass", label: "Password" },
  { id: "nt", label: "NT hash" },
  { id: "lm", label: "LM hash" },
  { id: "dcc2", label: "DCC2 / MSCash2" },
  { id: "netntlmv2", label: "NetNTLMv2" },
  { id: "asrep", label: "AS-REP" },
  { id: "tgs", label: "Kerberos TGS" },
  { id: "md5", label: "MD5" },
  { id: "sha1", label: "SHA1" },
  { id: "sha256", label: "SHA256" },
  { id: "sha512", label: "SHA512" },
  { id: "sha512crypt", label: "sha512crypt" },
  { id: "md5crypt", label: "md5crypt" },
  { id: "bcrypt", label: "bcrypt" },
  { id: "sshkey", label: "SSH private key" },
] as const;

export type LootKind = (typeof LOOT_KINDS)[number]["id"];

/** Hash kinds a cracker or a pass-the-hash tool can take. Users, passwords, and keys are not hashes. */
export const HASH_KINDS: LootKind[] = LOOT_KINDS.filter((item) => item.id !== "user" && item.id !== "pass" && item.id !== "sshkey").map((item) => item.id);

export function isHashKind(kind: LootKind): boolean {
  return HASH_KINDS.includes(kind);
}

/** Hashcat mode for a hash the cracker can take. Users and passwords are not modes. */
export const LOOT_HASHCAT: Partial<Record<LootKind, string>> = {
  nt: "1000",
  lm: "3000",
  dcc2: "2100",
  netntlmv2: "5600",
  asrep: "18200",
  tgs: "13100",
  md5: "0",
  sha1: "100",
  sha256: "1400",
  sha512: "1700",
  sha512crypt: "1800",
  md5crypt: "500",
  bcrypt: "3200",
};

/** John --format for the same saved hash. */
export const LOOT_JOHN: Partial<Record<LootKind, string>> = {
  nt: "NT",
  lm: "LM",
  dcc2: "mscash2",
  netntlmv2: "netntlmv2",
  asrep: "krb5asrep",
  tgs: "krb5tgs",
  md5: "raw-md5",
  sha1: "raw-sha1",
  sha256: "raw-sha256",
  sha512: "raw-sha512",
  sha512crypt: "sha512crypt",
  md5crypt: "md5crypt",
  bcrypt: "bcrypt",
};

export type LootItem = {
  id: string;
  user: string;
  secret: string;
  kind: LootKind;
  note: string;
  boxes: string[];
  /** Passphrase for an SSH private key. Empty when the key does not ask, or when you still have to crack it. */
  pass: string;
  /** The key asks for a password. */
  locked: boolean;
};

export const LOOT_STORE_KEY = "oscp-loot-v1";
const KEY = LOOT_STORE_KEY;
/** Saved loot rows. Bulk import stops here instead of dropping older rows. */
export const LOOT_LIMIT = 80;
/** A pasted list longer than this is refused. Rockyou belongs in Hydra. */
export const BULK_LOOT_MAX_CHARS = 200_000;
export const BULK_LOOT_MAX_LINES = 2_000;
const EMPTY: LootItem[] = [];
const KINDS = new Set<string>(LOOT_KINDS.map((item) => item.id));
let items: LootItem[] = EMPTY;
let loaded = false;
let seq = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function kindOf(value: unknown): LootKind | null {
  if (value === "hash") return "nt";
  return typeof value === "string" && KINDS.has(value) ? (value as LootKind) : null;
}

function valid(value: unknown): value is LootItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<LootItem> & { kind?: unknown };
  const kind = kindOf(row.kind);
  if (!kind || typeof row.id !== "string" || typeof row.user !== "string" || typeof row.secret !== "string") return false;
  return true;
}

function normalise(value: LootItem & { kind?: unknown }): LootItem {
  const kind = kindOf((value as { kind?: unknown }).kind) ?? "pass";
  const boxes = Array.isArray(value.boxes) ? value.boxes.filter((id) => typeof id === "string") : [];
  return {
    id: value.id,
    user: value.user,
    secret: value.secret,
    kind,
    note: typeof value.note === "string" ? value.note : "",
    boxes,
    pass: typeof value.pass === "string" ? value.pass : "",
    locked: value.locked === true,
  };
}

/** Lenient read. A bad row is dropped so one corrupt item does not wipe the rest. */
export function parseStoredLoot(value: unknown): LootItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(valid).map((row) => normalise(row)).slice(0, LOOT_LIMIT);
}

function readLoot(): LootItem[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return parseStoredLoot(parsed);
  } catch {
    return [];
  }
}

function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  items = readLoot();
}

function save(next: LootItem[]) {
  items = next.slice(0, LOOT_LIMIT);
  if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(items));
  emit();
}

const USER_NAME = /^[A-Za-z0-9][A-Za-z0-9._$@-]{0,64}$/;
const SHA512CRYPT = /^\$6\$(?:rounds=\d{1,9}\$)?[./0-9A-Za-z]{1,16}\$[./0-9A-Za-z]{86}$/;
const MD5CRYPT = /^\$1\$[./0-9A-Za-z]{0,8}\$[./0-9A-Za-z]{22}$/;
const DCC2 = /^\$DCC2\$\d{1,9}#[^#\s]{1,128}#[0-9a-fA-F]{32}$/;

function accountName(raw: string): string {
  const tail = raw.trim().split(/[\\/]/).pop() ?? "";
  return USER_NAME.test(tail) ? tail : "";
}

function normalizeDcc(value: string): string {
  return value.trim().replace(/^\$dcc2\$/i, "$DCC2$");
}

function splitWindowsHash(secret: string): { user: string; lm: string; nt: string } | null {
  const pair = secret.match(/^([0-9a-fA-F]{32}):([0-9a-fA-F]{32})$/);
  if (pair) return { user: "", lm: pair[1], nt: pair[2] };
  const dump = secret.match(/^([^:\r\n]+):\d+:([0-9a-fA-F]{32}):([0-9a-fA-F]{32})(?::|$)/);
  if (dump) return { user: dump[1], lm: dump[2], nt: dump[3] };
  return null;
}

/** Pull a username and the hash out of a pasted tool line. The typed user wins when it is already filled in. */
export function parseLootPaste(raw: string, kind: LootKind): { user: string; secret: string; kind: LootKind } {
  const secret = kind === "user" ? "" : raw.replace(/\r\n/g, "\n").trim();
  if (kind === "user" || kind === "sshkey") return { user: "", secret, kind };

  const lsassyPair = secret.match(/^([A-Za-z0-9][A-Za-z0-9.-]{0,80})\\([A-Za-z0-9][A-Za-z0-9._$@-]{0,64})[ \t]+([0-9a-fA-F]{32}):([0-9a-fA-F]{32})$/);
  if (lsassyPair) {
    const next = kind === "lm" ? "lm" : "nt";
    return { user: lsassyPair[2], secret: next === "lm" ? lsassyPair[3] : lsassyPair[4], kind: next };
  }
  const lsassy = secret.match(/^([A-Za-z0-9][A-Za-z0-9.-]{0,80})\\([A-Za-z0-9][A-Za-z0-9._$@-]{0,64})[ \t]+([0-9a-fA-F]{32})$/);
  if (lsassy) return { user: lsassy[2], secret: lsassy[3], kind: "nt" };

  const dccNamed = secret.match(/^(?:([A-Za-z0-9][A-Za-z0-9.-]{0,80})\/)?([A-Za-z0-9][A-Za-z0-9._$@-]{0,64}):(\$DCC2\$\S+)$/i);
  if (dccNamed) return { user: dccNamed[2], secret: normalizeDcc(dccNamed[3]), kind: "dcc2" };
  if (/^\$DCC2\$/i.test(secret)) return { user: "", secret: normalizeDcc(secret), kind: "dcc2" };

  const shadow = secret.match(/^([^:\s]+):(\$(6|1)\$.+)$/);
  if (shadow) {
    const body = shadow[2].split(":")[0] ?? shadow[2];
    const cryptKind = shadow[3] === "6" ? "sha512crypt" : "md5crypt";
    if ((cryptKind === "sha512crypt" ? SHA512CRYPT : MD5CRYPT).test(body)) return { user: shadow[1], secret: body, kind: cryptKind };
  }
  if (SHA512CRYPT.test(secret)) return { user: "", secret, kind: "sha512crypt" };
  if (MD5CRYPT.test(secret)) return { user: "", secret, kind: "md5crypt" };

  const split = splitWindowsHash(secret);
  if (split) {
    const next = kind === "lm" ? "lm" : "nt";
    return { user: split.user, secret: next === "lm" ? split.lm : split.nt, kind: next };
  }
  return { user: "", secret, kind };
}

function secretOk(kind: LootKind, secret: string): string | null {
  if (kind === "user") return secret === "" ? null : "A user has no secret. Leave that box empty.";
  if (kind === "sshkey") return sshKeyOk(secret);
  if (/[\r\n\0]/.test(secret)) return "The secret is one line.";
  if (kind === "pass") return secret.length >= 1 && secret.length <= 128 ? null : "The password is one line.";
  if (kind === "nt" || kind === "lm" || kind === "md5") return /^[0-9a-fA-F]{32}$/.test(secret) ? null : "That hash is 32 hex characters.";
  if (kind === "sha1") return /^[0-9a-fA-F]{40}$/.test(secret) ? null : "SHA1 is 40 hex characters.";
  if (kind === "sha256") return /^[0-9a-fA-F]{64}$/.test(secret) ? null : "SHA256 is 64 hex characters.";
  if (kind === "sha512") return /^[0-9a-fA-F]{128}$/.test(secret) ? null : "SHA512 is 128 hex characters.";
  if (kind === "bcrypt") return /^\$2[aby]\$/.test(secret) && secret.length <= 80 ? null : "bcrypt starts with $2a$, $2b$, or $2y$.";
  if (kind === "dcc2") return DCC2.test(secret) ? null : "DCC2 starts with $DCC2$, then the rounds, the name, and 32 hex characters.";
  if (kind === "sha512crypt") return SHA512CRYPT.test(secret) ? null : "sha512crypt starts with $6$.";
  if (kind === "md5crypt") return MD5CRYPT.test(secret) ? null : "md5crypt starts with $1$.";
  if (kind === "netntlmv2") return secret.includes("::") && secret.length >= 20 && secret.length <= 2000 ? null : "NetNTLMv2 is the whole line, with the double colon.";
  if (kind === "asrep") return /krb5asrep/i.test(secret) && secret.length <= 2000 ? null : "AS-REP is the hashcat line, the one containing krb5asrep.";
  if (kind === "tgs") return /krb5tgs/i.test(secret) && secret.length <= 2000 ? null : "A TGS is the hashcat line, the one containing krb5tgs.";
  return "That kind is not one this list stores.";
}

function sshKeyOk(secret: string): string | null {
  if (secret.includes("\0") || secret.length < 40 || secret.length > 16000) {
    return "Paste the private key, including the BEGIN and END lines.";
  }
  if (/^ssh-(rsa|ed25519|dss|ecdsa)\s/.test(secret)) return "That is a public key. Paste the private key.";
  const begin = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(secret);
  const end = /-----END [A-Z0-9 ]*PRIVATE KEY-----/.test(secret);
  if (begin && end) return null;
  if (/^PuTTY-User-Key-File-/.test(secret)) return null;
  return "Paste the private key, including the BEGIN and END lines.";
}

export function subscribeLoot(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLoot(): LootItem[] {
  ensure();
  return items;
}

export function getLootServer(): LootItem[] {
  return EMPTY;
}

export function lootLabel(kind: LootKind): string {
  return LOOT_KINDS.find((item) => item.id === kind)?.label ?? kind;
}

/** First eight characters of a hash, then an ellipsis when the rest is still there. */
export function lootPreview(secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) return "";
  return trimmed.length > 8 ? `${trimmed.slice(0, 8)}…` : trimmed;
}

/** Dropdown text: user, kind, and a short hash so two hashes for one user stay distinct. */
export function lootOptionText(item: { user: string; kind: LootKind; secret: string }): string {
  const who = item.user || "no user";
  const label = lootLabel(item.kind);
  if (!isHashKind(item.kind) || !item.secret) return `${who} · ${label}`;
  return `${who} · ${label} · ${lootPreview(item.secret)}`;
}

/** The line John wants. Hashcat keeps the stored secret, which has no username in front. */
export function johnHashLine(item: { user: string; kind: LootKind; secret: string }): string {
  const secret = item.secret.trim();
  const who = item.user.trim();
  if (item.kind === "nt") {
    const hex = secret.toLowerCase();
    return who ? `${who}:$NT$${hex}` : `$NT$${hex}`;
  }
  if (item.kind === "lm") {
    const hex = secret.toLowerCase();
    return who ? `${who}:${hex}` : hex;
  }
  if (item.kind === "md5" || item.kind === "sha1" || item.kind === "sha256" || item.kind === "sha512") return secret.toLowerCase();
  if ((item.kind === "sha512crypt" || item.kind === "md5crypt" || item.kind === "bcrypt") && who && !secret.startsWith(`${who}:`)) return `${who}:${secret}`;
  return secret;
}

export type LootPullTarget = "winrm" | "nxc" | "impacket" | "ad" | "hashcat" | "john" | "adhour" | "identify" | "smb" | "rdp";

export type LootPull = {
  user: string;
  password: string;
  hash: string;
  auth: "" | "pass" | "hash" | "key";
  kerberos: false;
  hashcatMode: string;
  johnFormat: string;
  johnJob: "" | "hash" | "ssh";
  johnLine: string;
  pasted: string;
};

/** What a builder fills in when a saved row is picked. An NT hash switches auth to hash and clears the password. */
export function lootPull(item: Pick<LootItem, "user" | "kind" | "secret">, target: LootPullTarget): LootPull {
  const base: LootPull = {
    user: item.user,
    password: "",
    hash: "",
    auth: "",
    kerberos: false,
    hashcatMode: LOOT_HASHCAT[item.kind] ?? "",
    johnFormat: LOOT_JOHN[item.kind] ?? "",
    johnJob: "",
    johnLine: "",
    pasted: item.secret,
  };
  if (item.kind === "sshkey") return { ...base, auth: "key", johnJob: "ssh", pasted: "" };
  if (item.kind === "user") return base;
  if (item.kind === "pass") return { ...base, password: item.secret, auth: "pass" };
  const line = johnHashLine(item);
  const passable = item.kind === "nt";
  return {
    ...base,
    hash: passable ? item.secret : "",
    auth: passable ? "hash" : "",
    johnJob: "hash",
    johnLine: line,
    pasted: target === "john" ? line : item.secret,
  };
}

/** Every saved username, password, or hash of one type. Duplicates are dropped. */
export function lootLines(kind: "user" | "pass" | LootKind): string[] {
  const rows = getLoot();
  const found = new Set<string>();
  if (kind === "user") {
    for (const item of rows) if (item.user) found.add(item.user);
  } else if (kind === "pass") {
    for (const item of rows) {
      if (item.kind === "pass" && item.secret) found.add(item.secret);
      if (item.kind === "sshkey" && item.pass) found.add(item.pass);
    }
  } else {
    for (const item of rows) if (item.kind === kind && item.secret && item.kind !== "sshkey") found.add(item.secret);
  }
  return [...found];
}

/** Every saved hash, of every crackable kind. Duplicates are dropped. Passwords and keys are not included. */
export function lootHashLines(): string[] {
  const found = new Set<string>();
  for (const item of getLoot()) if (isHashKind(item.kind) && item.secret) found.add(item.secret);
  return [...found];
}

export function addLoot(input: { user: string; secret: string; kind: LootKind; note: string; boxes?: string[]; pass?: string; locked?: boolean }): { error: string } | null {
  let user = input.user.trim();
  const parsed = parseLootPaste(input.secret, input.kind);
  const secret = parsed.secret;
  const kind = parsed.kind;
  const pass = kind === "sshkey" ? (input.pass ?? "").trim() : "";
  const locked = kind === "sshkey" && input.locked === true;
  if (!user) {
    const found = accountName(parsed.user);
    if (found) user = found;
  }
  const note = input.note.trim().slice(0, 80);
  if (kind === "user" && !USER_NAME.test(user)) return { error: "The user is the account name." };
  if (user && !USER_NAME.test(user)) return { error: "The user is the account name, or leave it empty." };
  const bad = secretOk(kind, secret);
  if (bad) return { error: bad };
  if (pass.length > 128 || /[\r\n\0]/.test(pass)) return { error: "The key password is one line, or leave it empty." };
  ensure();
  const boxes = (input.boxes ?? []).filter((id) => typeof id === "string").slice(0, 12);
  save([{ id: `loot-${Date.now().toString(36)}-${seq++}`, user, secret, kind, note, boxes, pass, locked }, ...getLoot()]);
  return null;
}

export function removeLoot(id: string) {
  ensure();
  save(getLoot().filter((item) => item.id !== id));
}

export function clearLoot() {
  ensure();
  save([]);
}

/** Replace every loot row. Used by a desk backup restore. */
export function replaceLoot(value: unknown): LootItem[] {
  ensure();
  const next = parseStoredLoot(value);
  save(next);
  return next;
}

/** Re-read loot from storage and tell open panels. */
export function reloadLoot(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  items = readLoot();
  emit();
}

export function linkLoot(id: string, boxId: string) {
  ensure();
  save(getLoot().map((item) => (item.id === id && !item.boxes.includes(boxId) ? { ...item, boxes: [...item.boxes, boxId] } : item)));
}

export function unlinkLoot(id: string, boxId: string) {
  ensure();
  save(getLoot().map((item) => (item.id === id ? { ...item, boxes: item.boxes.filter((box) => box !== boxId) } : item)));
}

export function unlinkBox(boxId: string) {
  ensure();
  save(getLoot().map((item) => ({ ...item, boxes: item.boxes.filter((box) => box !== boxId) })));
}

/** Writes id_rsa, then the ssh command. The key password is not in this script. */
export function sshKeyScript(item: LootItem): string {
  const who = item.user || "<user>";
  return [`cat > id_rsa << 'EOF'`, item.secret.trim(), "EOF", "chmod 600 id_rsa", `ssh -i id_rsa '${who}'@<ip>`].join("\n");
}

export function setLootLocked(id: string, locked: boolean) {
  ensure();
  save(getLoot().map((item) => (item.id === id && item.kind === "sshkey" ? { ...item, locked } : item)));
}

export function setLootPass(id: string, pass: string): { error: string } | null {
  const raw = pass.trim();
  const shown = raw.match(/^[A-Za-z0-9._-]+\.(?:key|hash):([\s\S]+)$/);
  const next = shown ? shown[1] : raw;
  if (next.length < 1 || next.length > 128 || /[\r\n\0]/.test(next)) return { error: "The key password is one line." };
  ensure();
  const item = getLoot().find((row) => row.id === id && row.kind === "sshkey");
  if (!item) return { error: "That key is no longer in the list." };
  save(getLoot().map((row) => (row.id === id ? { ...row, pass: next } : row)));
  return null;
}

const WORDLIST = /^[A-Za-z0-9_./:@+=,~-]{1,200}$/;

/** ssh2john, then john, then --show. A PuTTY key uses putty2john instead. */
export function sshCrackSteps(item: LootItem, wordlist: string): { steps: { kind: string; name?: string; text?: string; bin?: string; args?: string[] }[]; command: string } | { error: string } {
  if (item.kind !== "sshkey" || !item.locked) return { error: "Tick the box when the key asks for a password." };
  if (item.pass) return { error: "This key already has a password. There is nothing to crack." };
  const list = wordlist.trim();
  if (!WORDLIST.test(list) || list.split("/").includes("..")) return { error: "The wordlist is rockyou, found.txt, or one path." };
  const base = `${item.id.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 24) || "key"}-${Date.now().toString(36)}`;
  const keyName = `${base}.key`;
  const hashName = `${base}.hash`;
  const bin = item.secret.startsWith("PuTTY-User-Key-File-") ? "putty2john" : "ssh2john";
  const keyText = item.secret.endsWith("\n") ? item.secret : `${item.secret}\n`;
  const steps = [
    { kind: "write", name: keyName, text: keyText },
    { kind: "exec-to-file", bin, args: [keyName], name: hashName },
    { kind: "exec", bin: "john", args: [`--wordlist=${list}`, hashName] },
    { kind: "exec", bin: "john", args: ["--show", hashName] },
  ];
  const command = `${bin} ${keyName} > ${hashName}\njohn --wordlist=${list} ${hashName}\njohn --show ${hashName}`;
  return { steps, command };
}

export type BulkLootMode = "user" | "pass" | "pair";

export type BulkLootEntry = {
  user: string;
  secret: string;
  kind: "user" | "pass";
};

export type BulkLootParse = {
  entries: BulkLootEntry[];
  invalid: number;
};

export type BulkLootPlan = {
  entries: BulkLootEntry[];
  duplicates: number;
  invalid: number;
  overflow: number;
};

export type BulkLootCounts = {
  added: number;
  duplicates: number;
  invalid: number;
  overflow: number;
};

function bulkTooBig(text: string): string | null {
  if (text.length > BULK_LOOT_MAX_CHARS) {
    return "That list is too big. Use a short .txt file. Rockyou belongs in Hydra.";
  }
  return null;
}

function bulkEntry(line: string, mode: BulkLootMode): BulkLootEntry | null {
  if (mode === "user") {
    return USER_NAME.test(line) ? { user: line, secret: "", kind: "user" } : null;
  }
  if (mode === "pass") {
    return secretOk("pass", line) === null ? { user: "", secret: line, kind: "pass" } : null;
  }
  const cut = line.indexOf(":");
  if (cut <= 0) return null;
  const user = line.slice(0, cut).trim();
  const secret = line.slice(cut + 1).trim();
  if (!USER_NAME.test(user) || secretOk("pass", secret) !== null) return null;
  return { user, secret, kind: "pass" };
}

/** Split a paste or a .txt file into loot rows.
 *  Blank lines are dropped. User and pair lists skip a line that starts with #.
 *  Password lists keep that line, because a password can start with #.
 *  A pair splits on the first colon, so a colon inside the password stays. */
export function parseBulkLoot(text: string, mode: BulkLootMode): BulkLootParse | { error: string } {
  const tooBig = bulkTooBig(text);
  if (tooBig) return { error: tooBig };
  const body = text.replace(/^\uFEFF/, "");
  const entries: BulkLootEntry[] = [];
  let invalid = 0;
  let rows = 0;
  for (const raw of body.split(/\r?\n/)) {
    rows += 1;
    if (rows > BULK_LOOT_MAX_LINES) {
      return { error: "That list is over 2,000 lines. Paste a short list. Rockyou belongs in Hydra." };
    }
    const line = raw.trim();
    if (!line) continue;
    if (mode !== "pass" && line.startsWith("#")) continue;
    const entry = bulkEntry(line, mode);
    if (!entry) {
      invalid += 1;
      continue;
    }
    entries.push(entry);
  }
  return { entries, invalid };
}

function rememberSaved(mode: BulkLootMode, existing: Pick<LootItem, "user" | "secret" | "kind" | "pass">[]): Set<string> {
  const taken = new Set<string>();
  for (const item of existing) {
    if (mode === "user") {
      if (item.user) taken.add(item.user);
      continue;
    }
    if (mode === "pass") {
      if (item.kind === "pass" && item.secret) taken.add(item.secret);
      if (item.kind === "sshkey" && item.pass) taken.add(item.pass);
      continue;
    }
    if (item.kind === "pass" && item.user && item.secret) taken.add(`${item.user}\0${item.secret}`);
  }
  return taken;
}

function bulkKey(mode: BulkLootMode, entry: BulkLootEntry): string {
  if (mode === "user") return entry.user;
  if (mode === "pass") return entry.secret;
  return `${entry.user}\0${entry.secret}`;
}

/** Drop rows that are already saved, or that repeat earlier in the same paste.
 *  Users match the Users list. Passwords match the Passwords list, including a key passphrase.
 *  A pair matches the same username and the same password. New rows stop at the loot cap. */
export function planBulkLoot(
  text: string,
  mode: BulkLootMode,
  existing: Pick<LootItem, "user" | "secret" | "kind" | "pass">[],
): BulkLootPlan | { error: string } {
  const parsed = parseBulkLoot(text, mode);
  if ("error" in parsed) return parsed;
  const taken = rememberSaved(mode, existing);
  const entries: BulkLootEntry[] = [];
  let duplicates = 0;
  let overflow = 0;
  const room = Math.max(0, LOOT_LIMIT - existing.length);
  for (const entry of parsed.entries) {
    const key = bulkKey(mode, entry);
    if (taken.has(key)) {
      duplicates += 1;
      continue;
    }
    if (entries.length >= room) {
      overflow += 1;
      continue;
    }
    taken.add(key);
    entries.push(entry);
  }
  return { entries, duplicates, invalid: parsed.invalid, overflow };
}

function countWord(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function bulkLootStatus(mode: BulkLootMode, counts: BulkLootCounts): string {
  const noun =
    mode === "user"
      ? counts.added === 1
        ? "user"
        : "users"
      : mode === "pass"
        ? counts.added === 1
          ? "password"
          : "passwords"
        : counts.added === 1
          ? "pair"
          : "pairs";
  const notes: string[] = [];
  if (counts.duplicates > 0) notes.push(`${countWord(counts.duplicates, "duplicate", "duplicates")} skipped`);
  if (counts.invalid > 0) notes.push(`${countWord(counts.invalid, "invalid line", "invalid lines")} skipped`);
  if (counts.overflow === 1) notes.push(`1 was not added, the list holds ${LOOT_LIMIT}`);
  else if (counts.overflow > 0) notes.push(`${counts.overflow} were not added, the list holds ${LOOT_LIMIT}`);
  const extra = notes.length > 0 ? ` (${notes.join(", ")})` : "";
  return `Added ${counts.added} ${noun}${extra}.`;
}

function emptyBulkError(mode: BulkLootMode): string {
  if (mode === "user") return "Paste one username per line, or load a .txt file.";
  if (mode === "pass") return "Paste one password per line, or load a .txt file.";
  return "Paste one user:password per line, or load a .txt file.";
}

/** Save a pasted or uploaded list. Passwords stay passwords, even when the line looks like a hash. */
export function importBulkLoot(text: string, mode: BulkLootMode): { error: string } | { status: string; added: number } {
  ensure();
  const plan = planBulkLoot(text, mode, getLoot());
  if ("error" in plan) return plan;
  if (plan.entries.length === 0 && plan.duplicates === 0 && plan.invalid === 0 && plan.overflow === 0) {
    return { error: emptyBulkError(mode) };
  }
  if (plan.entries.length > 0) {
    const stamp = Date.now().toString(36);
    const next: LootItem[] = plan.entries.map((entry) => ({
      id: `loot-${stamp}-${seq++}`,
      user: entry.user,
      secret: entry.secret,
      kind: entry.kind,
      note: "",
      boxes: [],
      pass: "",
      locked: false,
    }));
    save([...next, ...getLoot()]);
  }
  const added = plan.entries.length;
  return {
    added,
    status: bulkLootStatus(mode, {
      added,
      duplicates: plan.duplicates,
      invalid: plan.invalid,
      overflow: plan.overflow,
    }),
  };
}
