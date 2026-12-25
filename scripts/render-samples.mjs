// Renders the built-in still-life photographs. Everything here is original geometry:
// a small signed-distance-field ray marcher with soft shadows and ambient occlusion.
// Run with `npm run samples` (only needed when a scene below changes).
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import sharp from "sharp";
import os from "node:os";

const { sqrt, abs, max, min, cos, sin, hypot, floor, pow, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);

const sphere = (x, y, z, r) => hypot(x, y, z) - r;
const capsule = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(px - dx * h, py - dy * h, pz - dz * h) - mix(ra, rb, h);
};
const box = (x, y, z, w, h, d, r) => {
  const qx = abs(x) - w + r, qy = abs(y) - h + r, qz = abs(z) - d + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
const cyl = (x, y, z, r, h, e) => {
  const dx = hypot(x, z) - r + e, dy = abs(y) - h + e;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - e;
};
// Cylinder lying along z
const cylZ = (x, y, z, r, h, e) => cyl(x, z, y, r, h, e);
// Truncated cone, radius r1 at y=-h and r2 at y=h
const cone = (x, y, z, h, r1, r2) => {
  const qx = hypot(x, z), k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - min(qx, y < 0 ? r1 : r2), cay = abs(y) - h;
  const t = clamp(((r2 - qx) * k2x + (h - y) * k2y) / (k2x * k2x + k2y * k2y), 0, 1);
  const cbx = qx - r2 + k2x * t, cby = y - h + k2y * t;
  return (cbx < 0 && cay < 0 ? -1 : 1) * sqrt(min(cax * cax + cay * cay, cbx * cbx + cby * cby));
};
const torusXY = (x, y, z, R, r) => hypot(hypot(x, y) - R, z) - r;

let bestD, bestM;
const put = (d, m) => { if (d < bestD) { bestD = d; bestM = m; } };

// Each scene: camera, backdrop colour, materials [r,g,b,gloss] and a distance function.
const scenes = {
  kettle: {
    w: 1800, h: 1012, eye: [0.5, 2.3, 8.6], at: [0.12, 1.32, 0], fov: 32,
    floor: [0.72, 0.69, 0.64], light: [-0.55, 0.75, 0.5],
    mats: [[0.63, 0.13, 0.07, 0.75], [0.035, 0.032, 0.032, 0.45], [0.62, 0.6, 0.57, 0.9]],
    map(x, y, z) {
      let b = smax(cone(x, y - 0.86, z, 0.8, 1.22, 0.74), y - 1.6, 0.18) - 0.06;
      const sp = capsule(x, y, z, 0.85, 0.75, 0, 1.75, 1.62, 0, 0.26, 0.12);
      b = smin(b, sp, 0.22);
      b = smax(b, -capsule(x, y, z, 1.5, 1.38, 0, 2.05, 1.92, 0, 0.09, 0.08), 0.03);
      put(b, 0);
      put(cyl(x, y - 1.7, z, 0.62, 0.05, 0.03), 2);
      put(cyl(x, y - 1.8, z, 0.09, 0.1, 0.02), 2);
      put(sphere(x, y - 1.98, z, 0.16), 1);
      const hy = y - 1.62;
      const arc = hy > 0 ? torusXY(x, hy * 0.86, z, 0.92, 0.05) * 0.9 : 9;
      put(arc, 2);
      if (hy > 0.45) put(torusXY(x, hy * 0.86, z, 0.92, 0.105) * 0.9 + max(0, 0.8 - hy) * 0.4, 1);
      put(sphere(abs(x) - 0.92, y - 1.62, z, 0.11), 2);
      put(cyl(x, y - 0.05, z, 1.24, 0.05, 0.03), 2);
    },
  },
  pear: {
    w: 1080, h: 1350, eye: [0, 1.75, 8.2], at: [0, 1.22, 0], fov: 25,
    floor: [0.1, 0.14, 0.11], light: [-0.7, 0.62, 0.45],
    mats: [[0.5, 0.5, 0.1, 0.35], [0.11, 0.06, 0.03, 0.1], [0.16, 0.3, 0.06, 0.3]],
    map(x, y, z) {
      const lx = x - 0.07 * max(0, y - 1.2);
      let d = smin(sphere(lx, y - 0.86, z, 0.86), sphere(lx - 0.06, y - 1.86, z, 0.42), 0.95);
      d = smax(d, -sphere(lx - 0.1, y - 2.5, z - 0.05, 0.13), 0.16);
      put(d * 0.9, 0);
      put(min(capsule(x, y, z, 0.18, 2.2, 0, 0.27, 2.55, 0, 0.035), capsule(x, y, z, 0.27, 2.55, 0, 0.45, 2.78, 0, 0.035, 0.055)), 1);
      // Leaf: a thin lens
      const a = 0.5, px = x - 0.72, py = y - 2.6, u = px * cos(a) - py * sin(a) * -1, v = -px * sin(a) + py * cos(a);
      const lens = max(hypot(u, v - 0.34) - 0.52, hypot(u, v + 0.34) - 0.52);
      put(max(lens, abs(z - 0.05 + 0.12 * u * u) - 0.018) * 0.8, 2);
    },
  },
  mug: {
    w: 1080, h: 1350, eye: [0.9, 3.3, 7.6], at: [0.17, 0.92, 0], fov: 25,
    floor: [0.66, 0.72, 0.76], light: [-0.6, 0.72, 0.42],
    mats: [[0.86, 0.83, 0.76, 0.6], [0.09, 0.035, 0.015, 0.9], [0.06, 0.13, 0.36, 0.5]],
    map(x, y, z) {
      const r = hypot(x, z);
      const outer = cyl(x, y - 0.98, z, 0.95, 0.96, 0.12), inner = cyl(x, y - 1.2, z, 0.83, 1.0, 0.1);
      let d = smax(outer, -inner, 0.05);
      const hx = x - 0.98, hy = y - 1.02;
      let h = hypot(hypot(hx * 1.05, hy * 0.86) - 0.47, z * 0.8) - 0.095;
      h = max(h, 0.88 - r);
      d = smin(d, h, 0.1);
      put(d * 0.92, y < 0.46 + 0.0 ? 2 : 0);
      put(cyl(x, y - 1.4, z, 0.84, 0.06, 0.01), 1);
    },
  },
  lamp: {
    w: 1800, h: 1012, eye: [0.2, 1.75, 11.2], at: [0.1, 1.78, 0], fov: 25,
    floor: [0.055, 0.052, 0.055], light: [-0.45, 0.72, 0.6],
    mats: [[0.84, 0.77, 0.6, 0.45], [0.55, 0.52, 0.48, 0.9], [1, 0.93, 0.7, 0]],
    map(x, y, z) {
      put(cyl(x + 1.15, y - 0.1, z, 0.78, 0.1, 0.05), 0);
      put(capsule(x, y, z, -1.15, 0.2, 0, -1.75, 1.95, 0, 0.05), 1);
      put(capsule(x, y, z, -1.75, 1.95, 0, 0.35, 3.15, 0, 0.05), 1);
      put(cylZ(x + 1.75, y - 1.95, z, 0.15, 0.13, 0.03), 0);
      put(cylZ(x - 0.35, y - 3.15, z, 0.13, 0.12, 0.03), 0);
      // Shade, tilted
      const a = -0.55, px = x - 0.92, py = y - 2.72, X = px * cos(a) - py * sin(a), Y = px * sin(a) + py * cos(a);
      const o = cone(X, Y, z, 0.5, 0.92, 0.3) - 0.04, i = cone(X, Y + 0.1, z, 0.5, 0.88, 0.26);
      put(smax(o, -i, 0.03) * 0.9, 0);
      put(cyl(X, Y - 0.62, z, 0.2, 0.14, 0.05), 0);
      put(sphere(X, Y + 0.18, z, 0.27), 2);
    },
  },
  chair: {
    w: 1280, h: 960, eye: [3.6, 2.9, 8.6], at: [0.05, 1.36, 0], fov: 30,
    floor: [0.8, 0.77, 0.7], light: [-0.5, 0.78, 0.5],
    mats: [[0.42, 0.21, 0.085, 0.3], [0.05, 0.12, 0.1, 0.35]],
    map(x, y, z) {
      const X = abs(x);
      put(box(x, y - 1.42 - 0.05 * (x * x) , z, 0.86, 0.075, 0.8, 0.07) * 0.9, 1);
      put(capsule(X, y, z, 0.7, 1.35, 0.62, 0.84, 0.04, 0.78, 0.075, 0.05), 0);
      put(capsule(X, y, z, 0.7, 1.35, -0.62, 0.84, 0.04, -0.86, 0.075, 0.05), 0);
      put(capsule(X, y, z, 0.7, 1.35, -0.66, 0.72, 2.85, -0.98, 0.07, 0.055), 0);
      const zb = z + 0.93 + 0.0 - 0.16 * (1 - x * x) * -1;
      put(box(x, y - 2.62, zb, 0.76, 0.24, 0.045, 0.045) * 0.85, 1);
      put(capsule(x, y, z, -0.77, 0.62, 0.7, 0.77, 0.62, 0.7, 0.042), 0);
      put(capsule(X, y, z, 0.78, 0.5, 0.7, 0.78, 0.5, -0.74, 0.042), 0);
    },
  },
  camera: {
    w: 1280, h: 960, eye: [-2.6, 2.3, 8.4], at: [0.02, 0.94, 0], fov: 25,
    floor: [0.72, 0.52, 0.42], light: [-0.6, 0.72, 0.5],
    mats: [[0.045, 0.043, 0.045, 0.3], [0.66, 0.65, 0.63, 0.85], [0.015, 0.02, 0.035, 1], [0.5, 0.07, 0.04, 0.5]],
    map(x, y, z) {
      put(box(x, y - 0.84, z, 1.5, 0.62, 0.42, 0.16), 0);
      put(box(x, y - 1.52, z, 1.5, 0.17, 0.42, 0.12), 1);
      put(box(x, y - 0.12, z, 1.48, 0.1, 0.41, 0.08), 1);
      put(box(x, y - 1.76, z, 0.46, 0.2, 0.36, 0.1), 1);
      put(box(x, y - 1.74, z - 0.34, 0.26, 0.1, 0.05, 0.03), 2);
      put(cyl(x - 1.05, y - 1.76, z, 0.22, 0.1, 0.03), 1);
      put(cyl(x + 1.05, y - 1.75, z, 0.27, 0.08, 0.03), 1);
      put(cyl(x - 0.68, y - 1.73, z - 0.1, 0.09, 0.07, 0.02), 3);
      put(cylZ(x, y - 0.86, z - 0.5, 0.72, 0.16, 0.04), 1);
      let l = cylZ(x, y - 0.86, z - 0.86, 0.62, 0.32, 0.05);
      l = smax(l, -cylZ(x, y - 0.86, z - 1.22, 0.48, 0.18, 0.03), 0.02);
      put(l, 0);
      put(cylZ(x, y - 0.86, z - 1.0, 0.65, 0.06, 0.02), 1);
      put(max(cylZ(x, y - 0.86, z - 0.9, 0.48, 0.2, 0.02), sphere(x, y - 0.86, z - 0.42, 0.72)), 2);
    },
  },
};

function dist(s, x, y, z) {
  bestD = y; bestM = -1;
  s.map(x, y, z);
  return bestD;
}

function shade(s, ox, oy, oz, dx, dy, dz, L, out) {
  let t = 3, hit = false;
  for (let i = 0; i < 160 && t < 60; i++) {
    const d = dist(s, ox + dx * t, oy + dy * t, oz + dz * t);
    if (d < 0.0008 * t * 0.3) { hit = true; break; }
    t += d;
  }
  const f = s.floor;
  if (!hit) { out[0] = f[0]; out[1] = f[1]; out[2] = f[2]; return fogged(s, out, 60, dx, dy); }
  const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
  dist(s, x, y, z);
  const m = bestM, e = 0.0012;
  let nx = dist(s, x + e, y, z) - dist(s, x - e, y, z), ny = dist(s, x, y + e, z) - dist(s, x, y - e, z), nz = dist(s, x, y, z + e) - dist(s, x, y, z - e);
  const nl = hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  let sh = 1, st = 0.03;
  for (let i = 0; i < 40 && st < 7; i++) {
    const d = dist(s, x + nx * 0.01 + L[0] * st, y + ny * 0.01 + L[1] * st, z + nz * 0.01 + L[2] * st);
    sh = min(sh, 6 * d / st);
    if (sh < 0.004) { sh = 0; break; }
    st += clamp(d, 0.03, 0.4);
  }
  sh = clamp(sh, 0, 1); sh = sh * sh * (3 - 2 * sh);
  let ao = 0, w = 1;
  for (let i = 1; i <= 5; i++) { const h = 0.07 * i * i * 0.6; ao += (h - dist(s, x + nx * h, y + ny * h, z + nz * h)) * w; w *= 0.6; }
  ao = clamp(1 - 1.1 * ao, 0, 1);
  const c = m < 0 ? [f[0], f[1], f[2], 0] : s.mats[m];
  const nd = max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  const amb = (0.34 + 0.2 * ny) * ao, rim = 0.1 * max(0, nx * 0.8 + nz * 0.3) * ao;
  const k = m < 0 ? amb * 0.95 + 0.74 * sh * nd + 0.1 : amb + 0.98 * nd * sh + rim;
  // Softbox reflection
  const rd = 2 * (dx * nx + dy * ny + dz * nz), rx = dx - rd * nx, ry = dy - rd * ny, rz = dz - rd * nz;
  const spec = pow(max(0, rx * L[0] + ry * L[1] + rz * L[2]), 40) * c[3] * 0.7 * sh;
  const fres = pow(1 - max(0, -(dx * nx + dy * ny + dz * nz)), 4) * 0.35 * c[3] * ao;
  const env = (max(0, ry) * 0.16 + 0.03) * c[3] * ao;
  for (let i = 0; i < 3; i++) out[i] = c[i] * k + spec + fres * mix(f[i], 1, 0.4) + env * mix(f[i], 1, 0.3);
  if (m === 2 && s === scenes.lamp) { out[0] = 1.2; out[1] = 1.05; out[2] = 0.75; }
  if (m < 0) fogged(s, out, t, dx, dy);
}
// Fades the floor into a seamless paper sweep so there is no horizon line.
function fogged(s, out, t) {
  const a = clamp((t - 9) / 14, 0, 1), k = a * a * (3 - 2 * a);
  for (let i = 0; i < 3; i++) out[i] = mix(out[i], s.floor[i] * 0.98, k);
}

function render(name, y0, y1) {
  const s = scenes[name], { w, h, eye, at } = s;
  const l = hypot(...s.light), L = s.light.map((v) => v / l);
  let fx = at[0] - eye[0], fy = at[1] - eye[1], fz = at[2] - eye[2]; const fl = hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = hypot(rx, rz); rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const k = Math.tan((s.fov * PI) / 360) / (min(w, h * 1.25) / 2), px = new Uint8Array((y1 - y0) * w * 3), o = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let q = 0; q < 4; q++) {
      const u = (x + 0.25 + 0.5 * (q & 1) - w / 2) * k, v = -(y + 0.25 + 0.5 * (q >> 1) - h / 2) * k;
      const X = fx + rx * u + ux * v, Y = fy + uy * v, Z = fz + rz * u + uz * v, n = hypot(X, Y, Z);
      shade(s, eye[0], eye[1], eye[2], X / n, Y / n, Z / n, L, o);
      r += min(o[0], 1); g += min(o[1], 1); b += min(o[2], 1);
    }
    const i = ((y - y0) * w + x) * 3, grain = (((x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 1.6 - 0.8;
    const enc = (c) => clamp(pow(c / 4, 1 / 2.2) * 255 + grain, 0, 255);
    px[i] = enc(r); px[i + 1] = enc(g); px[i + 2] = enc(b);
  }
  return px;
}

// Subject mask: does the ray hit an object before the floor?
function renderMask(name, W) {
  const s = scenes[name], { eye, at } = s, H = Math.round((s.h * W) / s.w);
  let fx = at[0] - eye[0], fy = at[1] - eye[1], fz = at[2] - eye[2]; const fl = hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = hypot(rx, rz); rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const k = Math.tan((s.fov * PI) / 360) / (min(W, H * 1.25) / 2), out = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5 - W / 2) * k, v = -(y + 0.5 - H / 2) * k;
    let X = fx + rx * u + ux * v, Y = fy + uy * v, Z = fz + rz * u + uz * v; const n = hypot(X, Y, Z); X /= n; Y /= n; Z /= n;
    for (let i = 0, t = 3; i < 200 && t < 60; i++) {
      const d = dist(s, eye[0] + X * t, eye[1] + Y * t, eye[2] + Z * t);
      if (d < 0.002) { if (bestM >= 0) out[y * W + x] = 255; break; }
      t += d;
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 1 } }).png().toFile(new URL(`../data/samples/${name}.mask.png`, import.meta.url).pathname);
}

if (!isMainThread) {
  parentPort.on("message", ({ name, y0, y1 }) => parentPort.postMessage({ y0, px: render(name, y0, y1) }));
} else {
  // `--masks` refreshes only the masks.
  const only = process.argv.slice(2).filter((a) => a !== "--masks"), n = max(2, os.availableParallelism() - 2);
  const workers = Array.from({ length: n }, () => new Worker(new URL(import.meta.url), { workerData }));
  for (const name of only.length ? only : Object.keys(scenes)) {
    await renderMask(name, Math.round(560 * Math.min(1, scenes[name].w / scenes[name].h)));
    if (process.argv.includes("--masks")) continue;
    const { w, h } = scenes[name], out = Buffer.alloc(w * h * 3), rows = 16;
    let next = 0;
    await Promise.all(workers.map((wk) => new Promise((done) => {
      const go = () => { if (next >= h) { wk.off("message", on); return done(); } const y0 = next; next += rows; wk.postMessage({ name, y0, y1: min(h, y0 + rows) }); };
      const on = ({ y0, px }) => { out.set(px, y0 * w * 3); go(); };
      wk.on("message", on); go();
    })));
    await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 88 }).toFile(new URL(`../public/samples/${name}.webp`, import.meta.url).pathname);
    console.log("rendered", name);
  }
  await Promise.all(workers.map((w) => w.terminate()));
}
