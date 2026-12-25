import type { MethodId, Stage } from "@/lib/engine/method";
import type { Coaching, Geometry, StepCopy } from "@/lib/engine/types";
import { english, type T } from "@/lib/i18n";
import { lightLine } from "./basic";

export const METHODS: Record<MethodId, { name: string; line: string; best: string }> = {
  lines: { name: "Big to small", line: "Simple shapes first, then the outline, the details and the shadow.", best: "Best for one object, and for learning to draw without help later." },
  grid: { name: "Square by square", line: "Divide the picture into squares and draw one small square at a time.", best: "Easiest for beginners, and for busy photos with many people or buildings." },
  tone: { name: "Light and dark", line: "Start with the shadows as big flat shapes, then find the edges.", best: "Best for strong light, faces, skies and learning to shade." },
};

/** What to say for a stage. "Big to small" uses the lesson's own text; the other methods teach the same picture differently. */
export function copyFor(method: MethodId, s: Stage, g: Geometry, c: Coaching, t: T = english): StepCopy {
  if (method === "lines") return c.steps[s.step];
  if (method === "grid") switch (s.step) {
    case "frame": return { title: t("Draw the grid"), instruction: t("Draw the edges of the picture, then the same squares as on the photo. On real paper use a ruler, and make your squares larger if you want a larger drawing. Number the rows and letter the columns."), tip: t("The squares must be real squares. If they are stretched, your whole drawing will be.") };
    case "outline": return { title: t("Copy one square"), instruction: t("Forget what the picture shows. In each square, find where a line crosses the edge, mark those points, then join them."), tip: t("Judge each crossing as a fraction of the edge: a quarter, a third, half. It should meet the line in the next square.") };
    case "shade": return { ...c.steps.shade, title: t("Join it with shadow"), tip: t("Shade across the squares, not inside them one by one. That is what makes the grid disappear.") };
    default: return c.steps[s.step];
  }
  switch (s.step) {
    case "shapes": return { title: t("Map the big shapes"), instruction: t("Mark only where the big light and dark shapes begin and end. Keep it loose, because the shadow will correct it."), tip: t("Squint until the details blur. What you still see is what you draw now.") };
    case "shade": return { title: t("Mass in the shadow"), instruction: `${lightLine(g.facts.light, t)}${t("Turn on Tones. Everything in the three darker greys becomes one flat shape with one even tone, with no detail inside it.")}`, tip: t("Do not vary the shadow yet. One quiet, even tone makes the light side glow by itself.") };
    case "accents": return { title: t("Find the darkest dark"), instruction: t("Deepen only the darkest grey. It is often where things touch or where no light can reach, such as under an object."), tip: t("Reflected light inside a shadow is always darker than anything on the light side. If it looks brighter, tone it down.") };
    case "outline": return { title: t("Sharpen some edges"), instruction: t("Now add line, but only where light and dark meet sharply. Where they fade into each other, leave the edge soft."), tip: t("A lost edge is not a mistake. The eye completes it, and the drawing breathes.") };
    case "details": return { title: t("Details on the light side"), instruction: t("Add small marks mostly in the lit areas. In the shadow, a few are enough."), tip: t("Erase as well. A clean eraser can lift out highlights, which are details too.") };
    default: return c.steps[s.step];
  }
}
