import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { speak, writeCoaching } from "../lib/coach/basic";
import { copyFor, METHODS } from "../lib/coach/method";
import { guidePart, where } from "../lib/coach/part";
import { pencilFor } from "../lib/coach/pencil";
import { buildGeometry } from "../lib/engine/build";
import { METHOD_IDS, stageParts, STAGES } from "../lib/engine/method";
import { critique, scoreStep } from "../lib/engine/score";
import type { Lesson } from "../lib/engine/types";
import { pickLang, translator, type T } from "../lib/i18n";
import { mn } from "../lib/i18n/mn";
import { DRILL_IDS, DRILLS } from "../lib/practice/drills";

const missing = new Set<string>(), say = translator(mn);
/** Translates like the app does and remembers what had no translation. */
const t: T = (text, values) => { if (!Object.hasOwn(mn, text)) missing.add(text); return say(text, values); };
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

test("every fixed text in the code has a Mongolian version", () => {
  for (const f of [...files("app"), ...files("components"), ...files("lib")]) {
    if (f.includes("i18n")) continue;
    for (const m of readFileSync(f, "utf8").matchAll(/(?:\bt\(|fail\(\d+, |\bno\(|PictureError\(|refused: |\?\? |\btitle: |\btext: |\bname: |\bnote: |\bhow: |\bwhy: |\bline: |\bbest: |setError\([^"]*)"((?:[^"\\]|\\.){2,})"/g))
      if (/^([A-Z]|\{\w)/.test(m[1]) && !/^(Owner|Review|Your picture title)$/.test(m[1])) t(m[1]);
  }
  assert.deepEqual([...missing], []);
});
test("placeholders are the same in both languages", () => {
  const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
  for (const [en, said] of Object.entries(mn)) assert.deepEqual(names(said), names(en), en);
});
test("measured directions are fully translated", async () => {
  for (const id of ["camera", "chair", "kettle", "lamp", "mug", "pear"]) {
    const l = JSON.parse(readFileSync(`data/samples/${id}.json`, "utf8")) as Lesson;
    speak(l, true, t);
    const { data, info } = await sharp(`public/samples/${id}.webp`).resize(400).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const g of [l.geometry, buildGeometry({ w: info.width, h: info.height, rgb: data }, { scope: "whole" })]) for (const face of [true, false]) {
      const c = writeCoaching(g, face, t);
      for (const m of METHOD_IDS) for (const s of STAGES[m]) {
        t(s.name); copyFor(m, s, g, c, t);
        for (const p of stageParts(g, s, m)) { guidePart(p, s.step, g, t); t(pencilFor(s.step, g, p.box).how); }
      }
    }
  }
  // Every place on the sheet and every direction, including the rare ones.
  const g = { width: 1000, height: 1000, mode: "object", box: { x: 0, y: 0, w: 1000, h: 1000 }, facts: { light: null, gaps: 0, symmetry: null, widest: null, vanishing: null }, strokes: { frame: [], shapes: [], outline: [], forms: [], details: [], shade: [], accents: [] } } as Lesson["geometry"];
  for (let x = 0; x <= 1000; x += 40) for (let y = 0; y <= 1000; y += 40) where(x, y, g, t);
  const box = g.box;
  for (let a = 0; a < 360; a += 4) for (const bow of [-90, -25, 0, 25, 90]) {
    const r = (a * Math.PI) / 180, dx = Math.cos(r) * 300, dy = Math.sin(r) * 300;
    guidePart({ strokes: [[500 - dx, 500 - dy, 500 - (dy * bow) / 100, 500 + (dx * bow) / 100, 500 + dx, 500 + dy]], box }, "outline", g, t);
    const edge = (v: number) => Math.min(1000, Math.max(0, 500 + v * 4));
    guidePart({ strokes: [[edge(-dx), edge(-dy), edge(dx), edge(dy)]], box, label: "A1" }, "outline", g, t);
  }
  for (const light of ["left", "right", "upper left", "upper right", "above", "below"] as const) for (let n = 0; n < 12; n++) for (const v of [null, { x: 5, y: 5 }]) for (const s of [0.5, 0.8, 0.99]) for (const mode of ["object", "scene"] as const)
    writeCoaching({ ...g, mode, facts: { light, gaps: n, symmetry: s, widest: n / 12, vanishing: v }, strokes: { ...g.strokes, forms: Array(n).fill([0, 0, 9, 9]), shade: [[0, 0, 9, 9]], accents: [[0, 0, 9, 9]] } }, false, t);
  // Feedback for lines and tone placed all over the sheet.
  const line = (x: number, y: number) => [x, y, x + 200, y];
  for (const x of [50, 400, 750]) for (const y of [50, 500, 950]) for (const d of [0, 12, -12, 60]) for (const tone of [true, false])
    for (const ink of [[line(x + d, y)], [line(x, y + d)], [line(x, y + d), line(300, 300)], []]) scoreStep([line(x, y), ...(d ? [] : [line(400, 500), line(50, 50)])], [line(x, y)], ink, { width: 1000, height: 1000 }, 17, tone, t);
  const sq = (x: number, y: number, w: number, h: number) => [[x, y, x + w, y, x + w, y + h, x, y + h, x, y]], big = { contour: sq(200, 200, 500, 500), tone: Array(10).fill([0, 0, 100, 0]) };
  for (const c of [sq(200, 200, 700, 500), sq(200, 200, 500, 800), sq(200, 200, 800, 800), sq(300, 300, 300, 300), sq(20, 200, 500, 500), sq(290, 200, 500, 500), sq(200, 20, 500, 500), sq(200, 290, 500, 500), [[0, 0, 100, 0]]]) for (const n of [0, 60]) critique(big, { contour: c, tone: Array(n).fill([0, 0, 100, 0]) }, t);
  for (const m of METHOD_IDS) Object.values(METHODS[m]).forEach((s) => t(s));
  for (const d of DRILL_IDS) [DRILLS[d].name, DRILLS[d].how, DRILLS[d].why].forEach((s) => t(s));
  for (const d of ["Easy", "Medium", "Hard"]) { t(d); t(`${d} drawing`); }
  assert.deepEqual([...missing], []);
});
test("the visitor's choice wins, then the browser's language", () => {
  assert.equal(pickLang("mn", "en-US"), "mn");
  assert.equal(pickLang(undefined, "de, mn-MN;q=0.8, en;q=0.5"), "mn");
  assert.equal(pickLang("xx", null), "en");
});
