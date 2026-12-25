import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { writeCoaching } from "../lib/coach/basic";
import { sharingCheck } from "../lib/coach/share";
import { buildGeometry } from "../lib/engine/build";
import { critique, scoreStep } from "../lib/engine/score";
import { STEP_IDS, type Stroke } from "../lib/engine/types";
import { mongoUrl } from "../lib/store/url";

const raster = async (input: string | Buffer) => {
  const { data, info } = await sharp(input).resize(560, 560, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, rgb: data };
};
const svg = (body: string, w = 800, h = 600) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#e8e6e0"/>${body}</svg>`);

test("isolates a sample object close to its exact mask, shadow excluded", async () => {
  for (const id of ["pear", "mug", "lamp"]) {
    const img = await raster(`public/samples/${id}.webp`), g = buildGeometry(img), k = 1000 / Math.max(img.w, img.h);
    const m = await sharp(`data/samples/${id}.mask.png`).resize(img.w, img.h, { fit: "fill" }).greyscale().raw().toBuffer();
    let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
    m.forEach((v, p) => { if (v > 127) { const x = p % img.w, y = (p / img.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
    assert.equal(g.mode, "object", id);
    for (const [a, b] of [[g.box.x, x0 * k], [g.box.y, y0 * k], [g.box.x + g.box.w, x1 * k], [g.box.y + g.box.h, y1 * k]]) assert.ok(Math.abs(a - b) < 22, `${id}: ${a} vs ${b}`);
  }
});

test("draws the whole picture when asked, and stays inside the sheet", async () => {
  const g = buildGeometry(await raster("public/samples/camera.webp"), { scope: "whole" });
  assert.equal(g.mode, "scene");
  for (const s of STEP_IDS) for (const l of g.strokes[s]) l.forEach((v, i) => assert.ok(v >= 0 && v <= (i % 2 ? g.height : g.width)));
});

test("detail levels draw progressively more", async () => {
  const img = await raster("public/samples/camera.webp"), n = (["simple", "balanced", "fine"] as const).map((detail) => { const s = buildGeometry(img, { detail }).strokes; return s.forms.length + s.details.length; });
  assert.ok(n[0] < n[1] && n[1] < n[2], n.join(" "));
});

test("survives blank, tiny and noisy pictures", () => {
  const flat = buildGeometry({ w: 80, h: 60, rgb: new Uint8Array(80 * 60 * 3).fill(200) });
  assert.equal(flat.strokes.shade.length, 0);
  let seed = 7;
  const noise = Uint8Array.from({ length: 300 * 300 * 3 }, () => (seed = (seed * 16807) % 2147483647) & 255);
  for (const g of [flat, buildGeometry({ w: 300, h: 300, rgb: noise })]) {
    assert.ok(JSON.stringify(g).length < 400_000);
    for (const s of Object.values(writeCoaching(g).steps)) assert.ok(s.title && s.instruction && s.tip && !/undefined|NaN/.test(JSON.stringify(s)));
  }
});

test("finds the vanishing point of a street, but not in a single object", async () => {
  const v = [420, 250], to = (x: number, y: number, t: number) => `${x + (v[0] - x) * t} ${y + (v[1] - y) * t}`;
  const street = svg([[0, 600, "#555"], [800, 600, "#777"], [0, 20, "#8a5a40"], [800, 40, "#40608a"], [0, 450, "#222"], [800, 470, "#333"]].map(([x, y, c]) => `<path d="M${to(+x, +y, 0)}L${to(+x, +y, 0.8)}" stroke="${c}" stroke-width="9"/>`).join(""));
  const f = buildGeometry(await raster(street), { scope: "whole" }).facts.vanishing;
  assert.ok(f && Math.hypot(f.x - v[0] * 1.25, f.y - v[1] * 1.25) < 45, JSON.stringify(f));
  assert.equal(buildGeometry(await raster("public/samples/chair.webp"), { scope: "whole" }).facts.vanishing, null);
});

test("reads the side the light comes from", async () => {
  const ball = (cx: number) => svg(`<defs><radialGradient id="g" cx="${cx}" cy="0.5" r="0.8"><stop offset="0" stop-color="#ffd0a0"/><stop offset="1" stop-color="#502010"/></radialGradient></defs><circle cx="400" cy="300" r="200" fill="url(#g)"/>`);
  assert.equal(buildGeometry(await raster(ball(0.2))).facts.light, "left");
  assert.equal(buildGeometry(await raster(ball(0.8))).facts.light, "right");
});

const size = { width: 1000, height: 1000 }, square = (x: number, y: number, w: number, h = w): Stroke[] => [[x, y, x + w, y, x + w, y + h, x, y + h, x, y]];
test("scoring rewards a match, spots gaps and explains a shift", () => {
  const g = square(300, 300, 400);
  assert.ok(scoreStep(g, g, g, size).score >= 99);
  const half = scoreStep(g, g, [[300, 300, 700, 300, 700, 700]], size);
  assert.ok(half.coverage > 0.45 && half.coverage < 0.6 && half.missed.length && /left/.test(half.message), half.message);
  assert.match(scoreStep(g, g, square(330, 300, 400), size).message, /far right/);
  assert.equal(scoreStep(g, g, [], size).score, 0);
  assert.equal(scoreStep([], [], [], size).score, 100);
});

test("the final critique names proportion and tone problems", () => {
  const contour = square(300, 300, 400), tone: Stroke[] = [[300, 500, 700, 500], [300, 520, 700, 520]];
  assert.deepEqual(critique({ contour, tone }, { contour, tone }), []);
  assert.match(critique({ contour, tone }, { contour: square(250, 300, 500, 400), tone })[0].title, /wide/);
  assert.match(critique({ contour, tone }, { contour, tone: [] })[0].title, /shadow/);
});

test("nothing unchecked, nude or showing a face can be shared", () => {
  const face = [{ x: 0, y: 0, w: 50, h: 50 }];
  assert.equal(sharingCheck({ unsafe: 0.01, faces: [] }).shareable, true);
  for (const bad of [{ unsafe: null, faces: [] }, { unsafe: 0.01, faces: null }, { unsafe: 0.6, faces: [] }, { unsafe: 0, faces: face }]) assert.equal(sharingCheck(bad).shareable, false);
});

test("accepts the MongoDB address under either name", () => {
  const u = "mongodb+srv://u:p@x.mongodb.net/";
  assert.equal(mongoUrl({ DATABASE_URL: u }), u);
  assert.equal(mongoUrl({ MONGODB_URI: `"${u}"` }), u);
  assert.equal(mongoUrl({ DATABASE_URL: "postgres://x", MONGODB_URI: "" }), null);
});
