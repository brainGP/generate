import { blur, components, grow, type Gradient } from "./raster";
import type { Box } from "./types";

type Cluster = { c: number[]; v: number[]; n: number };

function cluster(lab: Float32Array, px: number[], k: number): Cluster[] {
  if (!px.length) return [];
  const step = Math.max(1, Math.floor(px.length / 4000));
  const pts: number[] = [];
  for (let i = 0; i < px.length; i += step) pts.push(px[i]);
  // Farthest-point seeding keeps the result deterministic.
  const cs: number[][] = [[0, 1, 2].map((c) => lab[pts[0] * 3 + c])];
  const d2 = (p: number, m: number[]) => (lab[p * 3] - m[0]) ** 2 + (lab[p * 3 + 1] - m[1]) ** 2 + (lab[p * 3 + 2] - m[2]) ** 2;
  while (cs.length < k) {
    let far = pts[0], best = -1;
    for (const p of pts) { const d = Math.min(...cs.map((m) => d2(p, m))); if (d > best) { best = d; far = p; } }
    if (best < 9) break;
    cs.push([0, 1, 2].map((c) => lab[far * 3 + c]));
  }
  let out: Cluster[] = [];
  for (let it = 0; it < 8; it++) {
    const acc = cs.map(() => ({ s: [0, 0, 0], q: [0, 0, 0], n: 0 }));
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      cs.forEach((m, i) => { const d = d2(p, m); if (d < bd) { bd = d; bi = i; } });
      const a = acc[bi]; a.n++;
      for (let c = 0; c < 3; c++) { const v = lab[p * 3 + c]; a.s[c] += v; a.q[c] += v * v; }
    }
    acc.forEach((a, i) => { if (a.n) cs[i] = a.s.map((s) => s / a.n); });
    out = acc.flatMap((a, i) => a.n ? [{ c: cs[i], v: a.q.map((q, c) => Math.max(6, q / a.n - cs[i][c] ** 2)), n: a.n / pts.length }] : []);
  }
  return out;
}

const cost = (lab: Float32Array, p: number, cl: Cluster[]) => {
  let best = 60;
  for (const m of cl) {
    let d = -Math.log(m.n + 0.01);
    for (let c = 0; c < 3; c++) d += (lab[p * 3 + c] - m.c[c]) ** 2 / (2 * m.v[c]) + 0.5 * Math.log(m.v[c]);
    if (d < best) best = d;
  }
  return best;
};

/** Marker-based watershed: floods both markers over the gradient so they meet on real edges. */
function watershed(mag: Float32Array, marker: Uint8Array, w: number, h: number): Uint8Array {
  const out = marker.slice(), buckets: number[][] = Array.from({ length: 256 }, () => []);
  const lvl = (p: number) => Math.min(255, (mag[p] * 14) | 0);
  const push = (p: number, from: number) => {
    const y = (p / w) | 0, x = p - y * w;
    const add = (q: number) => { if (!out[q]) { out[q] = out[p]; buckets[Math.max(from, lvl(q))].push(q); } };
    if (x) add(p - 1);
    if (x < w - 1) add(p + 1);
    if (y) add(p - w);
    if (y < h - 1) add(p + w);
  };
  for (let p = 0; p < w * h; p++) if (marker[p]) push(p, 0);
  for (let b = 0; b < 256; b++) for (let i = 0; i < buckets[b].length; i++) push(buckets[b][i], b);
  return out;
}

/**
 * Separates the subject from its background.
 * `box` (pixels) is the person's frame; `saliency` (0-255 per pixel) is the recogniser's soft guess.
 * Returns null when no believable single subject exists; the caller then draws the whole scene.
 */
export function segment(
  lab: Float32Array, grad: Gradient, w: number, h: number, box: Box | null, saliency: Uint8Array | null, plainOnly = false,
): Uint8Array | null {
  const N = w * h, diag = Math.hypot(w, h);
  const rim = Math.max(3, Math.round(Math.min(w, h) * 0.025));
  const b = box ?? { x: rim, y: rim, w: w - 2 * rim, h: h - 2 * rim };
  const inside = (p: number) => { const x = p % w, y = (p / w) | 0; return x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h; };
  let mask: Uint8Array;

  // Trust the recogniser when it is decided: most pixels clearly in or out, and a sensible amount in.
  let sure1 = 0, unsure = 0;
  if (saliency) for (let p = 0; p < N; p++) { if (saliency[p] > 190) sure1++; else if (saliency[p] > 60) unsure++; }
  // Without a frame, a small find is probably one item in a larger picture, so it is not enough.
  const guided = saliency !== null && sure1 > N * (box ? 0.008 : 0.12) && unsure < sure1 * 0.45;

  if (guided) {
    // It is soft at the edges, so it only seeds the flood; the picture's own edges decide the outline.
    const core = new Uint8Array(N), out = new Uint8Array(N), marker = new Uint8Array(N), pad = Math.max(2, Math.round(diag * 0.004));
    for (let p = 0; p < N; p++) { core[p] = saliency![p] > 205 ? 1 : 0; out[p] = saliency![p] > 22 ? 1 : 0; }
    const inner = grow(core, w, h, -pad), kept = grow(inner, w, h, pad + 1), outer = grow(out, w, h, pad);
    for (let p = 0; p < N; p++) marker[p] = inner[p] || (core[p] && !kept[p]) ? 1 : outer[p] ? 0 : 2;
    mask = watershed(grad.mag, marker, w, h);
  } else {
    const smooth = blur(lab, w, h, 1.2, 3);
    const bgPx: number[] = [], inPx: number[] = [];
    for (let p = 0; p < N; p++) (inside(p) ? inPx : bgPx).push(p);
    if (bgPx.length < 40) return null;
    const bg = cluster(smooth, bgPx, 6);
    const score = new Float32Array(N);
    let fgPx = inPx.filter((p) => cost(smooth, p, bg) > 14);
    if (fgPx.length < N * 0.004) return null;
    for (let it = 0; it < 3; it++) {
      const fg = cluster(smooth, fgPx, 7);
      for (const p of inPx) score[p] = Math.max(-12, Math.min(12, cost(smooth, p, bg) - cost(smooth, p, fg)));
      fgPx = inPx.filter((p) => score[p] > 0);
      if (fgPx.length < N * 0.004) return null;
    }
    const soft = blur(score, w, h, 1.6);
    // Strongest edge nearby: thin grey parts sit next to a hard edge, soft shadows do not.
    const hard = new Uint8Array(N);
    for (let p = 0; p < N; p++) hard[p] = grad.mag[p] > 6 ? 1 : 0;
    const nearEdge = grow(hard, w, h, 2);
    const sure = new Uint8Array(N), maybe = new Uint8Array(N);
    for (const p of inPx) {
      // A soft, colourless darkening of the background is a cast shadow, not the subject.
      let shadow = false;
      if (!nearEdge[p])
        for (const m of bg) {
          const dl = m.c[0] - smooth[p * 3], dc = Math.hypot(smooth[p * 3 + 1] - m.c[1], smooth[p * 3 + 2] - m.c[2]);
          if (dl > 0 && dl < 34 && dc < 3 + dl * 0.12) { shadow = true; break; }
        }
      if (shadow) maybe[p] = 1;
      else if (soft[p] > 3 || (score[p] > 8 && nearEdge[p])) sure[p] = 1;
      else if (soft[p] > -3) maybe[p] = 1;
    }
    const core = grow(sure, w, h, -1), marker = new Uint8Array(N);
    // Parts only a few pixels wide vanish under erosion, so keep their own pixels as seeds.
    const regrown = grow(core, w, h, 2);
    for (let p = 0; p < N; p++) marker[p] = core[p] || (sure[p] && !regrown[p] && score[p] > 6) ? 1 : sure[p] || maybe[p] ? 0 : 2;
    mask = watershed(grad.mag, marker, w, h);
  }

  const bin = new Uint8Array(N);
  for (let p = 0; p < N; p++) bin[p] = mask[p] === 1 ? 1 : 0;
  // Open by one pixel, then keep the main bodies and drop specks and pinholes.
  const opened = grow(grow(bin, w, h, 1), w, h, -1);
  const cc = components(opened, w, h, 1), big = Math.max(0, ...cc.sizes);
  for (let p = 0; p < N; p++) if (opened[p] && cc.sizes[cc.label[p]] < Math.max(big * 0.02, N * 0.0006)) opened[p] = 0;
  const holes = components(opened, w, h, 0);
  for (let p = 0; p < N; p++) if (!opened[p] && !holes.border[holes.label[p]] && holes.sizes[holes.label[p]] < N * 0.0008) opened[p] = 1;

  let area = 0, edge = 0;
  for (let p = 0; p < N; p++) if (opened[p]) {
    area++;
    const x = p % w, y = (p / w) | 0;
    if (!x || !y || x === w - 1 || y === h - 1) edge++;
  }
  // Believability. A busy rim means the subject runs out of the picture or the background is cluttered;
  // then only a compact silhouette can be trusted. Over a plain rim, spindly shapes are fine too.
  let busy = 0, ring = 0, perimeter = 0;
  for (let p = 0; p < N; p++) {
    const x = p % w, y = (p / w) | 0;
    if (!inside(p) && x > 1 && y > 1 && x < w - 2 && y < h - 2 && (x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h)) { ring++; if (grad.mag[p] > 4) busy++; }
    if (opened[p] && x < w - 1 && y < h - 1) { if (!opened[p + 1]) perimeter++; if (!opened[p + w]) perimeter++; }
  }
  const clutter = ring ? busy / ring : 0, spread = (2 * perimeter) / Math.sqrt(area);
  // Unasked, only a plain backdrop may be left out: anything richer is part of the picture.
  if (plainOnly && clutter > 0.03) return null;
  if (clutter > (saliency && !guided ? 0.02 : 0.06) && spread > (guided ? 11 : 10)) return null;
  if (area < N * 0.008 || area > N * 0.92 || edge > (w + h) * (guided ? 0.7 : 0.9)) return null;
  return opened;
}
