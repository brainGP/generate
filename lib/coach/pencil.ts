import { clip } from "@/lib/engine/method";
import type { Box, Geometry, StepId } from "@/lib/engine/types";

export const GRADES = ["2H", "HB", "2B", "4B", "6B"] as const;
export type Grade = (typeof GRADES)[number];
export type Grip = "point" | "side";
export type Advice = { grade: Grade; grip: Grip; how: string };

/** How much of an area the darkest layer covers, 0-1. */
export function darkness(g: Geometry, b: Box): number {
  if (b.w * b.h < 1) return 0;
  let len = 0;
  for (const s of g.strokes.accents) for (const c of clip(s, b)) for (let i = 2; i < c.length; i += 2) len += Math.hypot(c[i] - c[i - 2], c[i + 1] - c[i - 1]);
  // Fully crossed hatching carries roughly one unit of line for every four units of area.
  return Math.min(1, (len / (b.w * b.h)) * 4);
}

/** The pencil for one part: which grade, how to hold it and how hard to press. */
export function pencilFor(step: StepId, g: Geometry, box: Box): Advice {
  const dark = darkness(g, box);
  switch (step) {
    case "frame": return { grade: "2H", grip: "point", how: "Hold it far back and barely touch the paper. These lines disappear later." };
    case "shapes": return { grade: "2H", grip: "point", how: "Move from the shoulder, not the wrist, and keep every line light enough to erase." };
    case "outline": return dark > 0.45
      ? { grade: "2B", grip: "point", how: "Sharp point, medium pressure. This part is dark, so the edge can be firm." }
      : { grade: "HB", grip: "point", how: "Sharp point, light to medium pressure. Press a little more where the edge meets shadow." };
    case "forms": return { grade: "HB", grip: "point", how: "Sharp point, lighter than the outline, so the inside stays behind the edge." };
    case "details": return dark > 0.45
      ? { grade: "2B", grip: "point", how: "Freshly sharpened. Short firm marks, because pale ones would vanish in this dark area." }
      : { grade: "HB", grip: "point", how: "Freshly sharpened. Hold it close to the tip and use small finger movements." };
    case "shade": return dark > 0.35
      ? { grade: "4B", grip: "side", how: "Lay the pencil flat and use the side of the lead. Build the tone in two or three light layers, not one hard one." }
      : { grade: "2B", grip: "side", how: "Lay the pencil flat, light pressure, strokes close together. Stop before it looks dark." };
    case "accents": return dark > 0.6
      ? { grade: "6B", grip: "side", how: "Press firmly in the middle of the dark and ease off towards its edges. Rest your hand on spare paper so it does not smudge." }
      : { grade: "4B", grip: "side", how: "Medium pressure, in a new direction over the first layer. Save 6B for the darkest spot only." };
  }
}
