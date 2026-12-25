import { join, strokeLength, traceEdges } from "./lines";
import { blur, gradient } from "./raster";
import type { Stroke } from "./types";

/** Average of a square neighbourhood, from running sums: the cost does not depend on its size. */
function average(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const row = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += v[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= v[y * w + x - r - 1]; n--; } if (x >= 0) row[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += row[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= row[(y - r - 1) * w + x]; n--; } if (y >= 0) out[y * w + x] = s / n; } }
  return out;
}

/**
 * A second look for borders the line filter passed over: petals of nearly the same colour, a pale rim, a shape
 * whose neighbour is far busier. The filter judges the whole picture by one threshold. Here every edge is judged
 * by itself: how different are the colours on its two sides, and does it stand out from what surrounds it?
 */
export function borders(lab: Float32Array, w: number, h: number, allow: Uint8Array, least: number): Stroke[] {
  const N = w * h, diag = Math.hypot(w, h), soft = blur(lab, w, h, diag * 0.0016, 3), g = gradient(soft, w, h), around = average(g.mag, w, h, Math.round(diag * 0.022));
  // Lines that barely rise above a busy texture are the texture.
  const mag = new Float32Array(N);
  for (let p = 0; p < N; p++) mag[p] = g.mag[p] > around[p] * 1.25 ? g.mag[p] : 0;
  const reach = Math.max(2, diag * 0.0042), found: { s: Stroke; worth: number }[] = [];
  for (const s of join(traceEdges({ mag, gx: g.gx, gy: g.gy }, w, h, least * 0.1, least * 0.04, allow), diag * 0.007)) {
    let sum = 0, n = 0;
    for (let i = 0; i < s.length; i += 4) {
      const p = (s[i + 1] | 0) * w + (s[i] | 0), l = Math.hypot(g.gx[p], g.gy[p]) || 1, dx = (g.gx[p] / l) * reach, dy = (g.gy[p] / l) * reach;
      const at = (k: number) => Math.min(h - 1, Math.max(0, Math.round(s[i + 1] - 0.5 + dy * k))) * w + Math.min(w - 1, Math.max(0, Math.round(s[i] - 0.5 + dx * k)));
      const a = at(1) * 3, b = at(-1) * 3;
      sum += Math.hypot(soft[a] - soft[b], soft[a + 1] - soft[b + 1], soft[a + 2] - soft[b + 2]); n++;
    }
    const contrast = sum / Math.max(1, n), long = strokeLength(s) / diag;
    // A long faint line is a border. A short faint one is usually grain, so it has to be clearer.
    if (contrast >= least * Math.min(2, Math.max(0.75, Math.sqrt(0.035 / long)))) found.push({ s, worth: contrast * Math.sqrt(long) });
  }
  return found.sort((a, b) => b.worth - a.worth).map((f) => f.s);
}
