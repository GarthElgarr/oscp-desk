/** Mark and Unsure ticks, plus the AD hour checklist. */

export const METHOD_DONE_KEY = "oscp-field-notes-v1";
export const METHOD_UNSURE_KEY = "oscp-field-unsure-v1";
export const AI_DONE_KEY = "kerberos-ai-done-v1";
export const AI_UNSURE_KEY = "kerberos-ai-unsure-v1";
export const SAT_DONE_KEY = "kerberos-sat-done-v1";
export const SAT_UNSURE_KEY = "kerberos-sat-unsure-v1";
export const AD_HOUR_KEY = "oscp-desk-ad-hour-v1";

export const TICK_KEYS = [
  METHOD_DONE_KEY,
  METHOD_UNSURE_KEY,
  AI_DONE_KEY,
  AI_UNSURE_KEY,
  SAT_DONE_KEY,
  SAT_UNSURE_KEY,
  AD_HOUR_KEY,
] as const;

export type DeskTicks = {
  methodDone: string[];
  methodUnsure: string[];
  aiDone: string[];
  aiUnsure: string[];
  satDone: string[];
  satUnsure: string[];
  adHour: string[];
};

export type TickStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const MAX_IDS = 4_000;
const MAX_ID = 120;

export function emptyTicks(): DeskTicks {
  return {
    methodDone: [],
    methodUnsure: [],
    aiDone: [],
    aiUnsure: [],
    satDone: [],
    satUnsure: [],
    adHour: [],
  };
}

function cleanId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  if (!id || id.length > MAX_ID) return null;
  return id;
}

/** Keep unique string ids. A bad row is dropped. */
export function parseTickIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    const id = cleanId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= MAX_IDS) break;
  }
  return ids;
}

export function parseStoredTickIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    return parseTickIds(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

function asTickList(value: unknown): string[] | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return null;
  return parseTickIds(value);
}

/** Null means the ticks section is not a usable object. Missing lists stay empty. */
export function parseDeskTicks(value: unknown): DeskTicks | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return {
    methodDone: asTickList(row.methodDone) ?? [],
    methodUnsure: asTickList(row.methodUnsure) ?? [],
    aiDone: asTickList(row.aiDone) ?? [],
    aiUnsure: asTickList(row.aiUnsure) ?? [],
    satDone: asTickList(row.satDone) ?? [],
    satUnsure: asTickList(row.satUnsure) ?? [],
    adHour: asTickList(row.adHour) ?? [],
  };
}

export function readDeskTicks(storage: TickStorage): DeskTicks {
  return {
    methodDone: parseStoredTickIds(storage.getItem(METHOD_DONE_KEY)),
    methodUnsure: parseStoredTickIds(storage.getItem(METHOD_UNSURE_KEY)),
    aiDone: parseStoredTickIds(storage.getItem(AI_DONE_KEY)),
    aiUnsure: parseStoredTickIds(storage.getItem(AI_UNSURE_KEY)),
    satDone: parseStoredTickIds(storage.getItem(SAT_DONE_KEY)),
    satUnsure: parseStoredTickIds(storage.getItem(SAT_UNSURE_KEY)),
    adHour: parseStoredTickIds(storage.getItem(AD_HOUR_KEY)),
  };
}

function writeIds(storage: TickStorage, key: string, ids: string[]) {
  if (ids.length === 0) storage.removeItem(key);
  else storage.setItem(key, JSON.stringify(ids));
}

export type TickFields = {
  methodDone: boolean;
  methodUnsure: boolean;
  aiDone: boolean;
  aiUnsure: boolean;
  satDone: boolean;
  satUnsure: boolean;
  adHour: boolean;
};

export function tickFields(value: unknown): TickFields {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    methodDone: Array.isArray(row.methodDone),
    methodUnsure: Array.isArray(row.methodUnsure),
    aiDone: Array.isArray(row.aiDone),
    aiUnsure: Array.isArray(row.aiUnsure),
    satDone: Array.isArray(row.satDone),
    satUnsure: Array.isArray(row.satUnsure),
    adHour: Array.isArray(row.adHour),
  };
}

export function writeDeskTicks(storage: TickStorage, ticks: DeskTicks, fields?: TickFields): void {
  const present = fields ?? {
    methodDone: true,
    methodUnsure: true,
    aiDone: true,
    aiUnsure: true,
    satDone: true,
    satUnsure: true,
    adHour: true,
  };
  if (present.methodDone) writeIds(storage, METHOD_DONE_KEY, ticks.methodDone);
  if (present.methodUnsure) writeIds(storage, METHOD_UNSURE_KEY, ticks.methodUnsure);
  if (present.aiDone) writeIds(storage, AI_DONE_KEY, ticks.aiDone);
  if (present.aiUnsure) writeIds(storage, AI_UNSURE_KEY, ticks.aiUnsure);
  if (present.satDone) writeIds(storage, SAT_DONE_KEY, ticks.satDone);
  if (present.satUnsure) writeIds(storage, SAT_UNSURE_KEY, ticks.satUnsure);
  if (present.adHour) writeIds(storage, AD_HOUR_KEY, ticks.adHour);
}

export function ticksHaveAny(ticks: DeskTicks): boolean {
  return (
    ticks.methodDone.length > 0 ||
    ticks.methodUnsure.length > 0 ||
    ticks.aiDone.length > 0 ||
    ticks.aiUnsure.length > 0 ||
    ticks.satDone.length > 0 ||
    ticks.satUnsure.length > 0 ||
    ticks.adHour.length > 0
  );
}
