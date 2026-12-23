import { cappedInt, finishCommand, flagsAllowed, hostOrIp, portNumber, quoteArg } from "./scope-target.ts";

export type SmbTool = "enum4linux-ng" | "smbclient" | "smbmap" | "rpcclient";
export type SmbAuth = "null" | "guest" | "creds" | "hash";
export type SmbClientAction = "list" | "connect";
export type SmbMapAction = "shares" | "list" | "recurse" | "find" | "download" | "upload";

export const SMBCLIENT_PRESETS = [
  { id: "ls", label: "ls", command: "ls" },
  { id: "dir", label: "dir", command: "dir" },
  { id: "pwd", label: "pwd", command: "pwd" },
  { id: "recurse", label: "recurse;ls", command: "recurse;ls" },
  { id: "recurse-ls", label: "prompt OFF; recurse ON; ls", command: "prompt OFF; recurse ON; ls" },
  { id: "mget", label: "prompt OFF; recurse ON; mget *", command: "prompt OFF; recurse ON; mget *" },
] as const;

const SMB_FLAGS: Record<SmbTool, Set<string>> = {
  "enum4linux-ng": new Set(["-A", "-u", "-p"]),
  smbclient: new Set(["-N", "-L", "-U", "-W", "-p", "-c", "--pw-nt-hash"]),
  smbmap: new Set(["-H", "-u", "-p", "-d", "-P", "-r", "-R", "-A", "--depth", "--download", "--upload"]),
  rpcclient: new Set(["-U", "-N", "--pw-nt-hash"]),
};

const SMBCLIENT_VERBS = new Set(["ls", "dir", "pwd", "cd", "get", "mget", "more", "recurse", "prompt", "mask", "allinfo"]);
const WORKGROUP = /^[A-Za-z0-9][A-Za-z0-9.-]{0,63}$/;
const SHARE = /^[A-Za-z0-9$._-]{1,40}$/;
const REL_PATH = /^[A-Za-z0-9$._\\/ -]{1,120}$/;
const PATTERN = /^[A-Za-z0-9.*?_-]{1,40}$/;
const LOCAL_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;
const CMD_ARG = /^[A-Za-z0-9.*?_./\\-]+$/;

export type SmbEnumInput = {
  tool: SmbTool;
  auth: SmbAuth;
  target: string;
  user: string;
  password: string;
  share: string;
  examOn: boolean;
  action?: string;
  command?: string;
  workgroup?: string;
  domain?: string;
  port?: string;
  path?: string;
  pattern?: string;
  depth?: string;
  download?: string;
  upload?: string;
  uploadDest?: string;
};

function optionalPort(value: string | undefined): string | null | undefined {
  const text = (value ?? "").trim();
  if (!text) return undefined;
  return portNumber(text);
}

function optionalWorkgroup(value: string | undefined): string | null | undefined {
  const text = (value ?? "").trim();
  if (!text) return undefined;
  return WORKGROUP.test(text) ? text : null;
}

function shareName(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  return SHARE.test(text) ? text : null;
}

function relativePath(value: string | undefined): string | null | undefined {
  const text = (value ?? "").trim().replace(/\\/g, "/");
  if (!text) return undefined;
  if (text.includes("..") || text.startsWith("/") || text.startsWith("-")) return null;
  return REL_PATH.test(text) ? text : null;
}

function shareAndPath(share: string, path: string | undefined): string | { error: string } {
  const name = shareName(share);
  if (!name) return { error: "The share name is letters, numbers, and $." };
  const rest = relativePath(path);
  if (rest === null) return { error: "The path stays inside the share. Letters, numbers, dots, slashes, and spaces. No ... No leading dash." };
  return rest ? `${name}/${rest}` : name;
}

function remoteFile(share: string, path: string | undefined, download: string | undefined): string | { error: string } {
  const given = (download ?? "").trim();
  if (given) {
    const cleaned = given.replace(/\\/g, "/");
    if (cleaned.includes("..") || cleaned.startsWith("/") || cleaned.startsWith("-") || !REL_PATH.test(cleaned)) {
      return { error: "The download path is share/file. Letters, numbers, dots, slashes. No ... No leading dash." };
    }
    if (!cleaned.includes("/")) return { error: "The download path is share/file, such as Users/Public/notes.txt." };
    return cleaned;
  }
  const joined = shareAndPath(share, path);
  if (typeof joined !== "string") return joined;
  if (!joined.includes("/")) return { error: "Download needs a file inside the share, such as notes.txt." };
  return joined;
}

function localUpload(value: string | undefined): string | null {
  const text = (value ?? "").trim();
  if (!LOCAL_FILE.test(text)) return null;
  return text;
}

function smbclientCommand(value: string | undefined): string | null | undefined {
  const text = (value ?? "").trim();
  if (!text) return undefined;
  if (text.length > 120) return null;
  if (/['"`$;&|<>\\\n\r!]/.test(text.replace(/;/g, ""))) return null;
  if (text.includes("..") || text.includes("!")) return null;
  const parts = text.split(";").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > 6) return null;
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const verb = tokens[0] ?? "";
    if (!SMBCLIENT_VERBS.has(verb)) return null;
    if (tokens.slice(1).some((token) => !CMD_ARG.test(token) || token.startsWith("-"))) return null;
    if (verb === "prompt" || verb === "recurse") {
      if (tokens.length > 2) return null;
      if (tokens.length === 2 && tokens[1] !== "ON" && tokens[1] !== "OFF") return null;
    }
    if ((verb === "ls" || verb === "dir" || verb === "pwd" || verb === "allinfo") && tokens.length > 2) return null;
    if ((verb === "cd" || verb === "get" || verb === "more" || verb === "mask") && tokens.length !== 2) return null;
    if (verb === "mget" && (tokens.length < 2 || tokens.length > 3)) return null;
  }
  return parts.join("; ");
}

function loginBits(input: SmbEnumInput, hashAuth: boolean, creds: boolean, user: string, password: string) {
  const login = input.auth === "guest" ? "guest%" : creds ? `${user}%${password}` : "";
  return { login, hashAuth };
}

export function smbEnumPlan(input: SmbEnumInput): { command: string; why: string } | { error: string } {
  const host = hostOrIp(input.target);
  if (!host) return { error: "The target is one IPv4 address or one host name. No leading zeros." };
  const hashAuth = input.auth === "hash";
  const creds = input.auth === "creds" || hashAuth;
  const user = input.user.trim();
  const password = hashAuth ? input.password.trim().toLowerCase() : input.password;
  if (hashAuth && (input.tool === "enum4linux-ng" || input.tool === "smbmap")) {
    return { error: "This tool takes a password. smbclient and rpcclient take the NT hash. nxc uses -H." };
  }
  if (creds && !/^[A-Za-z0-9][A-Za-z0-9._@\\-]{0,63}$/.test(user)) return { error: "The user is one account name. It cannot start with a dash." };
  if (hashAuth && !/^[0-9a-f]{32}$/.test(password)) return { error: "The hash is the NT half, 32 hex characters." };
  if (input.auth === "creds" && (password.length === 0 || password.length > 80 || /[\n\r']/.test(password) || password.startsWith("-"))) {
    return { error: "The password is one line, with no quotes, and it cannot start with a dash." };
  }
  if ((input.tool === "smbclient" || input.tool === "rpcclient") && creds && password.includes("%")) {
    return { error: "A % in the password splits smbclient's user%password form. Use smbmap, which takes -p on its own." };
  }
  if (/rockyou/i.test(password) || /rockyou/i.test(user)) return { error: "Rockyou does not belong here. Use a password you already found." };
  const share = input.share.trim();
  if (share && !SHARE.test(share)) return { error: "The share name is letters, numbers, and $." };

  const port = optionalPort(input.port);
  if (port === null) return { error: "The port is 1 to 65535." };
  const workgroup = optionalWorkgroup(input.workgroup ?? input.domain);
  if (workgroup === null) return { error: "The workgroup or domain is one name. Letters, numbers, dots, and hyphens." };

  const args: string[] = [];
  if (input.tool === "enum4linux-ng") {
    args.push("enum4linux-ng", "-A");
    if (creds) args.push("-u", user, "-p", password);
    args.push(host);
  } else if (input.tool === "smbclient") {
    const built = smbclientArgs(input, host, hashAuth, creds, user, password, share, port, workgroup);
    if ("error" in built) return built;
    args.push(...built.args);
  } else if (input.tool === "smbmap") {
    const built = smbmapArgs(input, host, creds, user, password, share, port, workgroup);
    if ("error" in built) return built;
    args.push(...built.args);
  } else {
    const login = input.auth === "guest" ? "guest%" : creds ? `${user}%${password}` : "";
    args.push("rpcclient", "-U", login);
    if (hashAuth) args.push("--pw-nt-hash");
    else if (input.auth !== "guest") args.push("-N");
    args.push(host);
  }
  const unknown = flagsAllowed(args.slice(1), SMB_FLAGS[input.tool]);
  if (unknown) return { error: `${input.tool} flag ${unknown} is not on the allow-list.` };
  const built = finishCommand(args.map(quoteArg).join(" "), input.examOn);
  if ("error" in built) return built;
  return { command: built.command, why: smbWhy(input, hashAuth) };
}

function smbclientArgs(
  input: SmbEnumInput,
  host: string,
  hashAuth: boolean,
  creds: boolean,
  user: string,
  password: string,
  share: string,
  port: string | undefined,
  workgroup: string | undefined,
): { args: string[] } | { error: string } {
  const action = (input.action ?? "").trim();
  if (action && action !== "list" && action !== "connect") return { error: "smbclient lists shares or connects to one share." };
  const command = smbclientCommand(input.command);
  if (command === null) return { error: "The -c line is smbclient commands such as ls, recurse;ls, or get notes.txt. No shell characters." };
  const list = action === "list" || (!action && input.auth === "null" && !share);
  if (action === "connect" && !share) return { error: "Connecting needs a share name." };
  if (list && command) return { error: "A -c command runs after smbclient is inside a share. List shares first, then connect." };
  const { login } = loginBits(input, hashAuth, creds, user, password);
  const args: string[] = [];
  if (list) {
    if (!action && input.auth === "null" && !share) {
      args.push("smbclient", "-N", "-L", `//${host}/`);
    } else {
      args.push("smbclient", "-L", `//${host}/`);
      if (input.auth === "null") args.push("-N");
      else {
        args.push("-U", login);
        if (hashAuth) args.push("--pw-nt-hash");
      }
    }
  } else if (!action) {
    const where = share ? `//${host}/${share}` : `//${host}/`;
    args.push("smbclient", where, "-U", login);
    if (hashAuth) args.push("--pw-nt-hash");
    if (input.auth === "null") args.push("-N");
  } else {
    args.push("smbclient", `//${host}/${share}`);
    if (input.auth === "null") args.push("-N");
    else {
      args.push("-U", login);
      if (hashAuth) args.push("--pw-nt-hash");
    }
  }
  if (workgroup) args.push("-W", workgroup);
  if (port) args.push("-p", port);
  if (command) args.push("-c", command);
  return { args };
}

function smbmapArgs(
  input: SmbEnumInput,
  host: string,
  creds: boolean,
  user: string,
  password: string,
  share: string,
  port: string | undefined,
  workgroup: string | undefined,
): { args: string[] } | { error: string } {
  const action = (input.action ?? "").trim() || "shares";
  if (!["shares", "list", "recurse", "find", "download", "upload"].includes(action)) {
    return { error: "smbmap lists shares, lists a directory, walks a share, finds a name, downloads, or uploads." };
  }
  const login = input.auth === "guest" ? "guest" : creds ? user : "";
  const secret = input.auth === "guest" ? "" : creds ? password : "";
  const args: string[] = ["smbmap", "-H", host, "-u", login, "-p", secret];
  if (workgroup) args.push("-d", workgroup);
  if (port) args.push("-P", port);

  if (!(input.action ?? "").trim()) return { args };

  if (action === "shares") return { args };

  if (action === "list" || action === "recurse") {
    const where = shareAndPath(share, input.path);
    if (typeof where !== "string") return where;
    args.push(action === "list" ? "-r" : "-R", where);
    if (action === "recurse") {
      const depthText = (input.depth ?? "").trim();
      if (depthText) {
        const depth = cappedInt(depthText, 1, 10);
        if (!depth) return { error: "The recurse depth is 1 to 10." };
        args.push("--depth", depth);
      }
    }
    return { args };
  }

  if (action === "find") {
    const pattern = (input.pattern ?? "").trim();
    if (!PATTERN.test(pattern) || pattern.startsWith("-")) return { error: "The filename pattern is letters, numbers, *, ?, dots, and dashes." };
    if (share) {
      const where = shareAndPath(share, input.path);
      if (typeof where !== "string") return where;
      args.push("-r", where);
    }
    args.push("-A", pattern);
    return { args };
  }

  if (action === "download") {
    const remote = remoteFile(share, input.path, input.download);
    if (typeof remote !== "string") return remote;
    args.push("--download", remote);
    return { args };
  }

  const local = localUpload(input.upload);
  if (!local) return { error: "The upload file is one local name, such as notes.txt. No path and no leading dash." };
  const destGiven = (input.uploadDest ?? "").trim();
  const dest = destGiven
    ? (() => {
        const cleaned = destGiven.replace(/\\/g, "/");
        if (cleaned.includes("..") || cleaned.startsWith("/") || cleaned.startsWith("-") || !REL_PATH.test(cleaned) || !cleaned.includes("/")) {
          return { error: "The upload destination is share/file. Letters, numbers, dots, slashes. No ..." };
        }
        return cleaned;
      })()
    : shareAndPath(share, input.path);
  if (typeof dest !== "string") return dest;
  if (!dest.includes("/")) return { error: "Upload needs a destination inside the share, such as notes.txt." };
  args.push("--upload", local, dest);
  return { args };
}

function smbWhy(input: SmbEnumInput, hashAuth: boolean): string {
  if (input.tool === "enum4linux-ng") {
    return "-A is the full safe listing: users, shares, groups, and the policy. A null run that prints users means the host still answers anonymously. A credentialed run is the same listing with the account you already have.";
  }
  if (input.tool === "smbclient") {
    if (hashAuth) {
      return "--pw-nt-hash tells smbclient the secret is an NT hash, not a password. -U is still user%hash. This is the same hash nxc would pass with -H.";
    }
    const action = (input.action ?? "").trim();
    if (action === "list" || (!action && input.auth === "null" && !input.share.trim())) {
      return "-N is no password. -L lists shares. -W is the workgroup or domain. -p is the port when it is not 445. Guest is the account name guest with an empty password.";
    }
    if ((input.command ?? "").trim()) {
      return "-c runs smbclient commands and then exits. ls lists the share. recurse;ls walks it. get copies one file. prompt OFF; recurse ON; mget * copies a tree without asking.";
    }
    return "-N is no password. With a share name you are inside that share, and ls is the next thing you type. -W is the workgroup or domain. Guest is the account name guest with an empty password.";
  }
  if (input.tool === "smbmap") {
    const action = (input.action ?? "").trim() || "shares";
    if (action === "list") return "-r lists one share directory. READ on a share is worth opening in smbclient. -d is the domain. -P is the port when it is not 445.";
    if (action === "recurse") return "-R walks the share. --depth stops the walk. A hit is a file name worth downloading, not a reason to recurse every share.";
    if (action === "find") return "-A is a filename pattern. smbmap prints matching names. Download one file after you see it.";
    if (action === "download") return "--download copies one remote file. The path is share/file. Keep the copy under the working directory.";
    if (action === "upload") return "--upload copies one local file onto a share you can write. The destination is share/file.";
    return "-H is the host. -u and -p are the account. READ on a share is worth opening in smbclient. An empty user and password is the null session. -d is the domain. -P is the port.";
  }
  if (hashAuth) return "--pw-nt-hash tells rpcclient the secret is an NT hash. enumdomusers and netshareenum are the two commands to type next.";
  return "-U '' -N is a null rpcclient. enumdomusers and netshareenum are the two commands to type next. Stop if the session is denied. Do not loop every RID by hand until the null session is actually open.";
}
