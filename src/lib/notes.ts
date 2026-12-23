export type BoxNote = {
  id: string;
  title: string;
  body: string;
  /** Ledger host IP this note belongs to. Empty when the note is not assigned. */
  boxIp: string;
};

export const NOTES_STORE_KEY = "oscp-box-notes-v1";
const KEY = NOTES_STORE_KEY;
const EMPTY: BoxNote[] = [];
let notes: BoxNote[] = EMPTY;
let loaded = false;
let seq = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function cleanBoxIp(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = "";
  for (const ch of value.trim()) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue;
    out += ch;
    if (out.length >= 80) break;
  }
  return out;
}

function asNote(value: unknown): BoxNote | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<BoxNote>;
  if (typeof row.id !== "string" || row.id.length === 0 || row.id.length > 80) return null;
  if (typeof row.title !== "string" || typeof row.body !== "string") return null;
  return {
    id: row.id,
    title: row.title.slice(0, 200),
    body: row.body.slice(0, 200_000),
    boxIp: cleanBoxIp(row.boxIp),
  };
}

/** Old notes have no box. Those load unassigned. A bad row is dropped. */
export function migrateNotes(value: unknown): BoxNote[] {
  if (!Array.isArray(value)) return [];
  const notes: BoxNote[] = [];
  for (const item of value) {
    const note = asNote(item);
    if (note) notes.push(note);
  }
  return notes;
}

function readNotes(): BoxNote[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return migrateNotes(parsed);
  } catch {
    return [];
  }
}

function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  notes = readNotes();
}

function save(next: BoxNote[]) {
  notes = next;
  if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(notes));
  emit();
}

export function subscribeNotes(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getNotes(): BoxNote[] {
  ensure();
  return notes;
}

export function getNotesServer(): BoxNote[] {
  return EMPTY;
}

export function addNote(): BoxNote {
  ensure();
  const note: BoxNote = {
    id: `box-${Date.now().toString(36)}-${seq++}`,
    title: "Box",
    body: "",
    boxIp: "",
  };
  save([note, ...getNotes()]);
  return note;
}

export function updateNote(id: string, patch: Partial<Pick<BoxNote, "title" | "body" | "boxIp">>) {
  ensure();
  save(
    getNotes().map((note) => {
      if (note.id !== id) return note;
      const next = { ...note, ...patch };
      if (patch.boxIp !== undefined) next.boxIp = cleanBoxIp(patch.boxIp);
      return next;
    }),
  );
}

export function removeNote(id: string) {
  ensure();
  save(getNotes().filter((note) => note.id !== id));
}

export function clearNotes() {
  save([]);
}

/** Replace every box note. Used by a desk backup restore. */
export function replaceNotes(value: unknown): BoxNote[] {
  ensure();
  const next = migrateNotes(value);
  save(next);
  return next;
}

/** Re-read notes from storage and tell open panels. */
export function reloadNotes(): void {
  if (typeof window === "undefined") return;
  loaded = true;
  notes = readNotes();
  emit();
}
