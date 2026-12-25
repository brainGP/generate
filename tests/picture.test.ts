import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { buildGeometry } from "../lib/engine/build";

/** How much of a drawn border has a line within a few units. */
const near = (strokes: number[][], pts: [number, number][]) => pts.filter(([x, y]) => strokes.some((s) => { for (let i = 2; i < s.length; i += 2) { const ax = s[i - 2], ay = s[i - 1], dx = s[i] - ax, dy = s[i + 1] - ay, L = dx * dx + dy * dy, u = L ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; if (Math.hypot(ax + dx * u - x, ay + dy * u - y) < 8) return true; } return false; })).length / pts.length;
const draw = async (svg: string) => { const { data, info } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800">${svg}</svg>`)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return buildGeometry({ w: info.width, h: info.height, rgb: data }); };

test("a border between colours of equal brightness is found, also beside heavy texture", async () => {
  const texture = Array.from({ length: 900 }, (_, i) => `<circle cx="${((i * 37) % 400) + 5}" cy="${(i * 61) % 800}" r="4" fill="${i % 2 ? "#000" : "#fff"}"/>`).join("");
  const g = await draw(`<rect width="1000" height="800" fill="#c65fa0"/>${texture}<circle cx="720" cy="400" r="200" fill="#d86f9f"/>`), all = [...g.strokes.outline, ...g.strokes.forms, ...g.strokes.details];
  const ring = Array.from({ length: 60 }, (_, i): [number, number] => [720 + Math.cos((i / 60) * 6.283) * 200, 400 + Math.sin((i / 60) * 6.283) * 200]);
  assert.ok(near(all, ring) > 0.85, String(near(all, ring)));
});
test("a smooth gradient is not turned into lines", async () => {
  const g = await draw(`<defs><linearGradient id="a"><stop stop-color="#203050"/><stop offset="1" stop-color="#e0c0a0"/></linearGradient></defs><rect width="1000" height="800" fill="url(#a)"/>`);
  assert.ok(g.strokes.outline.length + g.strokes.forms.length + g.strokes.details.length < 3);
});
