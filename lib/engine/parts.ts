import type { Box, Geometry, StepId, Stroke } from "./types";

/** One sitting's worth of lines, close together on the sheet. */
export type Part = { strokes: Stroke[]; box: Box; /** Name of the grid square, if it is one. */ label?: string };

const PER_PART: Record<StepId, { lines: number; length: number }> = {
  frame: { lines: 99, length: 1e9 }, shapes: { lines: 14, length: 6500 }, outline: { lines: 14, length: 4200 }, forms: { lines: 22, length: 3000 },
  details: { lines: 42, length: 2200 }, shade: { lines: 220, length: 11000 }, accents: { lines: 220, length: 9000 },
};
const size = (l: Stroke[]) => l.reduce((n, s) => { for (let i = 2; i < s.length; i += 2) n += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return n; }, 0);
const middle = (s: Stroke, axis: 0 | 1) => { let a = Infinity, b = -Infinity; for (let i = axis; i < s.length; i += 2) { a = Math.min(a, s[i]); b = Math.max(b, s[i]); } return (a + b) / 2; };

export function bounds(strokes: Stroke[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (let i = 0; i < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); }
  return x1 < x0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Splits a step into neighbouring areas small enough to draw in one go, the one with the biggest line first. Shading keeps its order from the top left. */
export function partsOf(g: Geometry, step: StepId): Part[] {
  const max = PER_PART[step], split = (l: Stroke[], depth: number): Stroke[][] => {
    if (l.length < 4 || depth > 4 || (l.length <= max.lines && size(l) <= max.length)) return [l];
    const c = l.map((s) => [middle(s, 0), middle(s, 1)]), range = (a: 0 | 1) => Math.max(...c.map((p) => p[a])) - Math.min(...c.map((p) => p[a]));
    const axis = range(0) >= range(1) ? 0 : 1, order = l.map((_, i) => i).sort((a, b) => c[a][axis] - c[b][axis]), half = Math.ceil(l.length / 2);
    // Keep the engine's order (most important first) inside each half.
    const pick = (ids: number[]) => ids.sort((a, b) => a - b).map((i) => l[i]);
    return [...split(pick(order.slice(0, half)), depth + 1), ...split(pick(order.slice(half)), depth + 1)];
  };
  const parts = split(g.strokes[step], 0).map((strokes) => ({ strokes, box: bounds(strokes), top: Math.max(0, ...strokes.map((s) => size([s]))) }));
  if (step !== "shade" && step !== "accents") parts.sort((a, b) => b.top - a.top);
  return parts.map(({ strokes, box }) => ({ strokes, box }));
}

/** Visible area: its corner, zoom, and height in sheet units (the width is the sheet width divided by `z`). */
export type View = { x: number; y: number; z: number; h?: number };
export const WHOLE: View = { x: 0, y: 0, z: 1 };

/** Zooms so a part fills the sheet with a margin, at most 3.5 times. Returns the whole sheet when zooming would not help. */
export function viewOf(box: Box, w: number, h: number): View {
  const pad = Math.min(40, Math.min(w, h) * 0.06), ratio = Math.min(1.9, Math.max(0.6, w / h));
  // Long, thin pictures get a rounder window, otherwise a zoomed part would still be a narrow strip.
  const vw = Math.min(w, Math.max(box.w + pad * 2, (box.h + pad * 2) * ratio, w / (w / h > 1.9 ? 8 : 3.5))), vh = ratio === w / h ? (vw * h) / w : vw / ratio, z = w / vw;
  if (z < 1.25 && vh >= h * 0.8) return WHOLE;
  const place = (at: number, size: number, all: number) => (size >= all ? (all - size) / 2 : Math.min(all - size, Math.max(0, at - size / 2)));
  return { x: place(box.x + box.w / 2, vw, w), y: place(box.y + box.h / 2, vh, h), z, h: vh };
}
