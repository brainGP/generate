// Original still lifes for the example lessons, made from a number: which objects, their colours, where they stand,
// where the light comes from and where the camera is. A small signed-distance ray marcher with soft shadows, the same
// method as scripts/render-samples.mjs. No dependencies, so it also runs in tests.
import type { ObjectName } from "../../lib/examples";

const { sqrt, abs, max, min, cos, sin, hypot, pow, PI } = Math;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

const sphere = (x: number, y: number, z: number, r: number) => hypot(x, y, z) - r;
const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number) => (hypot(x / a, y / b, z / c) - 1) * min(a, b, c);
const capsule = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(px - dx * h, py - dy * h, pz - dz * h) - r;
};
const box = (x: number, y: number, z: number, w: number, h: number, d: number, r: number) => {
  const qx = abs(x) - w + r, qy = abs(y) - h + r, qz = abs(z) - d + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
/** Upright cylinder, radius r, half height h, edges rounded by e. */
const cyl = (x: number, y: number, z: number, r: number, h: number, e: number) => {
  const dx = hypot(x, z) - r + e, dy = abs(y) - h + e;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - e;
};
/** Truncated cone, radius r1 at y=-h and r2 at y=h. */
const cone = (x: number, y: number, z: number, h: number, r1: number, r2: number) => {
  const qx = hypot(x, z), k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - min(qx, y < 0 ? r1 : r2), cay = abs(y) - h;
  const t = clamp(((r2 - qx) * k2x + (h - y) * k2y) / (k2x * k2x + k2y * k2y), 0, 1);
  const cbx = qx - r2 + k2x * t, cby = y - h + k2y * t;
  return (cbx < 0 && cay < 0 ? -1 : 1) * sqrt(min(cax * cax + cay * cay, cbx * cbx + cby * cby));
};
const torusXY = (x: number, y: number, z: number, R: number, r: number) => hypot(hypot(x, y) - R, z) - r;

/** Colour 0-1 and gloss 0-1. */
type Mat = [number, number, number, number];
type Put = (d: number, m: number) => void;
type Shape = {
  /** Footprint radius on the table and height, in scene units. */
  foot: number; height: number;
  /** Colours to choose from for the main material; a second fixed one for stems, wicks and caps. */
  colours: Mat[]; second: Mat;
  draw(x: number, y: number, z: number, put: Put, m: number, n: number): void;
};

const DARK: Mat = [0.12, 0.09, 0.06, 0.2], WHITE: Mat = [0.86, 0.84, 0.8, 0.6], METAL: Mat = [0.6, 0.58, 0.55, 0.9];
const CERAMIC: Mat[] = [[0.86, 0.84, 0.79, 0.7], [0.2, 0.33, 0.55, 0.7], [0.62, 0.22, 0.14, 0.6], [0.32, 0.46, 0.38, 0.6], [0.83, 0.7, 0.42, 0.6], [0.15, 0.15, 0.17, 0.7], [0.75, 0.55, 0.5, 0.6]];
const GLASS: Mat[] = [[0.13, 0.32, 0.18, 0.95], [0.35, 0.18, 0.07, 0.95], [0.12, 0.22, 0.42, 0.95], [0.55, 0.6, 0.58, 0.95]];

export const SHAPES: Record<ObjectName, Shape> = {
  Apple: { foot: 0.5, height: 1.05, colours: [[0.66, 0.08, 0.06, 0.55], [0.45, 0.62, 0.16, 0.55], [0.78, 0.5, 0.12, 0.5]], second: DARK,
    draw(x, y, z, put, m, n) {
      put(smax(ellipsoid(x, y - 0.45, z, 0.5, 0.44, 0.5), -sphere(x, y - 0.95, z, 0.14), 0.1), m);
      put(capsule(x, y, z, 0, 0.8, 0, 0.05, 1.04, 0, 0.025), n);
    } },
  Pear: { foot: 0.55, height: 1.4, colours: [[0.62, 0.68, 0.22, 0.4], [0.72, 0.6, 0.2, 0.4], [0.55, 0.3, 0.12, 0.4]], second: DARK,
    draw(x, y, z, put, m, n) {
      put(smin(sphere(x, y - 0.52, z, 0.52), sphere(x + 0.04, y - 1.05, z, 0.28), 0.42), m);
      put(capsule(x, y, z, 0.05, 1.25, 0, 0.12, 1.42, 0, 0.025), n);
    } },
  Egg: { foot: 0.36, height: 1.0, colours: [[0.9, 0.86, 0.78, 0.35], [0.78, 0.6, 0.42, 0.35]], second: DARK,
    draw(x, y, z, put, m) {
      const k = 1 - 0.18 * clamp((y - 0.4) / 0.6, -1, 1);
      put(ellipsoid(x / k, y - 0.5, z / k, 0.36, 0.5, 0.36) * k, m);
    } },
  Lemon: { foot: 0.68, height: 0.76, colours: [[0.95, 0.78, 0.12, 0.55], [0.55, 0.72, 0.15, 0.55]], second: DARK,
    draw(x, y, z, put, m) {
      put(smin(ellipsoid(x, y - 0.38, z, 0.55, 0.38, 0.38), min(sphere(x - 0.56, y - 0.4, z, 0.07), sphere(x + 0.56, y - 0.38, z, 0.06)), 0.18), m);
    } },
  Ball: { foot: 0.5, height: 1.0, colours: [[0.8, 0.2, 0.15, 0.3], [0.2, 0.35, 0.7, 0.3], [0.88, 0.86, 0.82, 0.3], [0.2, 0.2, 0.22, 0.3]], second: DARK,
    draw(x, y, z, put, m) { put(sphere(x, y - 0.5, z, 0.5), m); } },
  Cube: { foot: 0.66, height: 0.9, colours: [[0.86, 0.84, 0.8, 0.2], [0.6, 0.45, 0.3, 0.2], [0.3, 0.3, 0.32, 0.3]], second: DARK,
    draw(x, y, z, put, m) { const c = cos(0.6), s = sin(0.6); put(box(x * c - z * s, y - 0.45, x * s + z * c, 0.45, 0.45, 0.45, 0.03), m); } },
  Book: { foot: 0.95, height: 0.3, colours: [[0.55, 0.12, 0.1, 0.25], [0.12, 0.25, 0.4, 0.25], [0.2, 0.36, 0.25, 0.25], [0.7, 0.55, 0.3, 0.25]], second: WHITE,
    draw(x, y, z, put, m, n) {
      const c = cos(0.25), s = sin(0.25), u = x * c - z * s, v = x * s + z * c;
      put(box(u, y - 0.14, v, 0.75, 0.14, 0.55, 0.02), m);
      put(box(u + 0.02, y - 0.14, v, 0.75, 0.11, 0.53, 0.01), n);
    } },
  Mug: { foot: 0.68, height: 1.0, colours: CERAMIC, second: WHITE,
    draw(x, y, z, put, m) {
      const body = max(cyl(x, y - 0.5, z, 0.42, 0.5, 0.04), -cyl(x, y - 0.62, z, 0.36, 0.48, 0.02));
      put(smin(body, max(torusXY(x - 0.42, y - 0.52, z, 0.22, 0.055), -(hypot(x, z) - 0.38)), 0.04), m);
    } },
  Cup: { foot: 0.66, height: 0.5, colours: CERAMIC, second: WHITE,
    draw(x, y, z, put, m, n) {
      put(cyl(x, y - 0.02, z, 0.65, 0.025, 0.02), n);
      const shell = max(cone(x, y - 0.24, z, 0.2, 0.25, 0.4), -cone(x, y - 0.29, z, 0.2, 0.21, 0.36));
      put(smin(shell, max(torusXY(x - 0.4, y - 0.27, z, 0.12, 0.035), -(hypot(x, z) - 0.36)), 0.03), m);
    } },
  Bowl: { foot: 0.74, height: 0.56, colours: CERAMIC, second: WHITE,
    draw(x, y, z, put, m) {
      const shell = smax(abs(sphere(x, y - 0.74, z, 0.72)) - 0.025, y - 0.56, 0.02);
      put(min(shell, cyl(x, y - 0.04, z, 0.3, 0.04, 0.015)), m);
    } },
  Bottle: { foot: 0.34, height: 1.85, colours: GLASS, second: METAL,
    draw(x, y, z, put, m, n) {
      const b = smin(cyl(x, y - 0.55, z, 0.32, 0.55, 0.06), cone(x, y - 1.3, z, 0.2, 0.31, 0.1), 0.12);
      put(smin(b, cyl(x, y - 1.55, z, 0.1, 0.25, 0.02), 0.05), m);
      put(cyl(x, y - 1.8, z, 0.115, 0.05, 0.02), n);
    } },
  Vase: { foot: 0.5, height: 1.5, colours: CERAMIC, second: WHITE,
    draw(x, y, z, put, m) {
      const r = 0.2 + 0.24 * sin(clamp(y / 1.5, 0, 1) * PI * 1.15 + 0.2) + 0.05 * clamp((y - 1.25) / 0.25, 0, 1);
      put(max((hypot(x, z) - r) * 0.7, abs(y - 0.75) - 0.75), m);
    } },
  Jar: { foot: 0.44, height: 1.25, colours: GLASS, second: METAL,
    draw(x, y, z, put, m, n) {
      put(cyl(x, y - 0.5, z, 0.38, 0.5, 0.08), m);
      put(cyl(x, y - 1.08, z, 0.4, 0.07, 0.03), n);
      put(sphere(x, y - 1.18, z, 0.07), n);
    } },
  Candle: { foot: 0.32, height: 1.25, colours: [[0.92, 0.9, 0.85, 0.3], [0.75, 0.2, 0.15, 0.3], [0.85, 0.75, 0.5, 0.3]], second: METAL,
    draw(x, y, z, put, m, n) {
      put(cyl(x, y - 0.03, z, 0.3, 0.03, 0.015), n);
      put(cyl(x, y - 0.56, z, 0.13, 0.5, 0.03), m);
      put(capsule(x, y, z, 0, 1.05, 0, 0.01, 1.16, 0, 0.012), 0);
    } },
};

const FLOORS: [number, number, number][] = [[0.78, 0.76, 0.72], [0.72, 0.69, 0.64], [0.8, 0.78, 0.74], [0.66, 0.67, 0.68], [0.76, 0.72, 0.66]];
const LIGHTS: { dir: [number, number, number]; side: string }[] = [
  { dir: [-0.55, 0.75, 0.5], side: "upper left" }, { dir: [0.55, 0.75, 0.5], side: "upper right" },
  { dir: [-0.8, 0.45, 0.35], side: "left" }, { dir: [0.8, 0.45, 0.35], side: "right" },
];

/** A seeded random number generator, so a scene is the same every time. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export type Scene = {
  objects: ObjectName[]; light: string;
  w: number; h: number; eye: [number, number, number]; at: [number, number, number]; fov: number;
  floor: [number, number, number]; L: [number, number, number]; mats: Mat[];
  map(x: number, y: number, z: number, put: Put): void;
};

const NAMES = Object.keys(SHAPES) as ObjectName[];

/** The scene for one number. Objects are listed largest first, which is the order of the title. */
export function scene(seed: number, w = 960, h = 640): Scene {
  const r = random(seed * 7919 + 17), pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const count = r() < 0.32 ? 1 : r() < 0.68 ? 2 : 3;
  const chosen: ObjectName[] = [];
  while (chosen.length < count) { const o = pick(NAMES); if (count === 1 || !chosen.includes(o) || chosen.length === 2) chosen.push(o); }
  // Stand them side by side with a little air between, nudged forward and back.
  const mats: Mat[] = [[0.12, 0.09, 0.06, 0.2]], placed: { o: ObjectName; x: number; z: number; m: number; n: number }[] = [];
  let x = 0;
  for (const o of chosen) {
    const s = SHAPES[o];
    if (placed.length) x += SHAPES[placed[placed.length - 1].o].foot + s.foot + 0.08 + r() * 0.35;
    mats.push(pick(s.colours), s.second);
    placed.push({ o, x, z: (r() - 0.5) * 0.9, m: mats.length - 2, n: mats.length - 1 });
  }
  const span = x + SHAPES[chosen[0]].foot + SHAPES[chosen[chosen.length - 1]].foot, mid = x / 2;
  for (const p of placed) p.x -= mid;
  const tallest = max(...chosen.map((o) => SHAPES[o].height)), light = pick(LIGHTS);
  const dist = max(2.3 * span, 3.3 * tallest, 3.2), lift = 0.25 + r() * 0.35;
  const l = hypot(...light.dir), L = light.dir.map((v) => v / l) as [number, number, number];
  const order = [...chosen].sort((a, b) => SHAPES[b].height * SHAPES[b].foot - SHAPES[a].height * SHAPES[a].foot);
  return {
    objects: order, light: light.side, w, h, fov: 30, floor: pick(FLOORS), L, mats,
    at: [(r() - 0.5) * 0.2, tallest * 0.45, 0], eye: [(r() - 0.5) * 1.5, tallest * 0.45 + dist * lift, dist],
    map(x, y, z, put) { for (const p of placed) SHAPES[p.o].draw(x - p.x, y, z - p.z, put, p.m, p.n); },
  };
}

let bestD = 0, bestM = -1;
const put: Put = (d, m) => { if (d < bestD) { bestD = d; bestM = m; } };
function dist(s: Scene, x: number, y: number, z: number) { bestD = y; bestM = -1; s.map(x, y, z, put); return bestD; }

function shade(s: Scene, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, out: number[]) {
  const L = s.L, f = s.floor;
  let t = 1, hit = false;
  for (let i = 0; i < 140 && t < 60; i++) {
    const d = dist(s, ox + dx * t, oy + dy * t, oz + dz * t);
    if (d < 0.0008 * t * 0.3) { hit = true; break; }
    t += d;
  }
  if (!hit) { out[0] = f[0]; out[1] = f[1]; out[2] = f[2]; return; }
  const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
  dist(s, x, y, z);
  const m = bestM, e = 0.0012;
  let nx = dist(s, x + e, y, z) - dist(s, x - e, y, z), ny = dist(s, x, y + e, z) - dist(s, x, y - e, z), nz = dist(s, x, y, z + e) - dist(s, x, y, z - e);
  const nl = hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  let sh = 1, st = 0.03;
  for (let i = 0; i < 36 && st < 7; i++) {
    const d = dist(s, x + nx * 0.01 + L[0] * st, y + ny * 0.01 + L[1] * st, z + nz * 0.01 + L[2] * st);
    sh = min(sh, (6 * d) / st);
    if (sh < 0.004) { sh = 0; break; }
    st += clamp(d, 0.03, 0.4);
  }
  sh = clamp(sh, 0, 1); sh = sh * sh * (3 - 2 * sh);
  let ao = 0, w = 1;
  for (let i = 1; i <= 5; i++) { const h = 0.042 * i * i; ao += (h - dist(s, x + nx * h, y + ny * h, z + nz * h)) * w; w *= 0.6; }
  ao = clamp(1 - 1.1 * ao, 0, 1);
  const c: Mat = m < 0 ? [f[0], f[1], f[2], 0] : s.mats[m];
  const nd = max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  const amb = (0.34 + 0.2 * ny) * ao, rim = 0.1 * max(0, nx * 0.8 + nz * 0.3) * ao;
  const k = m < 0 ? amb * 0.95 + 0.74 * sh * nd + 0.1 : amb + 0.98 * nd * sh + rim;
  const rd = 2 * (dx * nx + dy * ny + dz * nz), rx = dx - rd * nx, ry = dy - rd * ny, rz = dz - rd * nz;
  const spec = pow(max(0, rx * L[0] + ry * L[1] + rz * L[2]), 40) * c[3] * 0.7 * sh;
  const fres = pow(1 - max(0, -(dx * nx + dy * ny + dz * nz)), 4) * 0.35 * c[3] * ao;
  const env = (max(0, ry) * 0.16 + 0.03) * c[3] * ao;
  for (let i = 0; i < 3; i++) out[i] = c[i] * k + spec + fres * mix(f[i], 1, 0.4) + env * mix(f[i], 1, 0.3);
  // The floor fades into a seamless paper sweep, so there is no horizon line.
  if (m < 0) { const a = clamp((t - s.eye[2] * 1.1) / (s.eye[2] * 1.6), 0, 1), q = a * a * (3 - 2 * a); for (let i = 0; i < 3; i++) out[i] = mix(out[i], f[i] * 0.98, q); }
}

/** Rows y0 to y1 of the picture as RGB bytes. `aa` samples per side of each pixel smooth the edges. */
export function render(s: Scene, y0 = 0, y1 = s.h, aa = 2): Uint8Array {
  const { w, h, eye, at } = s;
  let fx = at[0] - eye[0], fy = at[1] - eye[1], fz = at[2] - eye[2]; const fl = hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = hypot(rx, rz); rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const k = Math.tan((s.fov * PI) / 360) / (min(w, h * 1.25) / 2), px = new Uint8Array((y1 - y0) * w * 3), o = [0, 0, 0], n = aa * aa;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let q = 0; q < n; q++) {
      const u = (x + (0.5 + (q % aa)) / aa - w / 2) * k, v = -(y + (0.5 + Math.floor(q / aa)) / aa - h / 2) * k;
      const X = fx + rx * u + ux * v, Y = fy + uy * v, Z = fz + rz * u + uz * v, m = hypot(X, Y, Z);
      shade(s, eye[0], eye[1], eye[2], X / m, Y / m, Z / m, o);
      r += min(o[0], 1); g += min(o[1], 1); b += min(o[2], 1);
    }
    const i = ((y - y0) * w + x) * 3, grain = ((((x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 1.6 - 0.8);
    const enc = (c: number) => clamp(pow(c / n, 1 / 2.2) * 255 + grain, 0, 255);
    px[i] = enc(r); px[i + 1] = enc(g); px[i + 2] = enc(b);
  }
  return px;
}
