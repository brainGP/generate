import type { Facts, Stroke } from "./types";
import { simplify } from "./lines";

/** Light direction, gaps, symmetry and widest point, all read from the pixels. */
export function measure(L: Float32Array, mask: Uint8Array | null, w: number, h: number): Omit<Facts, "vanishing"> {
  if (!mask) return { light: null, gaps: 0, symmetry: null, widest: null };
  let n = 0, sx = 0, sy = 0, sl = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let p = 0; p < mask.length; p++) if (mask[p]) {
    const x = p % w, y = (p / w) | 0;
    n++; sx += x; sy += y; sl += L[p];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const mx = sx / n, my = sy / n, ml = sl / n;
  let cx = 0, cy = 0, vx = 0, vy = 0, vl = 0, same = 0;
  const rows = new Float32Array(h);
  for (let p = 0; p < mask.length; p++) if (mask[p]) {
    const x = p % w, y = (p / w) | 0, dl = L[p] - ml;
    cx += (x - mx) * dl; cy += (y - my) * dl; vx += (x - mx) ** 2; vy += (y - my) ** 2; vl += dl * dl;
    rows[y]++;
    if (mask[y * w + (x0 + x1 - x)]) same++;
  }
  // Correlation of brightness with position: weak values mean the light has no clear side.
  const rx = cx / Math.sqrt(vx * vl + 1e-6), ry = cy / Math.sqrt(vy * vl + 1e-6);
  const side = rx < -0.18 ? "left" : rx > 0.18 ? "right" : null, high = ry < -0.18 ? "upper" : ry > 0.3 ? "lower" : null;
  const light: Facts["light"] = side ? (high === "upper" ? `upper ${side}` as const : side) : high === "upper" ? "above" : high === "lower" ? "below" : null;

  let best = 0, widest = 0;
  for (let y = y0; y <= y1; y++) { let v = 0; for (let i = -3; i <= 3; i++) v += rows[Math.min(h - 1, Math.max(0, y + i))]; if (v > best) { best = v; widest = (y - y0) / Math.max(1, y1 - y0); } }

  // Gaps: background regions that the outline fully encloses.
  const seen = new Uint8Array(mask.length), stack: number[] = [];
  let gaps = 0;
  for (let s = 0; s < mask.length; s++) {
    if (mask[s] || seen[s]) continue;
    let size = 0, open = false; seen[s] = 1; stack.push(s);
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0;
      size++;
      if (!x || !y || x === w - 1 || y === h - 1) open = true;
      for (const q of [x ? p - 1 : p, x < w - 1 ? p + 1 : p, y ? p - w : p, y < h - 1 ? p + w : p]) if (!mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    if (!open && size > n * 0.004) gaps++;
  }
  return { light, gaps, symmetry: Math.round((same / n) * 100) / 100, widest: Math.round(widest * 100) / 100 };
}

/** The point where slanted straight edges agree they are heading, as along a street or a corridor. */
export function vanishingPoint(lines: Stroke[], w: number, h: number): { x: number; y: number } | null {
  const diag = Math.hypot(w, h), seg: { x: number; y: number; dx: number; dy: number; len: number }[] = [];
  for (const l of lines) {
    const s = simplify(l, 1.2);
    for (let i = 2; i < s.length; i += 2) {
      const dx = s[i] - s[i - 2], dy = s[i + 1] - s[i - 1], len = Math.hypot(dx, dy), slope = Math.abs(dy) / len;
      if (len > diag * 0.07 && slope > 0.12 && slope < 0.96) seg.push({ x: (s[i] + s[i - 2]) / 2, y: (s[i + 1] + s[i - 1]) / 2, dx: dx / len, dy: dy / len, len });
    }
  }
  const use = seg.sort((a, b) => b.len - a.len).slice(0, 70);
  if (use.length < 6) return null;
  const total = use.reduce((n, s) => n + s.len, 0);
  let best = 0, at: { x: number; y: number } | null = null, spread = 0;
  for (let i = 0; i < use.length; i++) for (let j = i + 1; j < use.length; j++) {
    const a = use[i], b = use[j], cross = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(cross) < 0.2) continue;
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross, x = a.x + a.dx * t, y = a.y + a.dy * t;
    if (x < w * 0.05 || x > w * 0.95 || y < h * 0.1 || y > h * 0.85) continue;
    let votes = 0, left = 0, right = 0;
    for (const s of use) {
      const vx = x - s.x, vy = y - s.y, d = Math.hypot(vx, vy);
      if (d < s.len * 0.6) continue;
      if (Math.abs(vx * s.dy - vy * s.dx) / d < 0.045) { votes += s.len; if (s.dx * s.dy > 0) left += s.len; else right += s.len; }
    }
    if (votes > best) { best = votes; at = { x, y }; spread = Math.min(left, right); }
  }
  // Ask for real agreement from lines leaning both ways, or a texture will invent a street.
  return at && best > total * 0.5 && best > diag * 0.9 && spread > best * 0.2 ? at : null;
}
