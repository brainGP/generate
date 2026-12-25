import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { copyFor } from "../lib/coach/method";
import { guidePart } from "../lib/coach/part";
import { writeCoaching } from "../lib/coach/basic";
import { darkness, pencilFor } from "../lib/coach/pencil";
import { buildGeometry } from "../lib/engine/build";
import { viewOf } from "../lib/engine/parts";
import { clip, METHOD_IDS, stageParts, STAGES } from "../lib/engine/method";

const box = { x: 0, y: 0, w: 100, h: 100 };
test("clipping keeps only what is inside and splits re-entries", () => {
  assert.deepEqual(clip([-50, 50, 150, 50], box), [[0, 50, 100, 50]]);
  assert.deepEqual(clip([200, 0, 200, 90], box), []);
  assert.equal(clip([50, 50, 150, 50, 150, 80, 50, 80], box).length, 2);
  assert.deepEqual(clip([10, 10, 20, 20, 30, 10], box), [[10, 10, 20, 20, 30, 10]]);
});
test("a grid square says where the line crosses its edges", () => {
  const g = guidePart({ strokes: [[0, 50, 100, 25]], box, label: "B2" }, "outline", {} as never);
  assert.match(g.text, /Square B2\. The longest line enters halfway down the left edge and leaves a quarter of the way down the right edge/);
});
test("directions in a square run left to right", () => {
  assert.match(guidePart({ strokes: [[100, 25, 0, 50]], box, label: "A1" }, "outline", {} as never).text, /enters halfway down the left edge/);
});
test("every method teaches every stage of a real picture, with text and a pencil", async () => {
  const { data, info } = await sharp("public/samples/camera.webp").resize(560).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const g = buildGeometry({ w: info.width, h: info.height, rgb: data }), c = writeCoaching(g);
  for (const m of METHOD_IDS) {
    assert.equal(new Set(STAGES[m].map((s) => s.step)).size, STAGES[m].length, "one score per stage");
    for (const s of STAGES[m]) {
      const copy = copyFor(m, s, g, c), parts = stageParts(g, s, m);
      assert.ok(copy.title && copy.instruction && parts.length > 0 && parts.length < 60, `${m} ${s.step} ${parts.length}`);
      for (const p of parts) assert.ok(!/undefined|NaN/.test(guidePart(p, s.step, g).text + pencilFor(s.step, g, p.box).how));
    }
  }
});
test("long pictures zoom into a useful window", () => {
  const v = viewOf({ x: 400, y: 0, w: 143, h: 167 }, 1000, 167), wide = 1000 / v.z;
  assert.ok(v.z > 2 && wide >= 143 && v.h! >= 167 && wide / v.h! < 2);
});
test("softer pencils go to darker places", () => {
  const dark = { strokes: { accents: Array.from({ length: 26 }, (_, i) => [0, i * 4, 100, i * 4]) } } as never, light = { strokes: { accents: [] } } as never;
  assert.ok(darkness(dark, box) > 0.9);
  assert.equal(pencilFor("accents", dark, box).grade, "6B");
  assert.equal(pencilFor("shade", light, box).grade, "2B");
  assert.equal(pencilFor("frame", light, box).grade, "2H");
});
