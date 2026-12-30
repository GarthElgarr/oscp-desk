export type CodecResult = { ok: true; text: string } | { ok: false; error: string };

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x2000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

export function encodeBase64(text: string): CodecResult {
  return { ok: true, text: bytesToBase64(new TextEncoder().encode(text)) };
}

export function encodeBase64Url(text: string): CodecResult {
  const out = bytesToBase64(new TextEncoder().encode(text));
  return { ok: true, text: out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") };
}

function normalizeBase64(input: string, urlSafe: boolean): { value: string } | { error: string } {
  let value = input.replace(/\s+/g, "");
  if (!value) return { value: "" };
  if (urlSafe) value = value.replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    return {
      error: urlSafe
        ? "Not valid base64url: unexpected characters."
        : "Not valid base64: unexpected characters.",
    };
  }
  const bare = value.replace(/=+$/, "");
  if (bare.length % 4 === 1) return { error: "Not valid base64: the length cannot be right." };
  return { value: bare + "=".repeat((4 - (bare.length % 4)) % 4) };
}

function decodeBase64Common(input: string, urlSafe: boolean): CodecResult {
  const normalized = normalizeBase64(input, urlSafe);
  if ("error" in normalized) return { ok: false, error: normalized.error };
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(normalized.value);
  } catch {
    return { ok: false, error: "Not valid base64." };
  }
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    return { ok: false, error: "Decoded bytes are not UTF-8 text. Hex: " + hex };
  }
}

export function decodeBase64(input: string): CodecResult {
  return decodeBase64Common(input, false);
}

export function decodeBase64Url(input: string): CodecResult {
  return decodeBase64Common(input, true);
}

export function encodeUrl(text: string): CodecResult {
  try {
    return { ok: true, text: encodeURIComponent(text) };
  } catch {
    return { ok: false, error: "Could not URL-encode this text." };
  }
}

export function decodeUrl(input: string): CodecResult {
  try {
    return { ok: true, text: decodeURIComponent(input.replace(/\+/g, "%20")) };
  } catch {
    return {
      ok: false,
      error:
        "Not valid URL encoding: a % is not followed by two hex digits, or the bytes are not UTF-8.",
    };
  }
}

export type CodecKind = "base64" | "base64url" | "url";
export type CodecDirection = "encode" | "decode";

export function runCodec(kind: CodecKind, direction: CodecDirection, input: string): CodecResult {
  if (direction === "encode") {
    if (kind === "base64") return encodeBase64(input);
    if (kind === "base64url") return encodeBase64Url(input);
    return encodeUrl(input);
  }
  if (kind === "base64") return decodeBase64(input);
  if (kind === "base64url") return decodeBase64Url(input);
  return decodeUrl(input);
}
