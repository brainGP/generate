import { measure, vanishingPoint } from "./facts";
import { lineStrength, tangentFlow } from "./flow";
import { boundaries, Coverage, hatch, join, simplify, smooth, strokeLength, traceEdges } from "./lines";
import { blur, gradient, grow, toLab, type Raster } from "./raster";
import { borders } from "./rescue";
import { segment } from "./segment";
import { SHEET, type Box, type Detail, type Geometry, type Scope, type Stroke } from "./types";

export type Hints = {
  /** Frame drawn by the person, in sheet units. */
  box?: Box | null;
  /** The recogniser's soft subject map covering the whole picture, any size. */
  subject?: { w: number; h: number; data: Uint8Array } | null;
  /** "auto" cuts the subject out only over a plain background; otherwise everything is drawn. */
  scope?: Scope;
  /** How much to draw: fewer, larger lines or every small mark. */
  detail?: Detail;
  /** Exact subject mask at image size, when one is known (the built-in samples). */
  mask?: Uint8Array;
};

/** The engine reads the picture at this long edge. */
export const WORK_EDGE = 1000;
const CUT_EDGE = 520;

const quantile = (v: Float32Array, q: number, use?: Uint8Array) => {
  const s: number[] = [];
  for (let i = 0; i < v.length; i += 3) if (!use || use[i]) s.push(v[i]);
  s.sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0;
};
const rect = (b: Box): Stroke => [b.x, b.y, b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.x, b.y + b.h, b.x, b.y];

/** Bilinear resize of a single-channel map. */
function resample(m: { w: number; h: number; data: ArrayLike<number> }, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.min(m.w - 1.001, Math.max(0, ((x + 0.5) / w) * m.w - 0.5)), v = Math.min(m.h - 1.001, Math.max(0, ((y + 0.5) / h) * m.h - 0.5));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, p = j * m.w + i;
    out[y * w + x] = (m.data[p] * (1 - a) + m.data[p + 1] * a) * (1 - b) + (m.data[p + m.w] * (1 - a) + m.data[p + m.w + 1] * a) * b;
  }
  return out;
}

/** Finds the subject on a smaller copy, which is faster and steadier than full size. */
function cutOut(lab: Float32Array, w: number, h: number, hints: Hints, box: Box | null, plain: boolean): Uint8Array | null {
  const f = Math.max(1, Math.max(w, h) / CUT_EDGE), sw = Math.max(1, Math.round(w / f)), sh = Math.max(1, Math.round(h / f)), small = new Float32Array(sw * sh * 3);
  const soft = f > 1 ? blur(lab, w, h, f * 0.45, 3) : lab;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const p = Math.min(h - 1, Math.round((y + 0.5) * (h / sh) - 0.5)) * w + Math.min(w - 1, Math.round((x + 0.5) * (w / sw) - 0.5));
    for (let c = 0; c < 3; c++) small[(y * sw + x) * 3 + c] = soft[p * 3 + c];
  }
  const g = gradient(blur(small, sw, sh, 1, 3), sw, sh), b = box && { x: box.x / f, y: box.y / f, w: box.w / f, h: box.h / f };
  const m = segment(small, g, sw, sh, b, hints.subject ? resample(hints.subject, sw, sh) : null, plain);
  if (!m) return null;
  return resample({ w: sw, h: sh, data: m.map((v) => v * 255) }, w, h).map((v) => (v > 127 ? 1 : 0));
}

function construction(b: Box, pad: number): Stroke[] {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, t = pad;
  const ticks = [0.25, 0.75].flatMap((q) => [
    [b.x + b.w * q, b.y - t, b.x + b.w * q, b.y + t], [b.x + b.w * q, b.y + b.h - t, b.x + b.w * q, b.y + b.h + t],
    [b.x - t, b.y + b.h * q, b.x + t, b.y + b.h * q], [b.x + b.w - t, b.y + b.h * q, b.x + b.w + t, b.y + b.h * q],
  ]);
  return [rect(b), [cx, b.y - 2 * t, cx, b.y + b.h + 2 * t], [b.x - 2 * t, cy, b.x + b.w + 2 * t, cy], ...ticks];
}

const LEVEL = { simple: { t: 1.8, len: 2, n: 0.35, gap: 1.35 }, balanced: { t: 1, len: 1, n: 1, gap: 1 }, fine: { t: 0.65, len: 0.65, n: 1.8, gap: 0.85 } };

/** Turns a picture into ordered drawing steps. Pure and deterministic: every line comes from the pixels. */
export function buildGeometry(img: Raster, hints: Hints = {}): Geometry {
  const { w, h } = img, N = w * h, k = SHEET / Math.max(w, h), diag = Math.hypot(w, h), width = Math.round(w * k), height = Math.round(h * k);
  const level = LEVEL[hints.detail ?? "balanced"], scope = hints.scope ?? "auto";
  const lab = toLab(img), frame: Box | null = hints.box ? { x: hints.box.x / k, y: hints.box.y / k, w: hints.box.w / k, h: hints.box.h / k } : null;
  let mask = scope === "whole" ? null : hints.mask ?? cutOut(lab, w, h, hints, frame, scope === "auto");
  const everywhere = borders(lab, w, h, new Uint8Array(N).fill(1), 9 * level.t);
  // Nobody asked to leave anything out, so a cut is only right when next to nothing is lost by it.
  if (mask && scope === "auto" && !hints.mask) {
    const near = grow(mask, w, h, Math.round(diag * 0.012));
    let lost = 0, all = 0;
    for (const s of everywhere) for (let i = 0; i < s.length; i += 2) { const p = (s[i + 1] | 0) * w + (s[i] | 0); if (frame && !(s[i] > frame.x && s[i] < frame.x + frame.w && s[i + 1] > frame.y && s[i + 1] < frame.y + frame.h)) continue; all++; if (!near[p]) lost++; }
    if (lost > all * 0.15) mask = null;
  }

  let box: Box = frame ?? { x: 0, y: 0, w, h };
  const allow = mask ? grow(mask, w, h, -Math.round(diag * 0.003)) : new Uint8Array(N).fill(1);
  if (mask) {
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let p = 0; p < N; p++) if (mask[p]) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  } else if (frame) for (let p = 0; p < N; p++) { const x = p % w, y = (p / w) | 0; allow[p] = x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h ? 1 : 0; }

  // One tone channel in which colours of equal brightness still differ.
  const tone0 = new Float32Array(N), L = new Float32Array(N);
  for (let p = 0; p < N; p++) { L[p] = lab[p * 3]; tone0[p] = L[p] + 0.35 * lab[p * 3 + 1] + 0.25 * lab[p * 3 + 2]; }
  const lines = (pre: number, sigma: number, along: number, high: number) => {
    const g = gradient(blur(lab, w, h, pre, 3), w, h), flow = tangentFlow(g.gx, g.gy, g.mag, w, h);
    const mag = lineStrength(pre > 1.2 ? blur(tone0, w, h, pre * 0.6) : tone0, flow, w, h, sigma, along);
    const hi = level.t * Math.min(high * 2, Math.max(high * 0.28, quantile(mag, 0.93, allow)));
    // Thin across the flow, then chain and join.
    const gx = flow.ty.map((v) => -v), found = traceEdges({ mag, gx, gy: flow.tx }, w, h, hi, hi * 0.4, allow);
    const weight = new Map<Stroke, number>();
    const joined = join(found, diag * 0.007);
    for (const s of joined) { let v = 0; for (let i = 0; i < s.length; i += 2) v += mag[(s[i + 1] | 0) * w + (s[i] | 0)]; weight.set(s, v); }
    return joined.sort((a, b) => weight.get(b)! - weight.get(a)!);
  };
  const seen = new Coverage(w, h, Math.max(2, Math.round(diag * 0.0035)));
  const clean = (s: Stroke) => simplify(smooth(s, 2.2), 0.35);
  const take = (from: Stroke[], min: number, limit: number) => {
    const out: Stroke[] = [];
    for (const l of from) {
      if (out.length >= limit) break;
      for (const s of seen.fresh(l)) if (strokeLength(s) >= min && out.length < limit) { seen.mark(s); out.push(clean(s)); }
    }
    return out;
  };

  let outline: Stroke[], envelope: Stroke[];
  const big = lines(2, 2, 6, 1.7);
  if (mask) {
    const rings = boundaries(mask, w, h).filter((s) => strokeLength(s) > diag * 0.04).slice(0, 24);
    outline = rings.map((s) => simplify(smooth(s, 5), 0.28));
    envelope = rings.filter((s, i) => i === 0 || strokeLength(s) > diag * 0.2).slice(0, 6).map((s) => simplify(smooth(s, 5), diag * 0.016));
    rings.forEach((s) => seen.mark(s));
  } else {
    outline = take(big, diag * 0.07, Math.round(60 * Math.sqrt(level.n)));
    envelope = outline.filter((s) => strokeLength(s) > diag * 0.12).slice(0, 26).map((s) => simplify(s, diag * 0.014));
  }
  const forms = take(big, diag * 0.026 * level.len, Math.round(220 * level.n));
  const details = take(lines(0.5, 0.75, 2.6, 1.15), diag * 0.008 * level.len, Math.round(850 * level.n));

  // Then every clear border that still has no line. The longest join the outline, short ones are taught with the details.
  const inside = everywhere.flatMap((s) => {
    const out: Stroke[] = [];
    let run: Stroke = [];
    for (let i = 0; i <= s.length; i += 2) {
      if (i < s.length && allow[(s[i + 1] | 0) * w + (s[i] | 0)]) run.push(s[i], s[i + 1]);
      else { if (run.length > 8) out.push(run); run = []; }
    }
    return out;
  });
  for (const s of take(inside, diag * 0.018 * level.len, Math.round(260 * level.n))) {
    const l = strokeLength(s);
    (!mask && l >= diag * 0.1 ? outline : l >= diag * 0.045 ? forms : details).push(s);
  }

  // Tone. Four layers of hatching build up the way a hand does it: thin all over, then denser, then crossed.
  const tone = blur(L, w, h, diag * 0.0028), lo = quantile(tone, 0.03, allow), hi = quantile(tone, 0.97, allow), span = hi - lo;
  const cut = (q: number, cap: number) => Math.min(lo + span * q, cap);
  const under = (t: number) => (x: number, y: number) => allow[y * w + x] === 1 && tone[y * w + x] < t;
  const gap = level.gap * Math.max(5.5, Math.min(11, Math.sqrt(box.w * box.h) / 88)), min = gap * 1.1, A = -Math.PI / 4, B = Math.PI / 5, flat = span < 8;
  const shade = flat ? [] : [...hatch(under(cut(0.62, 84)), w, h, gap, A, min), ...hatch(under(cut(0.42, 62)), w, h, gap, A, min, gap / 2)];
  const accents = flat ? [] : [...hatch(under(cut(0.27, 44)), w, h, gap * 0.8, B, min), ...hatch(under(cut(0.13, 26)), w, h, gap * 0.8, Math.PI / 2 + 0.2, min)];

  const vanishing = mask ? null : vanishingPoint(big, w, h);
  const facts = { ...measure(L, mask, w, h), vanishing: vanishing && { x: Math.round(vanishing.x * k), y: Math.round(vanishing.y * k) } };
  const recede: Stroke[] = [];
  if (vanishing) {
    // The horizon, then a line from each corner to the point where everything meets.
    recede.push([0, vanishing.y, w, vanishing.y]);
    for (const [x, y] of [[0, h], [w, h], [0, 0], [w, 0]]) recede.push([x, y, vanishing.x, vanishing.y]);
  }

  const scale = (list: Stroke[], limit = 1200) => list.slice(0, limit).map((s) => s.map((v, i) => Math.round(Math.min(i % 2 ? height : width, Math.max(0, v * k)))));
  return {
    width, height, mode: mask ? "object" : "scene",
    box: { x: Math.round(box.x * k), y: Math.round(box.y * k), w: Math.round(box.w * k), h: Math.round(box.h * k) },
    strokes: {
      frame: [...scale(construction(box, Math.max(4, Math.min(box.w, box.h) * 0.025))), ...scale(recede)],
      shapes: scale(envelope), outline: scale(outline), forms: scale(forms), details: scale(details),
      shade: scale(shade, 2600), accents: scale(accents, 2600),
    },
    facts,
  };
}
