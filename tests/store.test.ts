import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { FileStore } from "../lib/store/files";
import { MongoStore } from "../lib/store/mongo";
import type { Store, StoredLesson } from "../lib/store/types";

const lesson = (ownerId: string): StoredLesson => ({
  id: crypto.randomUUID(), ownerId, title: "Easy drawing", meta: "10 min", width: 1000, height: 800, preview: [[1, 2, 3, 4]], lesson: {} as StoredLesson["lesson"],
  shareable: true, shareNote: null, waiting: false, publishedAt: null, blocked: false, createdAt: new Date(),
});

async function contract(s: Store) {
  const me = crypto.randomUUID(), other = crypto.randomUUID(), a = lesson(me), pic = Buffer.from([255, 216, 1, 2, 3]);
  await s.ping();
  await s.insert(a, pic);
  assert.deepEqual(await s.image(a.id), pic);
  assert.equal((await s.find(a.id))?.ownerId, me);
  assert.equal(await s.find(crypto.randomUUID()), null);
  assert.equal(await s.countOwn(me), 1);
  assert.equal((await s.listOwn(other, 10)).length, 0);
  const shown = async () => (await s.listPublic(50)).some((l) => l.id === a.id);
  const queued = async () => (await s.listWaiting(50)).find((l) => l.id === a.id);

  assert.equal(await s.setPublic(a.id, other, new Date()), false, "a stranger cannot publish");
  assert.equal(await s.setWaiting(a.id, me, true), true);
  assert.equal(await shown(), false, "waiting is not public");
  assert.ok(await queued());
  assert.equal(await s.approve(a.id), true);
  assert.equal(await shown(), true);
  assert.equal(await queued(), undefined);
  assert.equal(await s.report(a.id, "x"), 1);
  assert.equal(await s.report(a.id, "x"), 1, "the same visitor counts once");
  assert.equal(await s.report(a.id, "y"), 2);
  assert.equal((await queued())?.reports, 2, "reported lessons come back for review");
  await s.hold(a.id);
  assert.equal(await shown(), false, "held lessons leave the gallery");
  assert.ok(await queued());
  assert.equal(await s.approve(a.id), true);
  await s.block(a.id);
  assert.equal(await shown(), false);
  assert.equal(await s.setPublic(a.id, me, new Date()), false, "blocked stays blocked");
  assert.equal(await s.approve(a.id), false);
  assert.equal(await s.requeue(a.id), true, "a refusal can be undone");
  assert.ok(await queued());
  assert.equal(await s.requeue(a.id), false, "only decided lessons go back");
  for (const [approved, ms] of [[true, 1], [false, 2]] as const) await s.logDecision({ lessonId: a.id, by: "Anna", approved, at: new Date(Date.now() + ms) });
  const past = (await s.decisions(50)).filter((d) => d.lessonId === a.id);
  assert.equal(past.length, 1); assert.equal(past[0].approved, false);

  assert.equal(await s.putDrawing(a.id, "lines", Buffer.from("one"), 100), true);
  assert.equal(await s.putDrawing(a.id, "lines", Buffer.from("old"), 50), false, "an older drawing never replaces a newer one");
  assert.equal((await s.drawing(a.id, "lines"))?.data.toString(), "one");
  assert.equal(await s.drawing(a.id, "grid"), null);
  assert.equal(await s.putDrawing(crypto.randomUUID(), "lines", pic, 1), false);

  const hash = crypto.randomUUID(), b = lesson(other);
  await s.insert(b, pic);
  assert.equal(await s.hasCode(me), false);
  await s.saveCode(hash, me);
  assert.equal(await s.codeOwner(hash), me);
  assert.equal(await s.codeOwner("nothing"), null);
  await s.adopt(other, me);
  assert.equal(await s.countOwn(me), 2); assert.equal(await s.countOwn(other), 0);
  const day = new Date(Date.now() + 86_400_000);
  await s.expireOwn(me, day);
  assert.equal(+(await s.find(b.id))!.expiresAt!, +day);
  assert.ok(!(await s.find(a.id))!.expiresAt, "a lesson that is waiting has no end date");
  await s.expire(b.id, null);
  assert.equal((await s.find(b.id))!.expiresAt, null);
  await s.dropCodes(me);
  assert.equal(await s.codeOwner(hash), null);
  await s.remove(b.id, me);

  assert.equal(await s.remove(a.id, other), false, "a stranger cannot delete");
  assert.equal(await s.remove(a.id, me), true);
  assert.equal(await s.image(a.id), null);
  assert.equal(await s.drawing(a.id, "lines"), null);

  const key = crypto.randomUUID(), hits = await Promise.all(Array.from({ length: 8 }, () => s.hit(key, "2026-01-01")));
  assert.deepEqual(hits.sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 8], "parallel hits are all counted");
}

test("file store", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "contour-"));
  after(() => rm(dir, { recursive: true, force: true }));
  await contract(await FileStore.open(dir));
});

// Runs only against a database you name: MONGO_TEST_URL=mongodb://127.0.0.1:27099/contour_test npm test
test("mongo store", { skip: !process.env.MONGO_TEST_URL }, async () => {
  const { store, client } = await MongoStore.open(process.env.MONGO_TEST_URL!);
  try { await contract(store); } finally { await client.close(); }
});
