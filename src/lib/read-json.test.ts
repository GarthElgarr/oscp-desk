import assert from "node:assert/strict";
import test from "node:test";
import { JSON_BODY_CAP, readJsonBody } from "./read-json.ts";

function req(body: string, length?: string): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (length !== undefined) headers.set("content-length", length);
  return new Request("http://127.0.0.1/api/exam", { method: "POST", headers, body });
}

test("a JSON object is read and a broken body is refused", async () => {
  const ok = await readJsonBody(req('{"action":"patch","on":false}'));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.value, { action: "patch", on: false });
  const bad = await readJsonBody(req("{nope"));
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.status, 400);
});

test("a body over the cap is refused before parse", async () => {
  const huge = "x".repeat(JSON_BODY_CAP + 1);
  const over = await readJsonBody(req(huge, String(JSON_BODY_CAP + 1)));
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.status, 413);
});
