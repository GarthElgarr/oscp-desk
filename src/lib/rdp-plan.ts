function hostOk(value: string): boolean {
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value))
    return value.split(".").every((part) => Number(part) <= 255);
  return /^[A-Za-z0-9][A-Za-z0-9.-]{0,80}$/.test(value);
}

/** The desktop command after nxc already accepted the login. /pth is the NT hash. */
export function rdpPlan(input: {
  host: string;
  user: string;
  secret: string;
  mode: "pass" | "hash";
}): { command: string; why: string } | { error: string } {
  const host = input.host.trim();
  const user = input.user.trim();
  const secret = input.secret.trim();
  if (!hostOk(host)) return { error: "The target is one IP or one host name." };
  if (!/^[A-Za-z0-9][A-Za-z0-9._$@-]{0,64}$/.test(user))
    return { error: "The user is the account name." };
  if (input.mode === "hash") {
    if (!/^[0-9a-fA-F]{32}$/.test(secret))
      return { error: "The hash is the NT half, 32 hex characters." };
    return {
      command: `xfreerdp /v:${host} /u:${user} /pth:${secret.toLowerCase()} /cert:ignore`,
      why: "Paste this into your own terminal after nxc already accepted the hash. /pth is the NT hash. /cert:ignore skips the certificate prompt. This opens a desktop. The desk does not launch it.",
    };
  }
  if (secret.length < 1 || secret.length > 128 || /[\r\n\0']/.test(secret))
    return { error: "The password is one line." };
  return {
    command: `xfreerdp /v:${host} /u:${user} /p:'${secret}' /cert:ignore /dynamic-resolution +clipboard /drive:loot,/tmp/loot`,
    why: "Paste this into your own terminal after nxc rdp already accepted the password. /p is that password. /drive maps a Kali folder so the flag can be copied out. The desk does not launch the desktop.",
  };
}
