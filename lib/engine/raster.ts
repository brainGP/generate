/** Small, dependency-free raster helpers shared by the lesson engine. */
export type Raster = { w: number; h: number; rgb: Uint8Array | Buffer };

export function toLab({ w, h, rgb }: Raster): Float32Array {
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lut[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const lab = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h * 3; i += 3) {
    const r = lut[rgb[i]], g = lut[rgb[i + 1]], b = lut[rgb[i + 2]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    lab[i] = 116 * y - 16;
    lab[i + 1] = 500 * (x - y);
    lab[i + 2] = 200 * (y - z);
  }
  return lab;
}

export function blur(src: Float32Array, w: number, h: number, sigma: number, channels = 1): Float32Array {
  const r = Math.max(1, Math.ceil(sigma * 2.5));
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let c = 0; c < channels; c++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = 0;
        for (let i = -r; i <= r; i++) v += k[i + r] * src[(y * w + Math.min(w - 1, Math.max(0, x + i))) * channels + c];
        tmp[(y * w + x) * channels + c] = v;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = 0;
        for (let i = -r; i <= r; i++) v += k[i + r] * tmp[(Math.min(h - 1, Math.max(0, y + i)) * w + x) * channels + c];
        out[(y * w + x) * channels + c] = v;
      }
  }
  return out;
}

export type Gradient = { mag: Float32Array; gx: Float32Array; gy: Float32Array };

/** Colour gradient: per pixel, the Lab channel that changes the most decides the direction. */
export function gradient(lab: Float32Array, w: number, h: number): Gradient {
  const mag = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      let best = -1;
      for (let c = 0; c < 3; c++) {
        const at = (dx: number, dy: number) => lab[((y + dy) * w + x + dx) * 3 + c];
        const X = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
        const Y = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
        const m = X * X + Y * Y;
        if (m > best) { best = m; gx[p] = X; gy[p] = Y; }
      }
      mag[p] = Math.sqrt(best) / 8;
    }
  return { mag, gx, gy };
}

/** Square dilation (grow > 0) or erosion (grow < 0) of a binary mask. */
export function grow(mask: Uint8Array, w: number, h: number, amount: number): Uint8Array {
  const r = Math.abs(amount), hit = amount > 0 ? 1 : 0;
  if (!r) return mask.slice();
  const pass = (src: Uint8Array, horizontal: boolean) => {
    const out = src.slice(), lines = horizontal ? h : w, len = horizontal ? w : h;
    for (let l = 0; l < lines; l++) {
      let last = -Infinity;
      const at = (i: number) => (horizontal ? l * w + i : i * w + l);
      for (let i = 0; i < len; i++) { if (src[at(i)] === hit) last = i; if (i - last <= r) out[at(i)] = hit; }
      last = Infinity;
      for (let i = len - 1; i >= 0; i--) { if (src[at(i)] === hit) last = i; if (last - i <= r) out[at(i)] = hit; }
    }
    return out;
  };
  return pass(pass(mask, true), false);
}

/** 4-connected components of pixels equal to `value`. */
export function components(mask: Uint8Array, w: number, h: number, value = 1) {
  const label = new Int32Array(w * h).fill(-1), sizes: number[] = [], border: boolean[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (mask[s] !== value || label[s] >= 0) continue;
    const id = sizes.length;
    let n = 0, touches = false;
    label[s] = id; stack.push(s);
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0;
      n++;
      if (!x || !y || x === w - 1 || y === h - 1) touches = true;
      if (x && mask[p - 1] === value && label[p - 1] < 0) { label[p - 1] = id; stack.push(p - 1); }
      if (x < w - 1 && mask[p + 1] === value && label[p + 1] < 0) { label[p + 1] = id; stack.push(p + 1); }
      if (y && mask[p - w] === value && label[p - w] < 0) { label[p - w] = id; stack.push(p - w); }
      if (y < h - 1 && mask[p + w] === value && label[p + w] < 0) { label[p + w] = id; stack.push(p + w); }
    }
    sizes.push(n); border.push(touches);
  }
  return { label, sizes, border };
}
