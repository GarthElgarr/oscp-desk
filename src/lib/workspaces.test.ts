import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DESK_GLOBALS_KEY } from "./desk-globals.ts";
import { METHOD_DONE_KEY, METHOD_UNSURE_KEY } from "./desk-ticks.ts";
import { EXAM_FLAGS_KEY } from "./exam-flags.ts";
import { LOOT_STORE_KEY } from "./loot.ts";
import { NOTES_STORE_KEY } from "./notes.ts";
import { buildDeskBackup, importDeskBackup } from "./desk-backup.ts";
import {
  DEFAULT_WORKSPACE_ID,
  WORKSPACES_KEY,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  readWorkspaceDoc,
  renameWorkspace,
  switchWorkspace,
} from "./workspaces.ts";

class Memory implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

function target(store: Storage): string {
  return (JSON.parse(store.getItem(DESK_GLOBALS_KEY) ?? "{}") as { target?: string }).target ?? "";
}

function fillBoxOne(store: Storage) {
  store.setItem(DESK_GLOBALS_KEY, JSON.stringify({ localIp: "192.0.2.10", iface: "tun0", target: "192.0.2.21" }));
  store.setItem(NOTES_STORE_KEY, JSON.stringify([{ id: "n1", title: "Box one", body: "notes", boxIp: "" }]));
  store.setItem(LOOT_STORE_KEY, JSON.stringify([{ id: "l1", user: "svc", secret: "x", kind: "pass", note: "" }]));
  store.setItem(METHOD_DONE_KEY, JSON.stringify(["smb-null"]));
  store.setItem(METHOD_UNSURE_KEY, JSON.stringify(["smb-guest"]));
  store.setItem(EXAM_FLAGS_KEY, JSON.stringify({ version: 1 }));
}

describe("workspaces", () => {
  it("reads a desk that never made a workspace as one default workspace", () => {
    const store = new Memory();
    fillBoxOne(store);
    assert.deepEqual(listWorkspaces(store), [{ id: DEFAULT_WORKSPACE_ID, name: "Box 1", active: true }]);
    assert.equal(store.getItem(WORKSPACES_KEY), null);
    assert.equal(target(store), "192.0.2.21");
  });

  it("creates an empty workspace and keeps the old one parked", () => {
    const store = new Memory();
    fillBoxOne(store);
    const made = createWorkspace(store, "AD set", () => "abc123");
    assert.equal(made.ok, true);
    const list = listWorkspaces(store);
    assert.equal(list.length, 2);
    assert.equal(list[1]!.name, "AD set");
    assert.equal(list[1]!.active, true);
    assert.equal(store.getItem(NOTES_STORE_KEY), null);
    assert.equal(store.getItem(LOOT_STORE_KEY), null);
    assert.equal(store.getItem(METHOD_DONE_KEY), null);
    assert.equal(target(store), "");
    const globals = JSON.parse(store.getItem(DESK_GLOBALS_KEY)!) as { localIp: string; iface: string };
    assert.equal(globals.localIp, "192.0.2.10");
    assert.equal(globals.iface, "tun0");
  });

  it("switches back and forth without mixing data", () => {
    const store = new Memory();
    fillBoxOne(store);
    createWorkspace(store, "Box 2", () => "bbb");
    store.setItem(NOTES_STORE_KEY, JSON.stringify([{ id: "n2", title: "Box two", body: "", boxIp: "" }]));
    store.setItem(DESK_GLOBALS_KEY, JSON.stringify({ localIp: "192.0.2.10", iface: "tun0", target: "192.0.2.22" }));

    assert.equal(switchWorkspace(store, DEFAULT_WORKSPACE_ID).ok, true);
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box one/);
    assert.equal(target(store), "192.0.2.21");
    assert.deepEqual(JSON.parse(store.getItem(METHOD_UNSURE_KEY)!), ["smb-guest"]);

    assert.equal(switchWorkspace(store, "ws-bbb").ok, true);
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box two/);
    assert.doesNotMatch(store.getItem(NOTES_STORE_KEY)!, /Box one/);
    assert.equal(store.getItem(LOOT_STORE_KEY), null);
    assert.equal(target(store), "192.0.2.22");
    assert.equal(switchWorkspace(store, "ws-missing").ok, false);
  });

  it("renames and refuses an empty name", () => {
    const store = new Memory();
    assert.equal(renameWorkspace(store, DEFAULT_WORKSPACE_ID, "  Standalone   1 ").ok, true);
    assert.equal(listWorkspaces(store)[0]!.name, "Standalone 1");
    assert.equal(renameWorkspace(store, DEFAULT_WORKSPACE_ID, "   ").ok, false);
    assert.equal(renameWorkspace(store, "ws-none", "x").ok, false);
  });

  it("deletes with a fallback and never deletes the last workspace", () => {
    const store = new Memory();
    fillBoxOne(store);
    assert.equal(deleteWorkspace(store, DEFAULT_WORKSPACE_ID).ok, false);
    createWorkspace(store, "Box 2", () => "bbb");
    store.setItem(NOTES_STORE_KEY, JSON.stringify([{ id: "n2", title: "Box two", body: "", boxIp: "" }]));
    const removed = deleteWorkspace(store, "ws-bbb");
    assert.equal(removed.ok, true);
    assert.deepEqual(listWorkspaces(store), [{ id: DEFAULT_WORKSPACE_ID, name: "Box 1", active: true }]);
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box one/);
    assert.equal(deleteWorkspace(store, DEFAULT_WORKSPACE_ID).ok, false);
  });

  it("deleting an inactive workspace leaves the active one on screen", () => {
    const store = new Memory();
    fillBoxOne(store);
    createWorkspace(store, "Box 2", () => "bbb");
    store.setItem(NOTES_STORE_KEY, JSON.stringify([{ id: "n2", title: "Box two", body: "", boxIp: "" }]));
    assert.equal(deleteWorkspace(store, DEFAULT_WORKSPACE_ID).ok, true);
    assert.equal(readWorkspaceDoc(store).activeId, "ws-bbb");
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box two/);
  });

  it("round-trips every workspace through the desk backup", () => {
    const store = new Memory();
    fillBoxOne(store);
    createWorkspace(store, "AD set", () => "abc");
    store.setItem(NOTES_STORE_KEY, JSON.stringify([{ id: "n3", title: "AD notes", body: "", boxIp: "" }]));
    const file = buildDeskBackup(store, new Date("2026-12-30T12:00:00Z"));
    assert.equal(file.backup.workspaces?.workspaces.length, 2);
    assert.ok(file.included.includes("workspaces"));

    const fresh = new Memory();
    const result = importDeskBackup(file.json, fresh);
    assert.equal(result.ok, true);
    const list = listWorkspaces(fresh);
    assert.deepEqual(
      list.map((item) => [item.name, item.active]),
      [
        ["Box 1", false],
        ["AD set", true],
      ],
    );
    assert.match(fresh.getItem(NOTES_STORE_KEY)!, /AD notes/);
    switchWorkspace(fresh, DEFAULT_WORKSPACE_ID);
    assert.match(fresh.getItem(NOTES_STORE_KEY)!, /Box one/);
    assert.equal(target(fresh), "192.0.2.21");
    assert.ok(fresh.getItem(LOOT_STORE_KEY));
  });

  it("loads an older single-workspace backup as the default workspace", () => {
    const source = new Memory();
    fillBoxOne(source);
    const old = buildDeskBackup(source, new Date("2026-12-01T12:00:00Z")).backup as Record<string, unknown>;
    delete old.workspaces;

    const store = new Memory();
    fillBoxOne(store);
    createWorkspace(store, "Box 2", () => "bbb");
    const result = importDeskBackup(JSON.stringify(old), store);
    assert.equal(result.ok, true);
    assert.deepEqual(listWorkspaces(store), [{ id: DEFAULT_WORKSPACE_ID, name: "Box 1", active: true }]);
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box one/);
    assert.equal(target(store), "192.0.2.21");
  });

  it("ignores a broken workspaces section and keeps the restored data", () => {
    const source = new Memory();
    fillBoxOne(source);
    const file = buildDeskBackup(source, new Date()).backup as Record<string, unknown>;
    file.workspaces = { workspaces: "nope" };
    const store = new Memory();
    const result = importDeskBackup(JSON.stringify(file), store);
    assert.equal(result.ok, true);
    if (result.ok) assert.ok(result.skipped.includes("workspaces"));
    assert.match(store.getItem(NOTES_STORE_KEY)!, /Box one/);
  });
});
