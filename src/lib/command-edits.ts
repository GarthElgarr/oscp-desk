/**
 * Saved command edits and extra tunnel steps.
 *
 * The live copy is in localStorage (`COMMAND_EDITS_KEY`).
 * `exportCommandEdits` and `importCommandEdits` are the JSON a home-page
 * backup can store and restore without knowing the rest of the shape.
 * `resetAllCommandEdits` clears every saved command and custom tunnel step.
 */

export const COMMAND_EDITS_KEY = "oscp-command-edits-v1";
export const COMMAND_EDITS_VERSION = 1;

const MAX_OVERRIDES = 200;
const MAX_TUNNEL_STEPS = 40;
const MAX_COMMAND = 16000;
const MAX_TITLE = 300;
const MAX_NOTES = 8000;
const MAX_SIDE = 40;
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,120}$/;
const STEP_ID_RE = /^c[a-z0-9]{4,32}$/;

export type CommandOverride = {
  command?: string;
  title?: string;
  notes?: string;
  side?: string;
};

export type CommandFields = {
  command: string;
  title?: string;
  notes?: string;
  side?: string;
};

export type TunnelToolName = "chisel" | "ligolo";

export type CustomTunnelStep = {
  id: string;
  title: string;
  side: string;
  notes: string;
  command: string;
  /** Empty shows on both tunnel tools. */
  tool: TunnelToolName | "";
};

export type CommandEditsDocument = {
  version: 1;
  overrides: Record<string, CommandOverride>;
  tunnelSteps: CustomTunnelStep[];
};

export type ActiveStep = {
  side: string;
  title: string;
  notes: string;
  command: string;
  saved: boolean;
};

export type TunnelStepInput = {
  title: string;
  side: string;
  notes: string;
  command: string;
  tool?: TunnelToolName | "";
};

const EMPTY_DOC: CommandEditsDocument = {
  version: COMMAND_EDITS_VERSION,
  overrides: {},
  tunnelSteps: [],
};

let current: CommandEditsDocument = EMPTY_DOC;
let loaded = false;
const listeners = new Set<() => void>();

type MemoryStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

let backing: MemoryStorage | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function clean(value: string, max: number): string {
  let out = "";
  for (const ch of value) {
    if (ch === "\u0000") continue;
    out += ch;
    if (out.length >= max) break;
  }
  return out;
}

function trimEdges(value: string): string {
  return value.replace(/^\s+|\s+$/g, "");
}

function emptyDoc(): CommandEditsDocument {
  return { version: COMMAND_EDITS_VERSION, overrides: {}, tunnelSteps: [] };
}

export function emptyCommandEdits(): CommandEditsDocument {
  return emptyDoc();
}

export function tunnelStepKey(os: string, id: string): string {
  return `tunnel:${os}:${id}`;
}

export function createTunnelStepId(now = Date.now(), salt = Math.random()): string {
  const head = Math.max(0, Math.floor(now)).toString(36);
  const tail = Math.floor(Math.abs(salt) * 36 ** 4)
    .toString(36)
    .padStart(4, "0");
  return `c${head}${tail}`.slice(0, 24);
}

function asOverride(value: unknown): CommandOverride | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const override: CommandOverride = {};
  if (typeof row.command === "string") {
    const command = trimEdges(clean(row.command, MAX_COMMAND));
    if (command) override.command = command;
  }
  if (typeof row.title === "string") override.title = trimEdges(clean(row.title, MAX_TITLE));
  if (typeof row.notes === "string") override.notes = trimEdges(clean(row.notes, MAX_NOTES));
  if (typeof row.side === "string") override.side = trimEdges(clean(row.side, MAX_SIDE));
  if (
    override.command === undefined &&
    override.title === undefined &&
    override.notes === undefined &&
    override.side === undefined
  ) {
    return null;
  }
  return override;
}

function asTool(value: unknown): TunnelToolName | "" {
  return value === "chisel" || value === "ligolo" ? value : "";
}

function asTunnelStep(value: unknown): CustomTunnelStep | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !STEP_ID_RE.test(row.id)) return null;
  if (typeof row.title !== "string" || typeof row.command !== "string") return null;
  const title = trimEdges(clean(row.title, MAX_TITLE));
  const command = trimEdges(clean(row.command, MAX_COMMAND));
  if (!title || !command) return null;
  const side = trimEdges(clean(typeof row.side === "string" ? row.side : "", MAX_SIDE)) || "Kali";
  const notes = trimEdges(clean(typeof row.notes === "string" ? row.notes : "", MAX_NOTES));
  return { id: row.id, title, side, notes, command, tool: asTool(row.tool) };
}

export function parseCommandEdits(raw: string): CommandEditsDocument | null {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const row = value as { version?: unknown; overrides?: unknown; tunnelSteps?: unknown };
    if (row.version !== COMMAND_EDITS_VERSION) return null;
    const overrides: Record<string, CommandOverride> = {};
    if (row.overrides && typeof row.overrides === "object" && !Array.isArray(row.overrides)) {
      for (const [key, item] of Object.entries(row.overrides)) {
        if (!KEY_RE.test(key)) continue;
        const override = asOverride(item);
        if (!override) continue;
        overrides[key] = override;
        if (Object.keys(overrides).length >= MAX_OVERRIDES) break;
      }
    }
    const tunnelSteps: CustomTunnelStep[] = [];
    const seen = new Set<string>();
    if (Array.isArray(row.tunnelSteps)) {
      for (const item of row.tunnelSteps) {
        const step = asTunnelStep(item);
        if (!step || seen.has(step.id)) continue;
        seen.add(step.id);
        tunnelSteps.push(step);
        if (tunnelSteps.length >= MAX_TUNNEL_STEPS) break;
      }
    }
    return { version: COMMAND_EDITS_VERSION, overrides, tunnelSteps };
  } catch {
    return null;
  }
}

export function serialiseCommandEdits(doc: CommandEditsDocument): string {
  const overrides: Record<string, CommandOverride> = {};
  for (const key of Object.keys(doc.overrides).sort()) overrides[key] = doc.overrides[key];
  return JSON.stringify({
    version: COMMAND_EDITS_VERSION,
    overrides,
    tunnelSteps: doc.tunnelSteps,
  });
}

function keyOk(key: string): boolean {
  return KEY_RE.test(key);
}

function diffOverride(draft: CommandFields, factory: CommandFields): CommandOverride | null {
  const command = trimEdges(clean(draft.command, MAX_COMMAND));
  const override: CommandOverride = {};
  if (command !== factory.command) override.command = command;
  if (draft.title !== undefined) {
    const title = trimEdges(clean(draft.title, MAX_TITLE));
    if (title !== (factory.title ?? "")) override.title = title;
  }
  if (draft.notes !== undefined) {
    const notes = trimEdges(clean(draft.notes, MAX_NOTES));
    if (notes !== (factory.notes ?? "")) override.notes = notes;
  }
  if (draft.side !== undefined) {
    const side = trimEdges(clean(draft.side, MAX_SIDE));
    if (side !== (factory.side ?? "")) override.side = side;
  }
  if (
    override.command === undefined &&
    override.title === undefined &&
    override.notes === undefined &&
    override.side === undefined
  ) {
    return null;
  }
  return override;
}

export function saveOverride(
  doc: CommandEditsDocument,
  key: string,
  draft: CommandFields,
  factory: CommandFields,
): { doc: CommandEditsDocument; error: string | null } {
  if (!keyOk(key)) return { doc, error: "That command cannot be saved." };
  if (!trimEdges(draft.command)) return { doc, error: "The command cannot be empty." };
  const override = diffOverride(draft, factory);
  if (!override) return { doc: resetOverride(doc, key), error: null };
  if (!doc.overrides[key] && Object.keys(doc.overrides).length >= MAX_OVERRIDES) {
    return { doc, error: "Too many saved commands. Reset one first." };
  }
  return {
    doc: { ...doc, overrides: { ...doc.overrides, [key]: override } },
    error: null,
  };
}

export function resetOverride(doc: CommandEditsDocument, key: string): CommandEditsDocument {
  if (!doc.overrides[key]) return doc;
  const overrides = { ...doc.overrides };
  delete overrides[key];
  return { ...doc, overrides };
}

export function isCommandSaved(doc: CommandEditsDocument, key: string): boolean {
  return Boolean(doc.overrides[key]);
}

export function activeCommand(doc: CommandEditsDocument, key: string, factory: string): string {
  const saved = doc.overrides[key];
  return saved && saved.command !== undefined ? saved.command : factory;
}

export function activeStep(doc: CommandEditsDocument, key: string, factory: ActiveStep | Omit<ActiveStep, "saved">): ActiveStep {
  const saved = doc.overrides[key];
  if (!saved) {
    return {
      side: factory.side,
      title: factory.title,
      notes: factory.notes,
      command: factory.command,
      saved: false,
    };
  }
  return {
    side: saved.side !== undefined ? saved.side : factory.side,
    title: saved.title !== undefined ? saved.title : factory.title,
    notes: saved.notes !== undefined ? saved.notes : factory.notes,
    command: saved.command !== undefined ? saved.command : factory.command,
    saved: true,
  };
}

function stepFromInput(input: TunnelStepInput, id: string, tool: TunnelToolName | ""): { step: CustomTunnelStep | null; error: string | null } {
  const title = trimEdges(clean(input.title, MAX_TITLE));
  const command = trimEdges(clean(input.command, MAX_COMMAND));
  if (!title) return { step: null, error: "The title cannot be empty." };
  if (!command) return { step: null, error: "The command cannot be empty." };
  const side = trimEdges(clean(input.side, MAX_SIDE)) || "Kali";
  const notes = trimEdges(clean(input.notes ?? "", MAX_NOTES));
  return { step: { id, title, side, notes, command, tool }, error: null };
}

export function addTunnelStep(
  doc: CommandEditsDocument,
  input: TunnelStepInput,
  id: string,
): { doc: CommandEditsDocument; error: string | null } {
  if (!STEP_ID_RE.test(id)) return { doc, error: "That step cannot be saved." };
  if (doc.tunnelSteps.some((step) => step.id === id)) return { doc, error: "That step is already in the list." };
  if (doc.tunnelSteps.length >= MAX_TUNNEL_STEPS) {
    return { doc, error: "The tunnel list already has 40 custom steps." };
  }
  const built = stepFromInput(input, id, asTool(input.tool));
  if (!built.step) return { doc, error: built.error };
  return { doc: { ...doc, tunnelSteps: [...doc.tunnelSteps, built.step] }, error: null };
}

export function updateTunnelStep(
  doc: CommandEditsDocument,
  id: string,
  input: TunnelStepInput,
): { doc: CommandEditsDocument; error: string | null } {
  const index = doc.tunnelSteps.findIndex((step) => step.id === id);
  if (index < 0) return { doc, error: "That step is not in the list." };
  const existing = doc.tunnelSteps[index];
  const built = stepFromInput(input, id, existing.tool);
  if (!built.step) return { doc, error: built.error };
  const tunnelSteps = doc.tunnelSteps.slice();
  tunnelSteps[index] = built.step;
  return { doc: { ...doc, tunnelSteps }, error: null };
}

export function removeTunnelStep(doc: CommandEditsDocument, id: string): CommandEditsDocument {
  if (!doc.tunnelSteps.some((step) => step.id === id)) return doc;
  return { ...doc, tunnelSteps: doc.tunnelSteps.filter((step) => step.id !== id) };
}

/** Drops tunnel step overrides and every custom tunnel step. Other builders stay. */
export function resetTunnelToFactory(doc: CommandEditsDocument): CommandEditsDocument {
  const overrides: Record<string, CommandOverride> = {};
  for (const [key, value] of Object.entries(doc.overrides)) {
    if (!key.startsWith("tunnel:")) overrides[key] = value;
  }
  if (doc.tunnelSteps.length === 0 && Object.keys(overrides).length === Object.keys(doc.overrides).length) {
    return doc;
  }
  return { ...doc, overrides, tunnelSteps: [] };
}

function readRaw(): string | null {
  if (backing) return backing.getItem(COMMAND_EDITS_KEY);
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(COMMAND_EDITS_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string) {
  if (backing) {
    backing.setItem(COMMAND_EDITS_KEY, value);
    return;
  }
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMMAND_EDITS_KEY, value);
  } catch {
    /* The edit still lives in memory for this page. */
  }
}

function ensure() {
  if (loaded) return;
  loaded = true;
  if (!backing && typeof window === "undefined") return;
  const raw = readRaw();
  if (!raw) {
    current = EMPTY_DOC;
    return;
  }
  current = parseCommandEdits(raw) ?? EMPTY_DOC;
}

function commit(next: CommandEditsDocument) {
  current = next;
  writeRaw(serialiseCommandEdits(current));
  emit();
}

/** Test hook. Pass a memory store, or null to use localStorage again. */
export function installCommandEditStorage(storage: MemoryStorage | null) {
  backing = storage;
  loaded = false;
  current = EMPTY_DOC;
}

/** Forget the in-memory copy so the next read comes from storage. */
export function reloadCommandEdits() {
  loaded = false;
  current = EMPTY_DOC;
}

export function subscribeCommandEdits(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCommandEdits(): CommandEditsDocument {
  ensure();
  return current;
}

export function getCommandEditsServer(): CommandEditsDocument {
  return EMPTY_DOC;
}

export function saveCommandOverride(key: string, draft: CommandFields, factory: CommandFields): string | null {
  ensure();
  const result = saveOverride(current, key, draft, factory);
  if (result.error) return result.error;
  if (result.doc !== current) commit(result.doc);
  return null;
}

export function clearCommandOverride(key: string) {
  ensure();
  const next = resetOverride(current, key);
  if (next !== current) commit(next);
}

export function addCustomTunnelStep(input: TunnelStepInput): string | null {
  ensure();
  let id = createTunnelStepId();
  if (current.tunnelSteps.some((step) => step.id === id)) id = createTunnelStepId(Date.now() + 1, Math.random());
  const result = addTunnelStep(current, input, id);
  if (result.error) return result.error;
  commit(result.doc);
  return null;
}

export function updateCustomTunnelStep(id: string, input: TunnelStepInput): string | null {
  ensure();
  const result = updateTunnelStep(current, id, input);
  if (result.error) return result.error;
  if (result.doc !== current) commit(result.doc);
  return null;
}

export function removeCustomTunnelStep(id: string) {
  ensure();
  const next = removeTunnelStep(current, id);
  if (next !== current) commit(next);
}

export function resetTunnelBuilder() {
  ensure();
  const next = resetTunnelToFactory(current);
  if (next !== current) commit(next);
}

function removeRaw() {
  if (backing) {
    if (backing.removeItem) backing.removeItem(COMMAND_EDITS_KEY);
    else backing.setItem(COMMAND_EDITS_KEY, serialiseCommandEdits(emptyDoc()));
    return;
  }
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(COMMAND_EDITS_KEY);
  } catch {
    /* The in-memory copy is already empty. */
  }
}

/** Drops every builder override and every custom tunnel step. */
export function resetAllCommandEdits(): void {
  ensure();
  current = emptyDoc();
  removeRaw();
  emit();
}

export function exportCommandEdits(): string {
  return serialiseCommandEdits(getCommandEdits());
}

/** Replace the saved edits. Returns null when the JSON is not a command-edits document. */
export function importCommandEdits(raw: string): CommandEditsDocument | null {
  const parsed = parseCommandEdits(raw);
  if (!parsed) return null;
  ensure();
  commit(parsed);
  return parsed;
}
