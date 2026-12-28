import assert from "node:assert/strict";
import { test } from "node:test";
import { allTitles } from "../lib/examples";
import { ENTRIES, TOPICS } from "../lib/help/data";
import { reply, search, stem, words } from "../lib/help/search";
import { mn } from "../lib/i18n/mn";

test("every help entry is complete in both languages", () => {
  const ids = new Set<string>();
  for (const e of ENTRIES) {
    assert.ok(!ids.has(e.id), `duplicate id ${e.id}`); ids.add(e.id);
    assert.ok(TOPICS[e.topic], e.id);
    for (const [q, a] of [e.en, e.mn]) { assert.ok(q.trim().length > 5, e.id); assert.ok(a.trim().length > 20, e.id); }
    assert.match(e.mn.join(" "), /[\u0400-\u04ff]/, `${e.id} has no Mongolian`);
    if (e.href) assert.match(e.href, /^\/[a-z/-]*$/);
  }
  assert.ok(ENTRIES.length >= 80);
  assert.ok(ENTRIES.filter((e) => e.faq).length >= 6);
});

test("questions find the right answer in English, in Mongolian and with typos", () => {
  const want: [string, string][] = [
    ["how do i delete a lesson", "delete"], ["which pencils should i buy", "grades"], ["pencl grades", "grades"],
    ["хичээл устгах", "delete"], ["кодоо алдсан", "lost-code"], ["тор арга", "grid"], ["is it free", "free"],
    ["how to draw an ellipse", "ellipse"], ["my drawing looks flat", "values"], ["open my lessons on another device", "code"],
    ["what is negative space", "negative"], ["does it use ai", "ai"], ["report a picture", "report"], ["can I use it on an iphone", "devices"],
    ["how long does a lesson take", "minutes"], ["perspective", "perspective"], ["too many lines", "too-many"],
  ];
  for (const [q, id] of want) {
    const r = reply(q);
    assert.equal(r.kind === "answer" && r.entry.id, id, `${q} gave ${r.kind === "answer" ? r.entry.id : r.kind}`);
  }
});

test("the helper admits when it does not know, and answers greetings without searching", () => {
  assert.equal(reply("asdfgh qwerty zxcv").kind, "unsure");
  assert.equal(reply("what is the capital of France").kind, "unsure");
  assert.equal(reply("hello").kind, "greeting");
  assert.equal(reply("Сайн байна уу").kind, "greeting");
  assert.equal(reply("thanks!").kind, "thanks");
  assert.equal(search("").length, 0);
});

test("words are split, cleaned and trimmed the same way for every text", () => {
  assert.deepEqual(words("How do I draw ellipses?"), ["draw", "ellips"]);
  assert.equal(stem("shading"), "shad");
  assert.equal(stem("харандаагаа"), "харан");
});

test("every example title has a Mongolian version", () => {
  for (const title of allTitles()) assert.ok(Object.hasOwn(mn, title), title);
});
