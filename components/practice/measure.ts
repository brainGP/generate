import type { Box } from "@/lib/engine/types";
import { mark } from "@/components/studio/paint";
import type { Ink } from "@/components/studio/storage";
import { H, W } from "@/lib/practice/drills";

const K = 0.4;
/** Draws the pencil marks on a small sheet and reads back how dark they are, 0-1. */
export function darknessOf(ink: Ink[]): (b: Box) => number {
  const c = document.createElement("canvas"), w = (c.width = W * K), h = (c.height = H * K), g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.scale(K, K); g.lineCap = g.lineJoin = "round";
  for (const i of ink) mark(g, i, 1.6);
  const d = g.getImageData(0, 0, w, h).data;
  return (b) => {
    let sum = 0, n = 0;
    for (let y = Math.max(0, Math.round(b.y * K)); y < Math.min(h, (b.y + b.h) * K); y++) for (let x = Math.max(0, Math.round(b.x * K)); x < Math.min(w, (b.x + b.w) * K); x++) { sum += 255 - d[(y * w + x) * 4]; n++; }
    // The pencil's own darkest value counts as 1.
    return n ? Math.min(1, sum / n / 226) : 0;
  };
}
export const cellsOf = (b: Box, n = 5, inset = 0.06): Box[] => {
  const x = b.x + b.w * inset, y = b.y + b.h * inset, w = (b.w * (1 - 2 * inset)) / n, h = (b.h * (1 - 2 * inset)) / n;
  return Array.from({ length: n * n }, (_, i) => ({ x: x + (i % n) * w, y: y + Math.floor(i / n) * h, w, h }));
};
/** Four thin strips just outside a box. */
export const rimOf = (b: Box, d = 22, gap = 13): Box[] => [
  { x: b.x, y: b.y - gap - d, w: b.w, h: d }, { x: b.x, y: b.y + b.h + gap, w: b.w, h: d },
];
