import type { Box, Coaching, Geometry, StepCopy, StepId, Stroke } from "@/lib/engine/types";

const share = (a: number, b: number) => {
  const r = a / b;
  if (Math.abs(r - 1) < 0.05) return "about as wide as it is tall";
  return r < 1 ? `${Math.round(r * 20) * 5}% as wide as it is tall` : `${Math.round((20 * b) / a) * 5}% as tall as it is wide`;
};
const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** Writes the lesson from measurements of this picture, so every sentence is about these lines and not a guess. */
export function writeCoaching(g: Geometry, hasFace = false): Coaching {
  const n = (id: StepId) => g.strokes[id].length, { facts: f, box } = g, object = g.mode === "object";
  const cx = (box.x + box.w / 2) / g.width, place = cx < 0.42 ? "left of centre" : cx > 0.58 ? "right of centre" : "near the centre";
  const from = f.light ? (f.light === "above" || f.light === "below" ? `from ${f.light}` : `from the ${f.light}`) : null;
  const dark = f.light === "left" ? "right" : f.light === "right" ? "left" : f.light === "upper left" ? "lower right" : f.light === "upper right" ? "lower left" : f.light === "above" ? "lower" : f.light === "below" ? "upper" : null;
  const v = f.vanishing;

  const steps: Record<StepId, StepCopy> = {
    frame: {
      title: object ? "Box the subject" : v ? "Find the horizon" : "Set the frame",
      instruction: object
        ? `The subject is ${share(box.w, box.h)} and sits ${place}. Draw that box lightly, then both centre lines.`
        : v ? `Draw the edges, then the level line ${Math.round((v.y / g.height) * 20) * 5}% of the way down. That is your eye level. Lines that run away from you all meet at one point on it.`
          : `The picture is ${share(box.w, box.h)}. Draw its edges and both centre lines, so you can place everything against them.`,
      tip: v ? "Whatever is above eye level slants down towards the point. Whatever is below slants up." : "Hold your pencil at arm's length and compare width with height before you commit.",
    },
    shapes: {
      title: "Block in the big shapes",
      instruction: `Use only straight lines, corner to corner.${f.widest !== null ? ` The widest part is ${f.widest < 0.33 ? "near the top" : f.widest > 0.67 ? "near the bottom" : "around the middle"}.` : ""}${f.gaps ? ` Block in the ${f.gaps === 1 ? "gap" : `${NUMBER[f.gaps] ?? "many"} gaps`} you can see through as well.` : ""}`,
      tip: hasFace ? "Draw the head as an egg first. The eyes sit halfway down it, lower than you expect." : "Check each corner against the centre lines, not against the last line you drew.",
    },
    outline: {
      title: object ? "Refine the outline" : "Draw the main lines",
      instruction: object
        ? `Turn the straight block-in into the real edge. ${f.symmetry !== null && f.symmetry > 0.93 ? "Both sides nearly mirror each other, so draw them in turn and compare." : f.symmetry !== null && f.symmetry < 0.75 ? "The two sides are very different, so treat each as its own line." : "Follow the longest line first."}`
        : "Draw the longest lines first and let short ones wait. They hold the picture together.",
      tip: "Look at the empty space around the edge. If that shape is right, the outline is right.",
    },
    forms: {
      title: "Add the inner forms",
      instruction: n("forms") ? `Draw the larger edges inside, where one part meets another. There ${n("forms") === 1 ? "is one" : n("forms") < 11 ? `are ${NUMBER[n("forms")]}` : `are about ${Math.round(n("forms") / 5) * 5}`}.` : "There are almost no inner edges here. Clean up the outline and move on.",
      tip: "Start each line from a point you have already placed.",
    },
    details: {
      title: hasFace ? "Place the features" : "Place the details",
      instruction: !n("details") ? "There are no small marks to add. Compare your drawing with the photo instead." : n("details") > 80 ? "There is a lot of texture. Pick the area you care about most, finish it, and let the rest stay loose." : "Add the small marks. Work outwards from the part you look at first.",
      tip: "Press harder where the edge is sharp and lift where it goes soft.",
    },
    shade: {
      title: dark && object ? `Shade the ${dark} side` : "Lay in the half-tone",
      instruction: n("shade") ? `${from ? `The light comes ${from}. ` : ""}Turn on Tones to see the photo as five flat greys. Leave the lightest two as bare paper and lay one even layer over the rest.` : "The light is flat, so there is little shadow. Leave the paper bare.",
      tip: "There are two kinds of shadow. On the object it fades softly as the form turns; the one it casts on the ground has a clear edge.",
    },
    accents: {
      title: "Deepen the darks",
      instruction: n("accents") ? "Look only at the darkest grey in Tones. Go over those areas again in another direction, a little darker each time." : "Nothing is dark enough for a second layer. Strengthen the lines on the shadow side instead.",
      tip: "Leave a thin lighter strip along the far edge of a shadow. That reflected light is what makes things look round.",
    },
  };
  const load = n("outline") + n("forms") * 1.5 + n("details");
  return {
    title: "Your picture",
    difficulty: load < 14 ? "Easy" : load < 90 ? "Medium" : "Hard",
    minutes: Math.min(60, Math.max(10, Math.round((8 + load * 0.22) / 5) * 5)),
    steps,
  };
}

/** Egg shapes for heads, added to the block-in step. Face boxes stop at the brow, so they are extended upwards. */
export const headsFrom = (faces: Box[]): Stroke[] => faces.filter((b) => b.w > 45).slice(0, 4).map((b) => {
  const w = b.w * 1.16, h = b.h * 1.55, cx = b.x + b.w / 2, cy = b.y - b.h * 0.45 + h / 2;
  return Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2 - Math.PI / 2).flatMap((a) => [cx + (Math.cos(a) * w) / 2, cy + (Math.sin(a) * h) / 2]).map((v) => Math.round(Math.max(0, v)));
});
