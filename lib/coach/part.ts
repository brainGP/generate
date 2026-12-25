import type { Part } from "@/lib/engine/parts";
import type { Geometry, StepId, Stroke } from "@/lib/engine/types";
import { english, type T } from "@/lib/i18n";

const length = (s: Stroke) => { let n = 0; for (let i = 2; i < s.length; i += 2) n += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return n; };
const flip = (s: Stroke) => { const o: Stroke = []; for (let i = s.length - 2; i >= 0; i -= 2) o.push(s[i], s[i + 1]); return o; };

/** Where a point sits, in the words the frame step taught: edges, quarter marks and centre lines. */
export function where(x: number, y: number, g: Geometry, t: T = english): string {
  const { box: b } = g, u = (x - b.x) / b.w, v = (y - b.y) / b.h;
  const spot = (f: number, a: string, mid: string) => f < 0.08 ? `at the ${a} edge` : f < 0.19 ? `near the ${a} edge` : f < 0.31 ? `at the ${a} quarter mark` : f < 0.45 ? `just ${mid} the centre` : null;
  const across = spot(u, "left", "left of") ?? spot(1 - u, "right", "right of") ?? "on the centre line";
  const down = spot(v, "top", "above") ?? spot(1 - v, "bottom", "below") ?? "halfway down";
  if (across === "on the centre line" && down === "halfway down") return t("in the middle");
  return `${t(down)}, ${t(across)}`;
}

/** Direction as a clock hand, the way it is taught for judging angles by eye. */
function heading(dx: number, dy: number, t: T): string {
  const a = (Math.atan2(dx, -dy) * 180) / Math.PI, deg = (a + 360) % 360, off = (to: number) => Math.abs(((deg - to + 540) % 360) - 180);
  if (off(180) < 5) return t("straight down"); if (off(0) < 5) return t("straight up");
  if (off(90) < 5) return t("level to the right"); if (off(270) < 5) return t("level to the left");
  const half = Math.round(deg / 15) / 2, h = Math.floor(half) || 12, side = dx > 0 ? "right" : "left";
  const lean = off(180) < 40 ? `down, leaning ${side}` : off(0) < 40 ? `up, leaning ${side}` : off(dx > 0 ? 90 : 270) < 28 ? `${side}, ${dy > 0 ? "dropping" : "rising"} slightly` : `${dy > 0 ? "down" : "up"} to the ${side}`;
  return half % 1 ? t("{way}, like a clock hand at half past {h}", { way: t(lean), h }) : t("{way}, like a clock hand at {h} o'clock", { way: t(lean), h });
}

export type PartGuide = { text: string; start: [number, number] | null; strokes: Stroke[] };

/** "a third of the way down the left edge": how a crossing is judged by eye. */
function crossing(x: number, y: number, { box: b }: Part, t: T): string | null {
  const u = (x - b.x) / b.w, v = (y - b.y) / b.h, near = 0.015;
  const side = u < near ? "left" : u > 1 - near ? "right" : v < near ? "top" : v > 1 - near ? "bottom" : null;
  if (!side) return null;
  const upright = side === "left" || side === "right", f = upright ? v : u;
  const spots: [number, string][] = [[0, "at the start"], [0.25, "a quarter of the way"], [0.33, "a third of the way"], [0.5, "halfway"], [0.67, "two thirds of the way"], [0.75, "three quarters of the way"], [1, "at the end"]];
  const [, say] = spots.reduce((a, c) => (Math.abs(c[0] - f) < Math.abs(a[0] - f) ? c : a));
  if (say === "at the start") return t(`at the ${upright ? "top" : "left"} of the ${side} edge`);
  if (say === "at the end") return t(`at the ${upright ? "bottom" : "right"} of the ${side} edge`);
  return t(`{spot} ${upright ? "down" : "along"} the ${side} edge`, { spot: t(say) });
}
function guideSquare(part: Part, label: string, t: T): PartGuide {
  const i = part.strokes.reduce((best, s, j) => (length(s) > length(part.strokes[best]) ? j : best), 0), rest = part.strokes.length - 1;
  let main = part.strokes[i];
  if (!crossing(main[0], main[1], part, t) && crossing(main[main.length - 2], main[main.length - 1], part, t)) main = flip(main);
  else if (crossing(main[0], main[1], part, t) && crossing(main[main.length - 2], main[main.length - 1], part, t) && main[0] > main[main.length - 2] + 4) main = flip(main);
  const a = crossing(main[0], main[1], part, t), z = crossing(main[main.length - 2], main[main.length - 1], part, t);
  const text = a && z ? t("The longest line enters {a} and leaves {z}. Mark both points, then join them.", { a, z }) : a ? t("The longest line enters {a} and ends inside the square.", { a }) : Math.hypot(main[main.length - 2] - main[0], main[main.length - 1] - main[1]) < length(main) * 0.25 ? t("Start with the closed shape. Compare the empty space on all four sides of it before you draw.") : t("The longest line stays inside this square. Place its two ends first.");
  return { text: `${t("Square {label}.", { label })} ${text}${!rest ? "" : ` ${rest === 1 ? t("Then add the other line.") : rest < 12 ? t("Then add the other {n}.", { n: rest }) : t("Then add the small ones.")}`}`, start: [main[0], main[1]], strokes: [main, ...part.strokes.filter((_, j) => j !== i)] };
}

/** Measured directions for one part. The line to begin with is moved to the front, so replay shows it first. */
export function guidePart(part: Part, step: StepId, g: Geometry, t: T = english): PartGuide {
  const { strokes, box } = part;
  if (step === "frame" || !strokes.length) return { text: "", start: null, strokes };
  if (part.label) return guideSquare(part, part.label, t);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  if (step === "shade" || step === "accents") {
    const whole = box.w > g.box.w * 0.7 && box.h > g.box.h * 0.7;
    return { text: `${whole ? t("Work across the whole picture.") : t("Work on the area {at}.", { at: where(cx, cy, g, t) })} ${step === "shade" ? t("Fill the shadow shape evenly, then go over the darker half of it once more.") : t("Cross the first layer at an angle, and stop where the tone gets lighter.")}`, start: null, strokes };
  }
  const i = strokes.reduce((best, s, j) => (length(s) > length(strokes[best]) ? j : best), 0);
  let main = strokes[i];
  // Hands draw most easily downwards and from left to right.
  const ex = main[main.length - 2] - main[0], ey = main[main.length - 1] - main[1];
  if (Math.abs(ey) > Math.abs(ex) ? ey < 0 : ex < 0) main = flip(main);
  const dx = main[main.length - 2] - main[0], dy = main[main.length - 1] - main[1], chord = Math.hypot(dx, dy), len = length(main);
  let bow = 0;
  for (let j = 0; j < main.length; j += 2) { const d = chord ? ((main[j] - main[0]) * dy - (main[j + 1] - main[1]) * dx) / chord : 0; if (Math.abs(d) > Math.abs(bow)) bow = d; }
  const start: [number, number] = [main[0], main[1]], at = where(start[0], start[1], g, t);
  let how: string;
  if (chord < len * 0.25) {
    const xs = main.filter((_, j) => j % 2 === 0), ys = main.filter((_, j) => j % 2 === 1), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), r = w / Math.max(1, h);
    how = t("Start with a closed shape, {ratio}. Begin {at} and come back to the same point.", { ratio: r > 1.12 ? t("wider than it is tall") : r < 0.89 ? t("taller than it is wide") : t("about as wide as it is tall"), at });
  } else {
    // Positive bow lies to the left of the direction of travel on screen.
    const nx = bow > 0 ? dy : -dy, ny = bow > 0 ? -dx : dx, side = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? "right" : "left") : ny > 0 ? "downwards" : "upwards";
    const curve = Math.abs(bow) / chord, shape = len > chord * 1.35 ? t("It changes direction on the way, so look for each turn.") : curve < 0.03 ? t("It is straight.") : t(`It bows ${curve > 0.16 ? "strongly" : "gently"} ${side === "left" || side === "right" ? `to the ${side}` : side}.`);
    how = `${t("Start with the longest line. Put your pencil {at} and go {way}.", { at, way: heading(dx, dy, t) })} ${shape}`;
  }
  const rest = strokes.length - 1;
  return { text: `${how}${!rest ? "" : ` ${rest === 1 ? t("Then add the other line.") : rest < 12 ? t("Then add the other {n} lines, longest first, each placed from one you already have.", { n: rest }) : t("Then add the other lines, longest first, each placed from one you already have.")}`}`, start, strokes: [main, ...strokes.filter((_, j) => j !== i)] };
}
