import assert from "node:assert/strict";
import { test } from "node:test";
import { guidePart } from "../lib/coach/part";
import { bounds, partsOf, viewOf, WHOLE } from "../lib/engine/parts";
import type { Geometry, Stroke } from "../lib/engine/types";

const geo = (outline: Stroke[]): Geometry => ({ width: 1000, height: 1000, mode: "scene", box: { x: 0, y: 0, w: 1000, h: 1000 }, facts: { light: null, gaps: 0, symmetry: null, widest: null, vanishing: null },
  strokes: { frame: [], shapes: [], outline, forms: [], details: [], shade: [], accents: [] } }) as Geometry;
const say = (s: Stroke) => guidePart({ strokes: [s], box: bounds([s]) }, "outline", geo([s])).text;

test("directions match the line", () => {
  assert.match(say([250, 200, 250, 800]), /left quarter mark.*straight down.*It is straight/);
  assert.match(say([800, 500, 200, 500]), /level to the right/);
  assert.match(say([200, 200, 400, 547]), /down, leaning right, like a clock hand at 5 o'clock/);
  assert.match(say([500, 200, 580, 500, 500, 800]), /bows gently to the right/);
  assert.match(say([500, 200, 420, 500, 500, 800]), /bows gently to the left/);
  assert.match(say([200, 500, 500, 420, 800, 500]), /bows gently upwards/);
  assert.match(say([300, 300, 700, 300, 700, 500, 300, 500, 300, 300]), /closed shape, wider than it is tall/);
});
test("parts keep every line once and stay small", () => {
  const all: Stroke[] = Array.from({ length: 90 }, (_, i) => { const x = (i * 137) % 900, y = (i * 71) % 900; return [x, y, x + 60, y + 40]; });
  const parts = partsOf(geo(all), "outline");
  assert.ok(parts.length > 3 && parts.every((p) => p.strokes.length <= 14));
  assert.equal(new Set(parts.flatMap((p) => p.strokes)).size, 90);
  assert.equal(partsOf(geo([]), "outline").length, 1);
});
test("zoom keeps the part in view and inside the sheet", () => {
  const b = { x: 850, y: 20, w: 120, h: 100 }, v = viewOf(b, 1000, 800);
  assert.ok(v.z > 2 && v.x <= b.x && v.x + 1000 / v.z >= b.x + b.w && v.x + 1000 / v.z <= 1000.01 && v.y >= 0);
  assert.equal(viewOf({ x: 0, y: 0, w: 950, h: 700 }, 1000, 800), WHOLE);
});
