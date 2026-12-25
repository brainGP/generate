import type { Stroke } from "./types";

export type Score = {
  /** 0-100 overall. */
  score: number;
  coverage: number;
  accuracy: number;
  message: string;
  /** Pieces of the guide with no pencil line near them. */
  missed: Stroke[];
};

const STEP = 6;

function sample(strokes: Stroke[]): Stroke[] {
  return strokes.map((s) => {
    const out: Stroke = [s[0], s[1]];
    for (let i = 2; i < s.length; i += 2) {
      const dx = s[i] - s[i - 2], dy = s[i + 1] - s[i - 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP));
      for (let k = 1; k <= n; k++) out.push(s[i - 2] + (dx * k) / n, s[i - 1] + (dy * k) / n);
    }
    return out;
  });
}

class Near {
  private cells = new Map<number, number[]>();
  constructor(strokes: Stroke[], private r: number) {
    for (const s of strokes) for (let i = 0; i < s.length; i += 2) {
      const key = this.key(Math.floor(s[i] / r), Math.floor(s[i + 1] / r)), c = this.cells.get(key);
      if (c) c.push(s[i], s[i + 1]); else this.cells.set(key, [s[i], s[i + 1]]);
    }
  }
  private key(x: number, y: number) { return (y + 512) * 4096 + x + 512; }
  /** Vector to the nearest sample within r, or null. */
  find(x: number, y: number): [number, number] | null {
    const cx = Math.floor(x / this.r), cy = Math.floor(y / this.r);
    let best = this.r * this.r, hit: [number, number] | null = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.cells.get(this.key(cx + i, cy + j));
      if (c) for (let k = 0; k < c.length; k += 2) {
        const dx = c[k] - x, dy = c[k + 1] - y, d = dx * dx + dy * dy;
        if (d <= best) { best = d; hit = [dx, dy]; }
      }
    }
    return hit;
  }
}

/**
 * Compares pencil lines with the guide.
 * coverage: how much of this step's guide has a pencil line near it.
 * accuracy: how much of the pencil work lies near any guide shown so far.
 */
export function scoreStep(guide: Stroke[], allowed: Stroke[], ink: Stroke[], size: { width: number; height: number }, tolerance = 17, tone = false): Score {
  if (!guide.length) return { score: 100, coverage: 1, accuracy: 1, message: "Nothing to add in this step. Move on when you are ready.", missed: [] };
  if (!ink.length) return { score: 0, coverage: 0, accuracy: 0, message: "Draw this step on the paper first, then check it.", missed: [] };
  const G = sample(guide), I = sample(ink), nearInk = new Near(I, tolerance), nearAll = new Near(sample(allowed), tolerance);
  const wide = new Near(G, tolerance * 3);
  let hit = 0, total = 0, good = 0, drawn = 0, ox = 0, oy = 0, on = 0;
  const missed: Stroke[] = [], gap = { x: 0, y: 0, n: 0 };
  for (const s of G) {
    let run: Stroke = [];
    for (let i = 0; i < s.length; i += 2) {
      total++;
      if (nearInk.find(s[i], s[i + 1])) { hit++; if (run.length > 6) missed.push(run); run = []; }
      else { run.push(s[i], s[i + 1]); gap.x += s[i]; gap.y += s[i + 1]; gap.n++; }
    }
    if (run.length > 6) missed.push(run);
  }
  for (const s of I) for (let i = 0; i < s.length; i += 2) {
    drawn++;
    if (nearAll.find(s[i], s[i + 1])) good++;
    const v = wide.find(s[i], s[i + 1]);
    if (v) { ox -= v[0]; oy -= v[1]; on++; }
  }
  const coverage = hit / total, accuracy = good / drawn;
  const score = Math.round(coverage + accuracy ? (200 * coverage * accuracy) / (coverage + accuracy) : 0);

  let message: string;
  const dx = on ? ox / on : 0, dy = on ? oy / on : 0, shift = Math.hypot(dx, dy);
  const where = () => {
    const v = gap.y / gap.n < size.height * 0.4 ? "upper" : gap.y / gap.n > size.height * 0.6 ? "lower" : "";
    const h = gap.x / gap.n < size.width * 0.4 ? "left" : gap.x / gap.n > size.width * 0.6 ? "right" : "";
    return v || h ? `the ${[v, h].filter(Boolean).join(" ")}${v && !h ? " part" : ""}` : "the middle";
  };
  if (shift > tolerance * 0.55 && on > drawn * 0.5) {
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "low" : "high";
    message = `Your ${tone ? "shading sits" : "lines sit"} a little too ${side === "right" || side === "left" ? `far ${side}` : side}. Compare the distance to the frame and redraw.`;
  } else if (coverage < 0.06) message = tone ? "Your shading is not on this part yet. Look for the area marked on the photo." : "Your lines are not on this part yet. Look at the part marked on the photo and start there.";
  else if (accuracy < 0.6) message = tone ? "The shading spills into the light. Stop where the photo gets lighter." : "Several lines wander off. Work in shorter strokes and look at the photo between each one.";
  else if (coverage < 0.75) message = `What you drew is right. ${tone ? "Some shadow is" : "Some lines are"} still missing, mostly in ${where()}.`;
  else if (score >= 90) message = "Very close to the photo. Go on to the next step.";
  else message = gap.n ? `Good match. Tighten up ${where()} if you want it closer.` : "Good match.";
  return { score, coverage, accuracy, message, missed };
}

export type Remark = { title: string; how: string };

const bounds = (s: Stroke[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of s) for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
};
const length = (s: Stroke[]) => s.reduce((n, l) => { for (let i = 2; i < l.length; i += 2) n += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return n; }, 0);

/** Compares a finished drawing with the photo's lines as a whole: proportion, placement, contour, tone. Most important first. */
export function critique(guide: { contour: Stroke[]; tone: Stroke[] }, ink: { contour: Stroke[]; tone: Stroke[] }): Remark[] {
  const out: Remark[] = [];
  if (length(ink.contour) < 60) return out;
  const g = bounds(guide.contour), d = bounds(ink.contour), complete = length(ink.contour) > length(guide.contour) * 0.3;
  if (!complete) out.push({ title: "Finish the outline", how: "Most of the outline is still open. Close it before adding anything inside, because everything else is placed against it." });
  else {
    const squash = d.w / d.h / (g.w / g.h) - 1, pct = Math.round(Math.abs(squash) * 100);
    if (pct >= 5) out.push(squash > 0
      ? { title: "Too wide for its height", how: `Your drawing is ${pct}% wider than the photo at the same height. Measure the width against the height before you start the outline.` }
      : { title: "Too tall for its width", how: `Your drawing is ${pct}% too tall for its width. Mark the top and bottom first and stay between them.` });
    const size = Math.sqrt((d.w * d.h) / (g.w * g.h)) - 1;
    if (Math.abs(size) > 0.07) out.push({ title: size > 0 ? "Drawn too large" : "Drawn too small", how: `The whole drawing is ${Math.round(Math.abs(size) * 100)}% ${size > 0 ? "larger" : "smaller"} than the subject in the photo. Let the outline touch all four sides of your first box.` });
    const dx = (d.x0 + d.x1 - g.x0 - g.x1) / 2, dy = (d.y0 + d.y1 - g.y0 - g.y1) / 2;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) out.push({ title: "Shifted on the page", how: `It sits too far ${Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"}. Compare the empty margins on both sides with the photo.` });
  }
  const want = length(guide.tone), have = length(ink.tone);
  if (want > 400 && have < want * 0.15) out.push({ title: "Needs more shadow", how: "There is hardly any tone, so the drawing looks flat. Fill the whole shadow side with one even layer." });
  else if (have > want * 1.9 && have > 600) out.push({ title: "Shadow has spread", how: "You have shaded much more than the photo shows. Keep the light side as clean paper." });
  return out.slice(0, 3);
}
