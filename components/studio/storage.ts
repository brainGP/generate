import type { StepId } from "@/lib/engine/types";
import type { Grade } from "@/lib/coach/pencil";
import type { MethodId } from "@/lib/engine/method";
import type { LessonView } from "@/lib/view";

/** One pencil line. Points are flat [x, y, pressure, ...] in sheet units. */
export type Ink = { step: StepId; pts: number[]; /** Laid down with the side of the pencil, for tone. */ soft?: true; /** Pencil grade; older drawings have none. */ grade?: Grade };
export type Progress = { /** When it was last changed. */ at?: number; step: number; /** Part or square within the step. */ part?: number; ink: Ink[]; scores: Partial<Record<StepId, number>> };

const key = (id: string) => `contour:progress:${id}`;
/** Each method keeps its own drawing. "Big to small" uses the plain lesson id. */
export const slot = (id: string, m: MethodId) => (m === "lines" ? id : `${id}:${m}`);
export const loadMethod = (id: string) => attempt(() => localStorage.getItem(`contour:method:${id}`) as MethodId | null, null);
export const saveMethod = (id: string, m: MethodId) => attempt(() => localStorage.setItem(`contour:method:${id}`, m), undefined);
const attempt = <T,>(fn: () => T, other: T): T => { try { return fn(); } catch { return other; } };

export const loadProgress = (id: string): Progress | null => attempt(() => {
  const p = JSON.parse(localStorage.getItem(key(id)) ?? "null");
  return p && typeof p.step === "number" && Array.isArray(p.ink) && p.scores ? (p as Progress) : null;
}, null);
/** Returns false when the browser has no room left. */
export const saveProgress = (id: string, p: Progress) => attempt(() => { localStorage.setItem(key(id), JSON.stringify(p)); return true; }, false);
export const dropProgress = (id: string) => attempt(() => localStorage.removeItem(key(id)), undefined);

let draft: LessonView | null = null;
export const saveDraft = (l: LessonView) => { draft = l; for (const m of ["lines", "grid", "tone"] as const) dropProgress(slot("draft", m)); attempt(() => localStorage.removeItem("contour:method:draft"), undefined); attempt(() => sessionStorage.setItem("contour:draft", JSON.stringify(l)), undefined); };
export const loadDraft = (): LessonView | null => draft ?? attempt(() => JSON.parse(sessionStorage.getItem("contour:draft") ?? "null"), null);

export const setNotice = (s: string) => attempt(() => sessionStorage.setItem("contour:notice", s), undefined);
export const takeNotice = (): string | null => attempt(() => { const s = sessionStorage.getItem("contour:notice"); sessionStorage.removeItem("contour:notice"); return s; }, null);
