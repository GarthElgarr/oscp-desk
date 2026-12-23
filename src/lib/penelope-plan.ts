function portOk(value: string): boolean {
  return /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 65535;
}

function ifaceOk(value: string): boolean {
  if (value === "" || value === "0.0.0.0") return true;
  if (value === "127.0.0.1" || value === "localhost" || value.startsWith("127.")) return false;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return value.split(".").every((part) => Number(part) <= 255);
  return /^[A-Za-z][A-Za-z0-9._:-]{0,30}$/.test(value);
}

function hostOk(value: string): boolean {
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return value.split(".").every((part) => Number(part) <= 255);
  return /^[A-Za-z0-9][A-Za-z0-9.-]{0,80}$/.test(value);
}

export function penelopePlan(input: {
  mode: "listen" | "connect";
  port: string;
  iface: string;
  host: string;
}): { args: string[]; command: string; nc: string; why: string } | { error: string } {
  const port = input.port.trim() || "443";
  const iface = input.iface.trim();
  if (!portOk(port)) return { error: "The port is the one in the payload, usually 443." };
  if (input.mode === "connect") {
    const host = input.host.trim();
    if (!hostOk(host)) return { error: "The bind shell is one IP or one host name." };
    const args = ["-O", "-c", host, "-p", port];
    return {
      args,
      command: `penelope ${args.join(" ")}`,
      nc: `nc ${host} ${port}`,
      why: "This connects out to a shell that is already listening on the target. -c is that host. -p is its port. -O leaves the exam modules off. Paste the command into your own Kali terminal. When the shell arrives, F12 opens the menu.",
    };
  }
  if (!ifaceOk(iface)) {
    return iface === "127.0.0.1" || iface.startsWith("127.")
      ? { error: "127.0.0.1 only accepts connections from this desk. Listen on 0.0.0.0. The payload LHOST is still your tun0 address." }
      : { error: "The interface is 0.0.0.0, tun0, or your tun0 address." };
  }
  const args = ["-O", "-p", port];
  if (iface && iface !== "0.0.0.0") args.push("-i", iface);
  return {
    args,
    command: `penelope ${args.join(" ")}`,
    nc: `nc -lvnp ${port}`,
    why: "Penelope listens here. The payload LHOST is your tun0 address, not 127.0.0.1, and the port is this port. -O keeps the exam modules off. Paste the command into your own Kali terminal. When a shell arrives, F12 opens the menu for sessions, upload, and download.",
  };
}
