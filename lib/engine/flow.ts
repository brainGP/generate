/**
 * Coherent line drawing after Kang, Lee and Chui, "Coherent Line Drawing" (NPAR 2007).
 * Edges are first given a smooth direction field; contrast is then measured across that field and
 * gathered along it, so weak or broken edges join into the long lines a person would draw.
 */
export type Flow = { tx: Float32Array; ty: Float32Array };

/** Edge tangent flow: each pixel leans towards the direction of stronger edges around it. */
export function tangentFlow(gx: Float32Array, gy: Float32Array, mag: Float32Array, w: number, h: number, radius = 4, rounds = 2): Flow {
  const N = w * h;
  let top = 1e-6;
  for (let p = 0; p < N; p++) if (mag[p] > top) top = mag[p];
  let tx = new Float32Array(N), ty = new Float32Array(N);
  const m = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const l = Math.hypot(gx[p], gy[p]);
    if (l > 1e-6) { tx[p] = -gy[p] / l; ty[p] = gx[p] / l; }
    m[p] = Math.min(1, (mag[p] / top) * 3);
  }
  // The filter is separable in practice: a row pass and a column pass per round.
  for (let round = 0; round < rounds * 2; round++) {
    const ox = new Float32Array(N), oy = new Float32Array(N), step = round % 2 ? w : 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, at = round % 2 ? y : x, end = round % 2 ? h : w, ax = tx[p], ay = ty[p], mp = m[p];
      let sx = 0, sy = 0;
      for (let k = Math.max(-radius, -at), e = Math.min(radius, end - 1 - at); k <= e; k++) {
        const q = p + k * step, bx = tx[q], by = ty[q], dot = ax * bx + ay * by;
        const f = dot * (1 + m[q] - mp) * 0.5;
        sx += bx * f; sy += by * f;
      }
      const l = Math.hypot(sx, sy);
      if (l > 1e-6) { ox[p] = sx / l; oy[p] = sy / l; } else { ox[p] = ax; oy[p] = ay; }
    }
    tx = ox; ty = oy;
  }
  return { tx, ty };
}

/** Flow-guided difference of Gaussians. Returns line strength per pixel (0 = no line). */
export function lineStrength(I: Float32Array, { tx, ty }: Flow, w: number, h: number, sigma: number, along: number): Float32Array {
  const N = w * h, wide = sigma * 1.6, r = Math.ceil(wide * 2.2), across = new Float32Array(N), kernel = new Float32Array(2 * r + 1);
  let a = 0, b = 0;
  for (let k = -r; k <= r; k++) { a += Math.exp((-k * k) / (2 * sigma * sigma)); b += Math.exp((-k * k) / (2 * wide * wide)); }
  for (let k = -r; k <= r; k++) kernel[k + r] = Math.exp((-k * k) / (2 * sigma * sigma)) / a - (0.99 * Math.exp((-k * k) / (2 * wide * wide))) / b;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, nx = -ty[p], ny = tx[p];
    let v = 0;
    for (let k = -r; k <= r; k++) {
      const X = Math.min(w - 1, Math.max(0, Math.round(x + nx * k))), Y = Math.min(h - 1, Math.max(0, Math.round(y + ny * k)));
      v += I[Y * w + X] * kernel[k + r];
    }
    across[p] = v;
  }
  const out = new Float32Array(N), S = Math.ceil(along * 2), g = Float32Array.from({ length: S + 1 }, (_, k) => Math.exp((-k * k) / (2 * along * along)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    if (across[p] > -0.12) continue;
    let v = across[p], n = 1;
    for (const dir of [1, -1]) {
      let fx = x, fy = y, dx = tx[p] * dir, dy = ty[p] * dir;
      for (let k = 1; k <= S; k++) {
        fx += dx; fy += dy;
        const X = Math.round(fx), Y = Math.round(fy);
        if (X < 0 || Y < 0 || X >= w || Y >= h) break;
        const q = Y * w + X;
        v += across[q] * g[k]; n += g[k];
        const s = tx[q] * dx + ty[q] * dy < 0 ? -1 : 1;
        dx = tx[q] * s; dy = ty[q] * s;
      }
    }
    v /= n;
    out[p] = v < 0 ? -v : 0;
  }
  return out;
}
