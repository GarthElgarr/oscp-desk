export type JwtTimeClaim = {
  name: "exp" | "iat" | "nbf";
  seconds: number;
  iso: string;
  local: string;
  note: string;
};

export type JwtInspect =
  | { ok: false; error: string }
  | {
      ok: true;
      alg: string;
      typ: string;
      header: string;
      payload: string;
      signature: string;
      signatureLength: number;
      times: JwtTimeClaim[];
      status: "expired" | "not-yet-valid" | "valid" | "no-time-claims";
      statusNote: string;
      warnings: string[];
      copyText: string;
    };

const TIME_LABELS: Record<JwtTimeClaim["name"], string> = {
  exp: "Expiry (exp)",
  iat: "Issued at (iat)",
  nbf: "Not before (nbf)",
};

function padBase64(part: string): string {
  return part + "=".repeat((4 - (part.length % 4)) % 4);
}

/** Decode one base64url JWT segment to UTF-8 text. Throws on bad input. */
export function decodeBase64UrlSegment(part: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(part)) throw new Error("not base64url");
  const b64 = padBase64(part.replace(/-/g, "+").replace(/_/g, "/"));
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function decodeJson(
  part: string,
  label: string,
): { value: Record<string, unknown>; text: string } | { error: string } {
  let text: string;
  try {
    text = decodeBase64UrlSegment(part);
  } catch {
    return { error: "The " + label + " is not valid base64url." };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: "The " + label + " decoded, but it is not JSON." };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "The " + label + " is JSON, but not a JSON object." };
  }
  return { value: value as Record<string, unknown>, text: JSON.stringify(value, null, 2) };
}

/** Pull the token out of a paste: a bare token, "Bearer <token>", or a Cookie/Authorization line. */
export function extractJwt(input: string): string {
  let text = input.trim();
  text = text.replace(/^(authorization|cookie)\s*:\s*/i, "");
  text = text.replace(/^bearer\s+/i, "");
  text = text.replace(/^[^=;\s]+=(?=eyJ)/, "");
  text = text.replace(/^["']|["']$/g, "");
  const match = text.match(/eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/);
  return match ? match[0] : (text.split(/\s+/)[0] ?? "");
}

function unixSeconds(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^-?\d{1,16}(\.\d+)?$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function humanGap(seconds: number): string {
  const abs = Math.abs(seconds);
  const units: [number, string][] = [
    [86400 * 365, "year"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
    [1, "second"],
  ];
  for (const [size, name] of units) {
    if (abs >= size) {
      const n = Math.floor(abs / size);
      return n + " " + name + (n === 1 ? "" : "s");
    }
  }
  return "0 seconds";
}

function formatLocal(date: Date): string {
  if (Number.isNaN(date.getTime())) return "out of range";
  return date.toString().replace(/ \(.*\)$/, "");
}

export function inspectJwt(input: string, nowMs: number = Date.now()): JwtInspect {
  if (!input.trim()) return { ok: false, error: "Paste a JWT to decode it." };
  const token = extractJwt(input);
  const parts = token.split(".");
  if (parts.length < 2 || parts.length > 3) {
    return {
      ok: false,
      error:
        "A JWT has three dot-separated parts: header.payload.signature. This has " +
        parts.length +
        ".",
    };
  }
  if (!parts[0] || !parts[1])
    return { ok: false, error: "The header or the payload part is empty." };

  const header = decodeJson(parts[0], "header");
  if ("error" in header) return { ok: false, error: header.error };
  const payload = decodeJson(parts[1], "payload");
  if ("error" in payload) return { ok: false, error: payload.error };

  const alg =
    typeof header.value.alg === "string"
      ? header.value.alg
      : header.value.alg === undefined
        ? ""
        : JSON.stringify(header.value.alg);
  const typ =
    typeof header.value.typ === "string"
      ? header.value.typ
      : header.value.typ === undefined
        ? ""
        : JSON.stringify(header.value.typ);
  const warnings: string[] = [];
  if (!alg) warnings.push("The header has no alg.");
  else if (alg.toLowerCase() === "none")
    warnings.push(
      "alg is none: the token carries no signature. A server that accepts it is not checking signatures.",
    );
  if (parts.length === 2) warnings.push("Only two parts: there is no signature segment.");
  else if (!parts[2]) warnings.push("The signature segment is empty.");

  const now = Math.floor(nowMs / 1000);
  const times: JwtTimeClaim[] = [];
  for (const name of ["exp", "iat", "nbf"] as const) {
    if (!(name in payload.value)) continue;
    const seconds = unixSeconds(payload.value[name]);
    if (seconds === null) {
      warnings.push(name + " is present but is not a Unix timestamp.");
      continue;
    }
    const date = new Date(seconds * 1000);
    let note = "";
    if (name === "exp")
      note =
        seconds <= now
          ? "Expired " + humanGap(now - seconds) + " ago."
          : "Expires in " + humanGap(seconds - now) + ".";
    if (name === "iat")
      note =
        seconds > now
          ? "Issued " + humanGap(seconds - now) + " in the future."
          : "Issued " + humanGap(now - seconds) + " ago.";
    if (name === "nbf")
      note =
        seconds > now
          ? "Not valid for another " + humanGap(seconds - now) + "."
          : "Valid since " + humanGap(now - seconds) + " ago.";
    times.push({
      name,
      seconds,
      iso: Number.isNaN(date.getTime()) ? "out of range" : date.toISOString(),
      local: formatLocal(date),
      note,
    });
  }

  const exp = times.find((t) => t.name === "exp");
  const nbf = times.find((t) => t.name === "nbf");
  let status: "expired" | "not-yet-valid" | "valid" | "no-time-claims" = "valid";
  let statusNote = "Inside its time window.";
  if (exp && exp.seconds <= now) {
    status = "expired";
    statusNote = "Expired: exp is in the past.";
  } else if (nbf && nbf.seconds > now) {
    status = "not-yet-valid";
    statusNote = "Not yet valid: nbf is in the future.";
  } else if (!exp && !nbf) {
    status = "no-time-claims";
    statusNote = "No exp or nbf claim, so there is no time window to check.";
  } else if (!exp) {
    statusNote = "nbf has passed and there is no exp claim.";
  }

  const signature = parts[2] ?? "";
  const copyText = JSON.stringify({ header: header.value, payload: payload.value }, null, 2);
  return {
    ok: true,
    alg,
    typ,
    header: header.text,
    payload: payload.text,
    signature,
    signatureLength: signature.length,
    times,
    status,
    statusNote,
    warnings,
    copyText,
  };
}

export function jwtTimeLabel(name: JwtTimeClaim["name"]): string {
  return TIME_LABELS[name];
}
