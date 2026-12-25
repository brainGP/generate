import { bounds, partsOf, type Part } from "./parts";
import type { Box, Geometry, StepId, Stroke } from "./types";

/**
 * Three established ways to teach the same picture, built from the same measured lines:
 * line block-in (atelier practice), the grid, and shadow masses first.
 */
export const METHOD_IDS = ["lines", "grid", "tone"] as const;
export type MethodId = (typeof METHOD_IDS)[number];
/** `step` is the key for ink and scores; `from` lists the engine steps whose lines it teaches. */
export type Stage = { step: StepId; name: string; from: StepId[]; cells?: true };

const stage = (step: StepId, name: string, from: StepId[] = [step]): Stage => ({ step, name, from });
export const STAGES: Record<MethodId, Stage[]> = {
  lines: [stage("frame", "Frame"), stage("shapes", "Shapes"), stage("outline", "Outline"), stage("forms", "Forms"), stage("details", "Details"), stage("shade", "Shade"), stage("accents", "Darks")],
  grid: [stage("frame", "Grid"), { ...stage("outline", "Squares", ["outline", "forms", "details"]), cells: true }, stage("shade", "Shade"), stage("accents", "Darks")],
  tone: [stage("frame", "Frame"), stage("shapes", "Shapes"), stage("shade", "Shadow"), stage("accents", "Darks"), stage("outline", "Edges", ["outline", "forms"]), stage("details", "Details")],
};

/** Square size of the grid: four squares on the short side, never more than seven on the long one. */
export const cellSize = (w: number, h: number) => Math.max(Math.min(w, h) / 4, Math.max(w, h) / 7);

/** Start positions of the squares along one side. A last strip under a third of a square joins its neighbour. */
function cuts(size: number, n: number): number[] {
  const out = [0];
  for (let v = n; size - v > n / 3; v += n) out.push(v);
  return out;
}

/** The pieces of a line that fall inside a box. */
export function clip(s: Stroke, b: Box): Stroke[] {
  const out: Stroke[] = [];
  let run: Stroke = [];
  const end = () => { if (run.length >= 4) out.push(run); run = []; };
  for (let i = 2; i < s.length; i += 2) {
    const x = s[i - 2], y = s[i - 1], dx = s[i] - x, dy = s[i + 1] - y;
    let t0 = 0, t1 = 1, inside = true;
    for (const [p, q] of [[-dx, x - b.x], [dx, b.x + b.w - x], [-dy, y - b.y], [dy, b.y + b.h - y]]) {
      if (p === 0) { if (q < 0) inside = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
    }
    if (!inside || t0 >= t1) { end(); continue; }
    if (t0 > 0) end();
    if (!run.length) run.push(x + dx * t0, y + dy * t0);
    run.push(x + dx * t1, y + dy * t1);
    if (t1 < 1) end();
  }
  end();
  return out;
}
const size = (l: Stroke[]) => l.reduce((n, s) => { for (let i = 2; i < s.length; i += 2) n += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return n; }, 0);

export function gridLines(w: number, h: number): Stroke[] {
  const n = cellSize(w, h), out: Stroke[] = [];
  for (const x of cuts(w, n).slice(1)) out.push([x, 0, x, h]);
  for (const y of cuts(h, n).slice(1)) out.push([0, y, w, y]);
  return out;
}

/** The parts of one stage. Grid squares are named like a map: column letter, row number. */
export function stageParts(g: Geometry, s: Stage, method: MethodId): Part[] {
  if (s.step === "frame" && method === "grid") {
    const { width: w, height: h } = g, strokes = [[0, 0, w, 0, w, h, 0, h, 0, 0], ...gridLines(w, h)];
    return [{ strokes, box: { x: 0, y: 0, w, h } }];
  }
  const all = s.from.flatMap((f) => g.strokes[f]);
  if (!all.length) return [{ strokes: [], box: { x: 0, y: 0, w: g.width, h: g.height } }];
  if (!s.cells) return s.from.length === 1 ? partsOf(g, s.step) : partsOf({ ...g, strokes: { ...g.strokes, [s.step]: all } }, s.step);
  const n = cellSize(g.width, g.height), xs = cuts(g.width, n), ys = cuts(g.height, n), parts: Part[] = [];
  for (let r = 0; r < ys.length; r++) for (let c = 0; c < xs.length; c++) {
    const box = { x: xs[c], y: ys[r], w: (xs[c + 1] ?? g.width) - xs[c], h: (ys[r + 1] ?? g.height) - ys[r] }, strokes = all.flatMap((l) => clip(l, box));
    if (size(strokes) > 20) parts.push({ strokes, box, label: `${String.fromCharCode(65 + c)}${r + 1}` });
  }
  return parts.length ? parts : [{ strokes: all, box: bounds(all) }];
}

/** Which method suits this picture. Busy pictures are easier in squares; strong shadow with few lines suits tone. */
export function suggest(g: Geometry): MethodId {
  const s = g.strokes, lines = s.outline.length + s.forms.length + s.details.length;
  if (g.mode === "scene" && lines > 130) return "grid";
  if (s.accents.length > 120 && lines < 90 && g.mode === "scene") return "tone";
  return "lines";
}
