import type { Grade } from "@/lib/coach/pencil";
import { gridLines } from "@/lib/engine/method";
import { WHOLE, type View } from "@/lib/engine/parts";
import { STEP_IDS, type Geometry, type StepId, type Stroke } from "@/lib/engine/types";
import type { Ink } from "./storage";

const len = (s: Stroke) => { let l = 0; for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return l; };

/** Fits a canvas to its box at device resolution and returns a context in sheet units. */
export function begin(c: HTMLCanvasElement, width: number, view: View = WHOLE): { g: CanvasRenderingContext2D; k: number } {
  const dpr = Math.min(3, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext("2d")!, k = (w / width) * view.z;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(k, 0, 0, k, -view.x * k, -view.y * k);
  g.lineCap = g.lineJoin = "round";
  return { g, k: k / dpr };
}

/** Draws strokes in order up to `progress` (0-1) of their combined length. */
export function guide(g: CanvasRenderingContext2D, strokes: Stroke[], color: string, width: number, progress = 1) {
  g.strokeStyle = color; g.lineWidth = width;
  let left = progress >= 1 ? Infinity : strokes.reduce((n, s) => n + len(s), 0) * progress;
  g.beginPath();
  for (const s of strokes) {
    if (left <= 0) break;
    g.moveTo(s[0], s[1]);
    for (let i = 2; i < s.length && left > 0; i += 2) {
      const d = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]), t = d > left ? left / d : 1;
      g.lineTo(s[i - 2] + (s[i] - s[i - 2]) * t, s[i - 1] + (s[i + 1] - s[i - 1]) * t);
      left -= d;
    }
  }
  g.stroke();
}

/** How each step looks once it is part of the picture. */
const LOOK: Record<StepId, [alpha: number, width: number]> = { frame: [0.1, 1], shapes: [0.12, 1], outline: [0.92, 2.3], forms: [0.82, 1.6], details: [0.72, 1.1], shade: [0.42, 0.9], accents: [0.55, 1] };

/** The lines of several steps with pencil weights. `strength` 1 is the finished drawing, less is a guide underneath. */
export function drawing(g: CanvasRenderingContext2D, geo: Geometry, steps: readonly StepId[], unit: number, strength = 1) {
  for (const s of steps) if (strength < 1 || (s !== "frame" && s !== "shapes")) guide(g, geo.strokes[s], `rgb(29 23 23 / ${LOOK[s][0] * strength})`, LOOK[s][1] * unit);
}
export const ALL = STEP_IDS;

export function grid(g: CanvasRenderingContext2D, w: number, h: number, color: string, width: number) {
  guide(g, gridLines(w, h), color, width);
}

/** Pencil: width follows pressure; the last segments are drawn from `from` for live strokes. */
const LEAD: Record<Grade, { width: number; tone: number }> = { "2H": { width: 0.75, tone: 0.42 }, HB: { width: 0.95, tone: 0.72 }, "2B": { width: 1.15, tone: 0.88 }, "4B": { width: 1.4, tone: 0.96 }, "6B": { width: 1.7, tone: 1 } };
export function pencil(g: CanvasRenderingContext2D, pts: number[], size: number, grade: Grade = "2B", from = 0) {
  // Mixed with white instead of made transparent, so overlapping segments do not show as beads.
  const { width, tone } = LEAD[grade], unit = size * width, ink = `rgb(${[29, 23, 23].map((v) => Math.round(255 - (255 - v) * tone)).join(" ")})`;
  g.strokeStyle = ink;
  if (pts.length === 3) { g.fillStyle = ink; g.beginPath(); g.arc(pts[0], pts[1], unit, 0, 7); g.fill(); return; }
  for (let i = Math.max(3, from); i < pts.length; i += 3) {
    const a = i - 3, b = i, z = Math.max(0, i - 6);
    g.lineWidth = unit * (0.9 + 2.2 * ((pts[a + 2] + pts[b + 2]) / 2));
    g.beginPath();
    g.moveTo((pts[z] + pts[a]) / 2, (pts[z + 1] + pts[a + 1]) / 2);
    g.quadraticCurveTo(pts[a], pts[a + 1], (pts[a] + pts[b]) / 2, (pts[a + 1] + pts[b + 1]) / 2);
    if (i + 3 >= pts.length) g.lineTo(pts[b], pts[b + 1]);
    g.stroke();
  }
}

/** Half the width of the shading pencil, in sheet units. */
export const SOFT = 11;
/** The side of the pencil: one even, translucent band that gets darker each time you go over it. */
export function shader(g: CanvasRenderingContext2D, pts: number[], grade: Grade = "2B") {
  g.save();
  g.lineWidth = SOFT * 2; g.strokeStyle = `rgb(29 23 23 / ${{ "2H": 0.06, HB: 0.1, "2B": 0.16, "4B": 0.26, "6B": 0.4 }[grade]})`;
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  if (pts.length === 3) g.lineTo(pts[0] + 0.1, pts[1]);
  for (let i = 3; i < pts.length; i += 3) g.quadraticCurveTo(pts[i - 3], pts[i - 2], (pts[i - 3] + pts[i]) / 2, (pts[i - 2] + pts[i + 1]) / 2);
  g.stroke(); g.restore();
}
export const mark = (g: CanvasRenderingContext2D, i: Ink, unit: number) => (i.soft ? shader(g, i.pts, i.grade) : pencil(g, i.pts, unit, i.grade));

/** A dot on every start, end and sharp turn: enough to place a line, not enough to trace it. */
export function marks(g: CanvasRenderingContext2D, strokes: Stroke[], color: string, r: number) {
  g.fillStyle = color; g.beginPath();
  const dot = (x: number, y: number) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); };
  for (const s of strokes) {
    dot(s[0], s[1]); dot(s[s.length - 2], s[s.length - 1]);
    let run = 0;
    for (let i = 2; i < s.length - 2; i += 2) {
      const ax = s[i] - s[i - 2], ay = s[i + 1] - s[i - 1], bx = s[i + 2] - s[i], by = s[i + 3] - s[i + 1];
      run += Math.hypot(ax, ay);
      if (run > 26 && (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1) < 0.82) { dot(s[i], s[i + 1]); run = 0; }
    }
  }
  g.fill();
}

/** The photo as five flat greys, which is what squinting does. Returns null if the picture cannot be read. */
export function tones(img: HTMLImageElement): HTMLCanvasElement | null {
  const w = 480, h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth)), small = document.createElement("canvas"), c = document.createElement("canvas");
  small.width = 120; small.height = Math.max(1, Math.round((120 * h) / w)); c.width = w; c.height = h;
  const a = small.getContext("2d")!, g = c.getContext("2d", { willReadFrequently: true })!;
  a.imageSmoothingQuality = g.imageSmoothingQuality = "high";
  a.drawImage(img, 0, 0, small.width, small.height); g.drawImage(small, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), L: number[] = [];
  for (let i = 0; i < d.data.length; i += 4) L.push(0.2126 * d.data[i] + 0.7152 * d.data[i + 1] + 0.0722 * d.data[i + 2]);
  const sorted = L.filter((_, i) => i % 7 === 0).sort((x, y) => x - y), lo = sorted[Math.floor(sorted.length * 0.02)] ?? 0, hi = sorted[Math.floor(sorted.length * 0.98)] ?? 255;
  L.forEach((v, i) => { const q = Math.round(Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo))) * 4) / 4; for (let k = 0; k < 3; k++) d.data[i * 4 + k] = [29, 23, 23][k] + (249 - [29, 23, 23][k]) * q; });
  g.putImageData(d, 0, 0);
  return c;
}

export const inkStrokes = (ink: Ink[]): Stroke[] => ink.flatMap(({ pts, soft }) => (soft ? [pts, shift(pts, 6, -6), shift(pts, -6, 6)] : [pts])).map((pts) => { const s: Stroke = []; for (let i = 0; i < pts.length; i += 3) s.push(pts[i], pts[i + 1]); if (s.length === 2) s.push(s[0] + 0.5, s[1]); return s; });

const shift = (p: number[], x: number, y: number) => p.map((v, i) => v + (i % 3 === 0 ? x : i % 3 === 1 ? y : 0));

/** Renders the finished drawing on white, without guides. */
export function exportDrawing(ink: Ink[], width: number, height: number, scale = 2): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(width * scale); c.height = Math.round(height * scale);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.scale(scale, scale); g.lineCap = g.lineJoin = "round";
  for (const i of ink) if (i.step !== "frame" && i.step !== "shapes") mark(g, i, 1.6);
  return c;
}
