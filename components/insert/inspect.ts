import type { T } from "@/lib/i18n";
import type { Geometry, Scope } from "@/lib/engine/types";

/** Quick checks on the picture itself, phrased as something the person can act on. */
export function inspect(rgba: Uint8ClampedArray, w: number, h: number, source: { width: number; height: number }, t: T): string[] {
  const N = w * h, L = new Float32Array(N), notes: string[] = [];
  let sum = 0;
  for (let i = 0; i < N; i++) { L[i] = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]; sum += L[i]; }
  const mean = sum / N;
  let vari = 0, edge = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    vari += (L[p] - mean) ** 2;
    edge = Math.max(edge, Math.abs(4 * L[p] - L[p - 1] - L[p + 1] - L[p - w] - L[p + w]));
  }
  if (Math.max(source.width, source.height) < 500) notes.push(t("The image is small, so fine detail will be missing."));
  if (mean < 45) notes.push(t("The photo is dark. Brighten it for clearer lines."));
  else if (Math.sqrt(vari / N) < 18) notes.push(t("The photo has little contrast. More light from one side would help."));
  if (edge < 45) notes.push(t("The photo looks blurred. A sharper one gives cleaner edges."));
  return notes;
}

export function describe(g: Geometry, scope: Scope, t: T): string {
  const n = g.strokes.outline.length + g.strokes.forms.length + g.strokes.details.length;
  return `${g.mode === "object" ? t("Found one clear subject.") : scope !== "subject" ? t("Drawing everything.") : t("No single subject stands out, so everything will be drawn. Frame one part to draw only that.")} ${t("{n} lines before shading.", { n })}`;
}
