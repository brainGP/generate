import { STEP_IDS, type StepId } from "@/lib/engine/types";

export type Log = Partial<Record<StepId, number[]>>;
const KEY = "contour:practice";
const attempt = <V,>(fn: () => V, other: V): V => { try { return fn(); } catch { return other; } };

export const loadLog = (): Log => attempt(() => { const l = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return Object.fromEntries(STEP_IDS.filter((s) => Array.isArray(l?.[s])).map((s) => [s, l[s].filter((n: unknown) => typeof n === "number")])); }, {});
export function addToLog(id: StepId, score: number): Log {
  const log = loadLog(), next = { ...log, [id]: [...(log[id] ?? []), score].slice(-30) };
  attempt(() => localStorage.setItem(KEY, JSON.stringify(next)), undefined);
  return next;
}

/** The step with the lowest average over all checked lessons in this browser. Null until something has been checked. */
export function weakest(all: Partial<Record<StepId, number>>[]): StepId | null {
  let low: StepId | null = null, worst = Infinity;
  for (const s of STEP_IDS) {
    const l = all.map((p) => p[s]).filter((n): n is number => typeof n === "number");
    if (!l.length) continue;
    const m = l.reduce((a, b) => a + b, 0) / l.length;
    if (m < worst) { worst = m; low = s; }
  }
  return low;
}
export const lessonScores = (): Partial<Record<StepId, number>>[] => attempt(() =>
  Object.keys(localStorage).filter((k) => k.startsWith("contour:progress:")).map((k) => attempt(() => JSON.parse(localStorage.getItem(k)!).scores ?? {}, {})), []);
