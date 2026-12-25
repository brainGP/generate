import type { Gradient } from "./raster";
import type { Stroke } from "./types";

export const strokeLength = (s: Stroke) => {
  let l = 0;
  for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return l;
};

/** Douglas-Peucker simplification. */
export function simplify(s: Stroke, eps: number): Stroke {
  const n = s.length / 2;
  if (n < 3) return s;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  if (s[0] === s[2 * n - 2] && s[1] === s[2 * n - 1]) {
    // Closed curve: split at the farthest point so the chord is never degenerate.
    let far = 0, best = -1;
    for (let i = 1; i < n - 1; i++) { const d = Math.hypot(s[2 * i] - s[0], s[2 * i + 1] - s[1]); if (d > best) { best = d; far = i; } }
    keep[far] = 1;
    stack[0] = [0, far]; stack.push([far, n - 1]);
  }
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = s[2 * a], ay = s[2 * a + 1], dx = s[2 * b] - ax, dy = s[2 * b + 1] - ay, len = Math.hypot(dx, dy) || 1e-9;
    let far = -1, best = eps;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((s[2 * i] - ax) * dy - (s[2 * i + 1] - ay) * dx) / len;
      if (d > best) { best = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  const out: Stroke = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(s[2 * i], s[2 * i + 1]);
  return out;
}

/** Gaussian smoothing along the curve, which removes the pixel staircase. */
export function smooth(s: Stroke, sigma: number): Stroke {
  const n = s.length / 2;
  if (n < 5) return s;
  const closed = s[0] === s[2 * n - 2] && s[1] === s[2 * n - 1], m = closed ? n - 1 : n;
  const r = Math.ceil(sigma * 2.5), out: Stroke = [];
  for (let i = 0; i < m; i++) {
    // Shrink the window near open ends so end points stay put.
    const q = closed ? r : Math.min(r, i, m - 1 - i);
    let x = 0, y = 0, t = 0;
    for (let k = -q; k <= q; k++) {
      const j = closed ? (i + k + m * 8) % m : i + k, g = Math.exp((-k * k) / (2 * sigma * sigma));
      x += s[2 * j] * g; y += s[2 * j + 1] * g; t += g;
    }
    out.push(x / t, y / t);
  }
  if (closed) out.push(out[0], out[1]);
  return out;
}

/** Outer and inner boundaries of a mask as closed polylines on pixel corners. */
export function boundaries(mask: Uint8Array, w: number, h: number): Stroke[] {
  const W = w + 1, on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  // Directed edges keep the subject on the right-hand side; each corner has at most two exits.
  const next = new Map<number, number[]>();
  const add = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const tl = y * W + x, tr = tl + 1, bl = tl + W, br = bl + 1;
      if (!on(x, y - 1)) add(tl, tr);
      if (!on(x + 1, y)) add(tr, br);
      if (!on(x, y + 1)) add(br, bl);
      if (!on(x - 1, y)) add(bl, tl);
    }
  const out: Stroke[] = [];
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const s: Stroke = [];
      let p = start;
      do {
        s.push(p % W, (p / W) | 0);
        const l = next.get(p);
        if (!l?.length) break;
        p = l.pop()!;
      } while (p !== start);
      s.push(start % W, (start / W) | 0);
      if (s.length > 16) out.push(s);
    }
  }
  return out.sort((a, b) => strokeLength(b) - strokeLength(a));
}

/** Canny-style edge detection followed by chaining into polylines. */
export function traceEdges(g: Gradient, w: number, h: number, high: number, low: number, allow?: Uint8Array): Stroke[] {
  const { mag, gx, gy } = g, N = w * h, thin = new Uint8Array(N);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const p = y * w + x, m = mag[p];
      if (m < low || (allow && !allow[p])) continue;
      const ax = Math.abs(gx[p]), ay = Math.abs(gy[p]);
      let a: number, b: number;
      if (ax > 2.414 * ay) { a = 1; b = -1; }
      else if (ay > 2.414 * ax) { a = w; b = -w; }
      else if (gx[p] * gy[p] > 0) { a = w + 1; b = -w - 1; }
      else { a = w - 1; b = 1 - w; }
      if (m >= mag[p + a] && m > mag[p + b]) thin[p] = m >= high ? 2 : 1;
    }
  const N8 = [1, w, -1, -w, w + 1, w - 1, -w - 1, 1 - w], keep = new Uint8Array(N), stack: number[] = [];
  for (let p = 0; p < N; p++) if (thin[p] === 2 && !keep[p]) {
    keep[p] = 1; stack.push(p);
    while (stack.length) { const q = stack.pop()!; for (const d of N8) if (thin[q + d] && !keep[q + d]) { keep[q + d] = 1; stack.push(q + d); } }
  }
  const out: Stroke[] = [];
  const degree = (p: number) => N8.reduce((n, d) => n + keep[p + d], 0);
  const walk = (start: number) => {
    const run = (from: number) => {
      const s: number[] = [];
      let p = from, pd = 0;
      for (;;) {
        // Prefer continuing straight ahead so crossings do not break a line.
        let best = 0, score = -9;
        for (const d of N8) if (keep[p + d]) {
          const dy = Math.round(d / w), dx = d - dy * w, py = Math.round(pd / w), px = pd - py * w;
          const v = pd ? (dx * px + dy * py) / (Math.hypot(dx, dy) * Math.hypot(px, py)) : 0;
          if (v > score) { score = v; best = d; }
        }
        if (!best || (pd && score < -0.1)) return s;
        p += best; pd = best; keep[p] = 0; s.push(p);
      }
    };
    keep[start] = 0;
    const a = run(start), b = run(start), line = [...b.reverse(), start, ...a], s: Stroke = [];
    for (const p of line) s.push((p % w) + 0.5, ((p / w) | 0) + 0.5);
    if (line.length > 4) out.push(s);
  };
  for (let p = 0; p < N; p++) if (keep[p] && degree(p) === 1) walk(p);
  for (let p = 0; p < N; p++) if (keep[p]) walk(p);
  return out.sort((a, b) => strokeLength(b) - strokeLength(a));
}

/** Splits strokes where they run over ground already covered, and records the new ones. */
export class Coverage {
  private map: Uint8Array;
  constructor(private w: number, private h: number, private r: number) { this.map = new Uint8Array(w * h); }
  mark(s: Stroke) {
    const { r, w, h } = this;
    for (let i = 0; i < s.length; i += 2) {
      const j = Math.min(i + 2, s.length - 2), n = Math.max(1, Math.ceil(Math.hypot(s[j] - s[i], s[j + 1] - s[i + 1])));
      for (let k = 0; k <= n; k++) {
        const cx = Math.round(s[i] + ((s[j] - s[i]) * k) / n), cy = Math.round(s[i + 1] + ((s[j + 1] - s[i + 1]) * k) / n);
        for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++)
          for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) this.map[y * w + x] = 1;
      }
    }
  }
  fresh(s: Stroke): Stroke[] {
    const out: Stroke[] = [];
    let cur: Stroke = [];
    for (let i = 0; i < s.length; i += 2) {
      if (this.map[(s[i + 1] | 0) * this.w + (s[i] | 0)]) { if (cur.length > 8) out.push(cur); cur = []; }
      else cur.push(s[i], s[i + 1]);
    }
    if (cur.length > 8) out.push(cur);
    return out;
  }
}

/** Parallel hatching clipped to wherever `inside` is true. */
export function hatch(inside: (x: number, y: number) => boolean, w: number, h: number, gap: number, angle: number, minLen: number, shift = 0): Stroke[] {
  const dx = Math.cos(angle), dy = Math.sin(angle), R = Math.hypot(w, h) / 2, out: Stroke[] = [];
  let flip = false;
  for (let o = -R + shift; o <= R; o += gap) {
    const row: Stroke[] = [];
    let from: number | null = null, miss = 0, last = 0;
    for (let t = -R; t <= R + 1; t += 1) {
      const x = w / 2 + dx * t - dy * o, y = h / 2 + dy * t + dx * o;
      const ok = t <= R && x >= 0 && y >= 0 && x < w && y < h && inside(x | 0, y | 0);
      if (ok) { if (from === null) from = t; last = t; miss = 0; }
      else if (from !== null && ++miss > 2) {
        if (last - from >= minLen) row.push([w / 2 + dx * from - dy * o, h / 2 + dy * from + dx * o, w / 2 + dx * last - dy * o, h / 2 + dy * last + dx * o]);
        from = null;
      }
    }
    // Alternate direction like a hand would.
    if (flip) row.reverse().forEach((s) => out.push([s[2], s[3], s[0], s[1]])); else out.push(...row);
    flip = !flip;
  }
  return out;
}

/** Joins strokes whose ends nearly touch and point the same way, longest first. */
export function join(strokes: Stroke[], reach: number): Stroke[] {
  const list = strokes.map((s) => s.slice()), cell = Math.max(2, reach), map = new Map<number, number[]>(), used = new Uint8Array(list.length);
  const key = (x: number, y: number) => Math.floor(y / cell) * 65536 + Math.floor(x / cell);
  const add = (i: number, x: number, y: number) => { const k = key(x, y), l = map.get(k); if (l) l.push(i); else map.set(k, [i]); };
  list.forEach((s, i) => { add(i, s[0], s[1]); add(i, s[s.length - 2], s[s.length - 1]); });
  const flip = (s: Stroke) => { const o: Stroke = []; for (let i = s.length - 2; i >= 0; i -= 2) o.push(s[i], s[i + 1]); return o; };
  const heading = (s: Stroke) => { const n = s.length, i = Math.max(0, n - 14), dx = s[n - 2] - s[i], dy = s[n - 1] - s[i + 1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const out: Stroke[] = [];
  for (let i = 0; i < list.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let s = list[i];
    for (let end = 0; end < 2; end++) {
      for (let guard = 0; guard < 200; guard++) {
        const x = s[s.length - 2], y = s[s.length - 1], [hx, hy] = heading(s);
        let best = -1, score = 0.55, turned = false;
        for (let cy = -1; cy <= 1; cy++) for (let cx = -1; cx <= 1; cx++) for (const j of map.get(key(x + cx * cell, y + cy * cell)) ?? []) {
          if (used[j]) continue;
          for (const back of [false, true]) {
            const t = back ? flip(list[j]) : list[j], gx = t[0] - x, gy = t[1] - y, gap = Math.hypot(gx, gy);
            if (gap > reach) continue;
            const f = heading(flip(t)), turn = -(hx * f[0] + hy * f[1]), straight = gap > 2 ? (gx * hx + gy * hy) / gap : 1;
            const v = Math.min(turn, straight + 0.2) - gap / reach / 6;
            if (v > score) { score = v; best = j; turned = back; }
          }
        }
        if (best < 0) break;
        used[best] = 1;
        s = s.concat(turned ? flip(list[best]) : list[best]);
      }
      s = flip(s);
    }
    out.push(s);
  }
  return out.sort((a, b) => strokeLength(b) - strokeLength(a));
}
