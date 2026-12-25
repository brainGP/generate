import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanCode, LETTERS, spaced } from "../lib/code";
import { scoreStep } from "../lib/engine/score";
import { DRILL_IDS, DRILLS, H, isTonal, judgeEven, judgeSteps, makeExercise, W } from "../lib/practice/drills";
import { weakest } from "../lib/practice/log";
import { reviewersFrom } from "../lib/reviewers";

test("exercises stay on the sheet, repeat by seed and can be drawn perfectly", () => {
  for (const id of DRILL_IDS) for (let seed = 1; seed < 150; seed++) {
    const e = makeExercise(id, seed);
    assert.deepEqual(e, makeExercise(id, seed));
    for (const s of e.strokes) for (let i = 0; i < s.length; i += 2) assert.ok(s[i] >= 0 && s[i] <= W && s[i + 1] >= 0 && s[i + 1] <= H, `${id} ${seed}: ${s[i]}, ${s[i + 1]}`);
    if (!isTonal(id)) assert.equal(scoreStep(e.strokes, e.strokes, e.strokes, { width: W, height: H }, DRILLS[id].tolerance).score, 100);
  }
});
test("tone is judged by how even and how clearly stepped it is", () => {
  const flat = (v: number) => Array(25).fill(v), rough = Array.from({ length: 25 }, (_, i) => (i % 2 ? 0.7 : 0.15));
  assert.ok(judgeEven([flat(0.4), flat(0.42), flat(0.4)], 0).score > 95);
  assert.ok(judgeEven([rough, rough, rough], 0).score < 60);
  assert.equal(judgeEven([flat(0), flat(0), flat(0)], 0).score, 0);
  assert.ok(judgeSteps([0, 0.2, 0.4, 0.6, 0.8]).score > 95);
  assert.match(judgeSteps([0, 0.4, 0.3, 0.6, 0.8]).message, /Box 3/);
  assert.ok(judgeSteps([0, 0.7, 0.75, 0.79, 0.83]).score < 70);
});
test("the weakest step is the lowest average, not the lowest single score", () => {
  assert.equal(weakest([]), null);
  assert.equal(weakest([{ outline: 40, shade: 50 }, { outline: 90, shade: 60 }]), "shade");
});
test("codes survive being copied by hand", () => {
  assert.equal(cleanCode(" o1il-abcd efgh-2345 "), "0111ABCDEFGH2345");
  assert.equal(cleanCode("0123"), null);
  assert.equal(cleanCode("UUUU-UUUU-UUUU-UUUU"), null);
  assert.equal(spaced(LETTERS.slice(0, 16)), "0123-4567-89AB-CDEF");
});
test("reviewers need a name and a long key of their own", () => {
  const k = (c: string) => c.repeat(20);
  assert.deepEqual(reviewersFrom({ ADMIN_KEY: k("a"), REVIEWERS: `Anna:${k("b")}, Bat:short, :${k("c")}, Copy:${k("a")}` }).map((r) => r.name), ["Owner", "Anna"]);
  assert.deepEqual(reviewersFrom({}), []);
});
