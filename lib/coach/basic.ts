import type { Box, Coaching, Facts, Geometry, StepCopy, StepId, Stroke } from "@/lib/engine/types";
import { english, type T } from "@/lib/i18n";

const share = (a: number, b: number, t: T) => {
  const r = a / b;
  if (Math.abs(r - 1) < 0.05) return t("about as wide as it is tall");
  return r < 1 ? t("{n}% as wide as it is tall", { n: Math.round(r * 20) * 5 }) : t("{n}% as tall as it is wide", { n: Math.round((20 * b) / a) * 5 });
};
const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const SIDE: Record<NonNullable<Facts["light"]>, { from: string; dark: string }> = {
  left: { from: "the left", dark: "right" }, right: { from: "the right", dark: "left" },
  "upper left": { from: "the upper left", dark: "lower right" }, "upper right": { from: "the upper right", dark: "lower left" },
  above: { from: "above", dark: "lower" }, below: { from: "below", dark: "upper" },
};
/** Ends in a space so another sentence can follow. Empty when the light has no clear side. */
export const lightLine = (light: Facts["light"], t: T) => (light ? `${t("The light comes from {side}.", { side: t(SIDE[light].from) })} ` : "");

/** Writes the lesson from measurements of this picture, so every sentence is about these lines and not a guess. */
export function writeCoaching(g: Geometry, hasFace = false, t: T = english): Coaching {
  const n = (id: StepId) => g.strokes[id].length, { facts: f, box } = g, object = g.mode === "object";
  const cx = (box.x + box.w / 2) / g.width, place = cx < 0.42 ? t("left of centre") : cx > 0.58 ? t("right of centre") : t("near the centre");
  const v = f.vanishing, size = share(box.w, box.h, t), count = (i: number) => t(NUMBER[i] ?? "many");

  const steps: Record<StepId, StepCopy> = {
    frame: {
      title: object ? t("Box the subject") : v ? t("Find the horizon") : t("Set the frame"),
      instruction: object
        ? t("The subject is {size} and sits {place}. Draw that box lightly, then both centre lines.", { size, place })
        : v ? t("Draw the edges, then the level line {n}% of the way down. That is your eye level. Lines that run away from you all meet at one point on it.", { n: Math.round((v.y / g.height) * 20) * 5 })
          : t("The picture is {size}. Draw its edges and both centre lines, so you can place everything against them.", { size }),
      tip: v ? t("Whatever is above eye level slants down towards the point. Whatever is below slants up.") : t("Hold your pencil at arm's length and compare width with height before you commit."),
    },
    shapes: {
      title: t("Block in the big shapes"),
      instruction: [
        t("Use only straight lines, corner to corner."),
        f.widest === null ? "" : f.widest < 0.33 ? t("The widest part is near the top.") : f.widest > 0.67 ? t("The widest part is near the bottom.") : t("The widest part is around the middle."),
        !f.gaps ? "" : f.gaps === 1 ? t("Block in the gap you can see through as well.") : t("Block in the {n} gaps you can see through as well.", { n: count(f.gaps) }),
      ].filter(Boolean).join(" "),
      tip: hasFace ? t("Draw the head as an egg first. The eyes sit halfway down it, lower than you expect.") : t("Check each corner against the centre lines, not against the last line you drew."),
    },
    outline: {
      title: object ? t("Refine the outline") : t("Draw the main lines"),
      instruction: object
        ? `${t("Turn the straight block-in into the real edge.")} ${f.symmetry !== null && f.symmetry > 0.93 ? t("Both sides nearly mirror each other, so draw them in turn and compare.") : f.symmetry !== null && f.symmetry < 0.75 ? t("The two sides are very different, so treat each as its own line.") : t("Follow the longest line first.")}`
        : t("Draw the longest lines first and let short ones wait. They hold the picture together."),
      tip: t("Look at the empty space around the edge. If that shape is right, the outline is right."),
    },
    forms: {
      title: t("Add the inner forms"),
      instruction: !n("forms") ? t("There are almost no inner edges here. Clean up the outline and move on.")
        : `${t("Draw the larger edges inside, where one part meets another.")} ${n("forms") === 1 ? t("There is one.") : n("forms") < 11 ? t("There are {n}.", { n: count(n("forms")) }) : t("There are about {n}.", { n: Math.round(n("forms") / 5) * 5 })}`,
      tip: t("Start each line from a point you have already placed."),
    },
    details: {
      title: hasFace ? t("Place the features") : t("Place the details"),
      instruction: !n("details") ? t("There are no small marks to add. Compare your drawing with the photo instead.") : n("details") > 80 ? t("There is a lot of texture. Pick the area you care about most, finish it, and let the rest stay loose.") : t("Add the small marks. Work outwards from the part you look at first."),
      tip: t("Press harder where the edge is sharp and lift where it goes soft."),
    },
    shade: {
      title: f.light && object ? t("Shade the {side} side", { side: t(SIDE[f.light].dark) }) : t("Lay in the half-tone"),
      instruction: n("shade") ? `${lightLine(f.light, t)}${t("Turn on Tones to see the photo as five flat greys. Leave the lightest two as bare paper and lay one even layer over the rest.")}` : t("The light is flat, so there is little shadow. Leave the paper bare."),
      tip: t("There are two kinds of shadow. On the object it fades softly as the form turns; the one it casts on the ground has a clear edge."),
    },
    accents: {
      title: t("Deepen the darks"),
      instruction: n("accents") ? t("Look only at the darkest grey in Tones. Go over those areas again in another direction, a little darker each time.") : t("Nothing is dark enough for a second layer. Strengthen the lines on the shadow side instead."),
      tip: t("Leave a thin lighter strip along the far edge of a shadow. That reflected light is what makes things look round."),
    },
  };
  const load = n("outline") + n("forms") * 1.5 + n("details");
  return {
    title: t("Your picture"), ...(hasFace && { face: true as const }),
    difficulty: load < 14 ? "Easy" : load < 90 ? "Medium" : "Hard",
    minutes: Math.min(60, Math.max(10, Math.round((8 + load * 0.22) / 5) * 5)),
    steps,
  };
}

/** The lesson text in the visitor's language. Samples have hand-written text; everything else is written again from the measurements. */
export function speak(lesson: { geometry: Geometry; coaching: Coaching }, sample: boolean, t: T): Coaching {
  const c = lesson.coaching;
  if (!sample) return writeCoaching(lesson.geometry, c.face ?? c.steps.details.title === "Place the features", t);
  return { ...c, title: t(c.title), steps: Object.fromEntries(Object.entries(c.steps).map(([id, s]) => [id, { title: t(s.title), instruction: t(s.instruction), tip: t(s.tip) }])) as Coaching["steps"] };
}

/** Egg shapes for heads, added to the block-in step. Face boxes stop at the brow, so they are extended upwards. */
export const headsFrom = (faces: Box[]): Stroke[] => faces.filter((b) => b.w > 45).slice(0, 4).map((b) => {
  const w = b.w * 1.16, h = b.h * 1.55, cx = b.x + b.w / 2, cy = b.y - b.h * 0.45 + h / 2;
  return Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2 - Math.PI / 2).flatMap((a) => [cx + (Math.cos(a) * w) / 2, cy + (Math.sin(a) * h) / 2]).map((v) => Math.round(Math.max(0, v)));
});
