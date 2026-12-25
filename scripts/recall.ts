// Dev helper: `npx tsx scripts/recall.ts image...` measures how many strong borders in a picture are covered by a line.
// The reference is made another way than the engine: it compares the average colour of the two sides of every point.
import sharp from "sharp";
import { buildGeometry, WORK_EDGE } from "../lib/engine/build";
import { toLab } from "../lib/engine/raster";

const E = 500, D = 5, LIMIT = 13;
let sum = 0, off = 0;
const files = process.argv.slice(2);
for (const f of files) {
  const raw = async (n: number) => { const r = await sharp(f).resize(n, n, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true }); return { w: r.info.width, h: r.info.height, rgb: r.data }; };
  const t = performance.now(), g = buildGeometry(await raw(WORK_EDGE), { scope: "whole" }), ms = Math.round(performance.now() - t);
  const small = await raw(E), { w, h } = small, lab = toLab(small), N = w * h, mag = new Float32Array(N), dir = new Uint8Array(N);
  // Average colour of a 5 by 5 patch, from summed tables.
  const sat = [0, 1, 2].map((c) => { const s = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += lab[(y * w + x) * 3 + c]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + r; } } return s; });
  const mean = (c: number, x: number, y: number) => { const x0 = Math.max(0, x - 2), y0 = Math.max(0, y - 2), x1 = Math.min(w, x + 3), y1 = Math.min(h, y + 3), W = w + 1; return (sat[c][y1 * W + x1] - sat[c][y0 * W + x1] - sat[c][y1 * W + x0] + sat[c][y0 * W + x0]) / ((x1 - x0) * (y1 - y0)); };
  const A = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71]];
  for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) A.forEach(([dx, dy], i) => {
    const X = Math.round(dx * D * 0.8), Y = Math.round(dy * D * 0.8), d = Math.hypot(...[0, 1, 2].map((c) => mean(c, x + X, y + Y) - mean(c, x - X, y - Y)));
    if (d > mag[y * w + x]) { mag[y * w + x] = d; dir[y * w + x] = i; }
  });
  const near = new Uint8Array(N), k = w / g.width, R = 3;
  let ink = 0;
  for (const s of [...g.strokes.outline, ...g.strokes.forms, ...g.strokes.details]) for (let i = 2; i < s.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]) * k)); ink += n;
    for (let j = 0; j <= n; j++) { const cx = Math.round((s[i - 2] + ((s[i] - s[i - 2]) * j) / n) * k), cy = Math.round((s[i - 1] + ((s[i + 1] - s[i - 1]) * j) / n) * k); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (cx + x >= 0 && cx + x < w && cy + y >= 0 && cy + y < h) near[(cy + y) * w + cx + x] = 1; }
  }
  let ref = 0, hit = 0;
  for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) {
    const p = y * w + x, [dx, dy] = A[dir[p]], q = Math.round(dy) * w + Math.round(dx);
    if (mag[p] < LIMIT || mag[p] < mag[p + q] || mag[p] <= mag[p - q]) continue;
    ref++; hit += near[p];
  }
  const r = hit / Math.max(1, ref); sum += r; off += ink;
  console.log(f.split("/").pop()!.padEnd(12), `${(r * 100).toFixed(1)}%`.padStart(6), `lines ${g.strokes.outline.length}/${g.strokes.forms.length}/${g.strokes.details.length}`, `ink ${ink}`, `${ms} ms`);
}
console.log("mean", ((sum / files.length) * 100).toFixed(1) + "%", "ink", Math.round(off / files.length));
