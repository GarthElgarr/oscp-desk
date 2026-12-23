/** Shared JSON body reader. A missing or huge body is refused before parse. */

export const JSON_BODY_CAP = 1_000_000;

export type JsonBody =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: string };

export async function readJsonBody(request: Request, cap = JSON_BODY_CAP): Promise<JsonBody> {
  const length = request.headers.get("content-length");
  if (length != null && length !== "") {
    if (!/^\d+$/.test(length) || Number(length) > cap) {
      return { ok: false, status: 413, error: "That request is too large." };
    }
  }
  let text = "";
  try {
    text = await request.text();
  } catch {
    return { ok: false, status: 400, error: "The request was not JSON." };
  }
  if (text.length > cap) return { ok: false, status: 413, error: "That request is too large." };
  if (!text.trim()) return { ok: false, status: 400, error: "The request was not JSON." };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "The request was not JSON." };
  }
}
