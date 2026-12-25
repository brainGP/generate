import type { Grade, Grip } from "@/lib/coach/pencil";
import type { Box, Geometry, StepId, Stroke } from "@/lib/engine/types";
import { STEP_IDS } from "@/lib/engine/types";
import { english, type T } from "@/lib/i18n";

/** One short exercise per drawing skill. Each uses the key of the lesson step it helps with. */
export type Drill = {
  id: StepId; name: string; how: string; why: string; grade: Grade; grip: Grip; help: "trace" | "marks";
  /** How far a line may be off, in sheet units. */ tolerance: number;
};
export const DRILLS: Record<StepId, Drill> = {
  frame: { id: "frame", name: "Measuring", how: "Copy the three boxes. Compare width with height before you draw each one.", why: "If the first box is right, everything inside it falls into place.", grade: "2H", grip: "point", help: "marks", tolerance: 22 },
  shapes: { id: "shapes", name: "Blocking in", how: "Copy both shapes with straight lines, corner to corner. Move your whole arm.", why: "Seeing a complicated thing as a few straight lines is what makes it possible to draw.", grade: "2H", grip: "point", help: "marks", tolerance: 20 },
  outline: { id: "outline", name: "Slow contours", how: "Follow the edge in one slow line. Let your eyes lead and your hand keep the same speed.", why: "A slow, steady line looks more certain than ten quick ones.", grade: "HB", grip: "point", help: "trace", tolerance: 14 },
  forms: { id: "forms", name: "Ellipses", how: "Draw each ellipse in one turn. Circle above the paper twice before you touch it.", why: "Cups, wheels, eyes and lenses are all ellipses seen at an angle.", grade: "HB", grip: "point", help: "trace", tolerance: 14 },
  details: { id: "details", name: "Small marks", how: "Copy the short curves one by one. Press at the start and lift at the end.", why: "Hair, grass and lashes come from marks that all follow one direction.", grade: "HB", grip: "point", help: "marks", tolerance: 13 },
  shade: { id: "shade", name: "Even tone", how: "Fill the three squares with one even grey. Use the side of the pencil and light, close strokes.", why: "An even tone reads as a surface. A patchy one reads as scribble.", grade: "2B", grip: "side", help: "trace", tolerance: 0 },
  accents: { id: "accents", name: "Five greys", how: "Leave the first box white. Make each box darker than the one before, up to your darkest dark.", why: "Drawings look flat when every shadow is the same grey.", grade: "4B", grip: "side", help: "trace", tolerance: 0 },
};
export const DRILL_IDS = STEP_IDS;
export const isTonal = (id: StepId) => id === "shade" || id === "accents";
export const W = 1000, H = 720;

/** Small repeatable random numbers, so one exercise can be shown again. */
function random(seed: number) {
  let a = seed >>> 0;
  return (lo = 0, hi = 1) => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo); };
}
const boxLine = (b: Box): Stroke => [b.x, b.y, b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.x, b.y + b.h, b.x, b.y];
const curve = (n: number, at: (t: number) => [number, number]): Stroke => Array.from({ length: n + 1 }, (_, i) => at(i / n)).flat().map((v) => Math.round(v * 10) / 10);

export type Exercise = { strokes: Stroke[]; /** Areas to shade, from light to dark. */ areas: Box[] };

/** A new version of an exercise. The same seed always gives the same one. */
export function makeExercise(id: StepId, seed: number): Exercise {
  const r = random(seed * 7919 + STEP_IDS.indexOf(id)), TAU = Math.PI * 2;
  switch (id) {
    case "frame": return { areas: [], strokes: [0, 1, 2].map((i) => { const w = r(110, 260), h = r(130, 520); return boxLine({ x: 40 + i * 320 + r(0, 270 - w), y: r(50, H - 50 - h), w, h }); }) };
    case "shapes": return { areas: [], strokes: [[290, 360, 7], [740, 360, 5]].map(([cx, cy, n]) => {
      const turn = r(0, TAU), s: Stroke = Array.from({ length: n }, (_, i) => { const a = turn + ((i + r(-0.22, 0.22)) / n) * TAU, d = r(130, 235); return [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 1.15]; }).flat();
      return [...s, s[0], s[1]].map(Math.round);
    }) };
    case "outline": {
      const wave = [2, 3, 5].map((k) => ({ k, a: r(8, 95 / k + 14), p: r(0, TAU) }));
      const blob = curve(120, (t) => { const a = t * TAU, d = 215 + wave.reduce((n, w) => n + w.a * Math.sin(w.k * a + w.p), 0); return [345 + Math.cos(a) * d, 360 + Math.sin(a) * d]; });
      const p = r(0, TAU), k = r(0.9, 1.7), b = r(50, 95);
      return { areas: [], strokes: [blob, curve(60, (t) => [800 + Math.sin(t * TAU * k + p) * b, 70 + t * 580])] };
    }
    case "forms": return { areas: [], strokes: [[250, 190], [740, 190], [250, 520], [740, 520]].map(([cx, cy]) => {
      const a = r(140, 205), b = a * r(0.2, 0.75), q = r(-0.35, 0.35);
      return curve(64, (t) => { const x = Math.cos(t * TAU - Math.PI / 2) * a, y = Math.sin(t * TAU - Math.PI / 2) * b; return [cx + x * Math.cos(q) - y * Math.sin(q), cy + x * Math.sin(q) + y * Math.cos(q)]; });
    }) };
    case "details": {
      const lean = r(-0.5, 0.5), bend = r(20, 42) * (r() < 0.5 ? -1 : 1);
      return { areas: [], strokes: Array.from({ length: 21 }, (_, i) => {
        const cx = 130 + (i % 7) * 122 + r(-14, 14), cy = 150 + Math.floor(i / 7) * 210 + r(-14, 14), a = -Math.PI / 2 + lean + ((i % 7) - 3) * 0.09, l = r(85, 135);
        return curve(10, (t) => { const u = (t - 0.5) * l, v = bend * (4 * t * (1 - t)); return [cx + Math.cos(a) * u - Math.sin(a) * v, cy + Math.sin(a) * u + Math.cos(a) * v]; });
      }) };
    }
    default: {
      const areas = id === "shade" ? [0, 1, 2].map((i) => ({ x: 60 + i * 305, y: 225, w: 270, h: 270 })) : [0, 1, 2, 3, 4].map((i) => ({ x: 50 + i * 180, y: 210, w: 180, h: 300 }));
      return { areas, strokes: areas.map(boxLine) };
    }
  }
}

/** Lets the lesson's own paper show an exercise. */
export const asGeometry = (id: StepId, strokes: Stroke[]): Geometry => ({
  width: W, height: H, mode: "scene", box: { x: 0, y: 0, w: W, h: H }, facts: { light: null, gaps: 0, symmetry: null, widest: null, vanishing: null },
  strokes: { ...(Object.fromEntries(STEP_IDS.map((s) => [s, []])) as unknown as Geometry["strokes"]), [id]: strokes },
});

export type Verdict = { score: number; message: string };
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));

/** `cells`: how dark each small part of each square is, 0-1. `spill`: how dark the paper just outside is. */
export function judgeEven(cells: number[][], spill: number, t: T = english): Verdict {
  const all = cells.flat(), filled = all.filter((v) => v > 0.05).length / Math.max(1, all.length);
  if (filled < 0.02) return { score: 0, message: t("Fill the squares on the paper first, then check them.") };
  const uneven = mean(cells.map((c) => { const m = mean(c); return m < 0.03 ? 1 : Math.sqrt(mean(c.map((v) => (v - m) ** 2))) / m; })), averages = cells.map(mean), apart = Math.max(...averages) - Math.min(...averages);
  const score = clamp(filled * 100 - Math.max(0, uneven - 0.08) * 110 - Math.max(0, apart - 0.06) * 120 - Math.max(0, spill - 0.02) * 150);
  const message = filled < 0.9 ? t("Some parts are still bare. Fill each square right up to its edges.")
    : spill > 0.08 ? t("The tone runs over the edges. Slow down near the border and turn the stroke there.")
    : uneven > 0.25 ? t("The tone is patchy. Go over the pale parts lightly instead of pressing harder.")
    : apart > 0.14 ? t("Each square is even, but they do not match. Aim for the same grey in all three.")
    : t("Even from edge to edge. That is what a calm shadow looks like.");
  return { score, message };
}

/** `levels`: how dark each of the five boxes is, 0-1, from the one that stays white. */
export function judgeSteps(levels: number[], t: T = english): Verdict {
  if (Math.max(...levels) < 0.05) return { score: 0, message: t("Shade the boxes on the paper first, then check them.") };
  const top = Math.max(...levels), want = [0, 0.25, 0.5, 0.75, 1], range = Math.min(1, top / 0.7), wrong = levels.findIndex((v, i) => i > 0 && v <= levels[i - 1] + 0.03);
  const off = mean(levels.map((v, i) => Math.abs(v / top - want[i])));
  const score = clamp((100 - Math.max(0, off - 0.04) * 260) * (0.6 + 0.4 * range) - (wrong > 0 ? 15 : 0));
  const message = levels[0] > 0.06 ? t("The first box should stay clean paper. White is one of your greys too.")
    : wrong > 0 ? t("Box {n} is not darker than the one before it. Add another layer to it.", { n: wrong + 1 })
    : range < 0.85 ? t("The steps are clear, but the last box could be much darker. Take a softer pencil and add layers.")
    : off > 0.1 ? t("The order is right. Now make the jumps between the boxes equally large.")
    : t("Five clear steps from white to dark. Use the darkest one sparingly.");
  return { score, message };
}
