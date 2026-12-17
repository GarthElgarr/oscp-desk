import { useState, type Dispatch, type SetStateAction } from "react";

/** The box shows the global until this session types in it. A later global, including one from `/api/tun0`, is visible on that render. */
export function resolveGlobalField(override: string | null, globalValue: string, fallback = ""): string {
  if (override !== null) return override;
  return globalValue || fallback;
}

/** Starts as the global value. Typing in the box keeps your edit. Changing the global later only updates a box you have not typed in. */
export function useGlobalField(globalValue: string, fallback = ""): [string, Dispatch<SetStateAction<string>>] {
  const [override, setOverride] = useState<string | null>(null);
  const set: Dispatch<SetStateAction<string>> = (next) => {
    setOverride((current) => {
      const base = resolveGlobalField(current, globalValue, fallback);
      return typeof next === "function" ? next(base) : next;
    });
  };
  return [resolveGlobalField(override, globalValue, fallback), set];
}
