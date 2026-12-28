// Adds Contour's own example lessons to the gallery: original still lifes, rendered here, then turned into lessons by
// the same code that handles an upload. They are always marked as examples, never as something a visitor shared.
//
//   npm run examples -- --count 240             renders and adds examples 1 to 240 (local folder without a database)
//   npm run examples -- --count 240 --yes       the same into the database in MONGODB_URI, which needs --yes
//   npm run examples -- --preview 12            only writes 12 pictures to .data/examples, to look at first
//   npm run examples -- --remove --yes          deletes every example again
//   --from 241   start at another number     --fast   smaller pictures, quicker
//
// The same number always makes the same picture and id, so running it twice adds nothing twice.
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
import sharp from "sharp";
import { writeCoaching } from "../../lib/coach/basic";
import { createLesson } from "../../lib/create";
import { EXAMPLE_OWNER, exampleId, titleFor } from "../../lib/examples";
import { previewOf } from "../../lib/lessons";
import { FileStore } from "../../lib/store/files";
import { MongoStore } from "../../lib/store/mongo";
import type { Store } from "../../lib/store/types";
import { mongoUrl } from "../../lib/store/url";
import { scene } from "./render";

const args = process.argv.slice(2), flag = (f: string) => args.includes(f), value = (f: string, d: number) => { const i = args.indexOf(f); return i >= 0 ? Number(args[i + 1]) : d; };
const fast = flag("--fast"), W = fast ? 600 : 900, H = fast ? 400 : 600, AA = fast ? 1 : 2;
const preview = value("--preview", 0), count = preview || value("--count", 240), from = value("--from", 1);
if (!Number.isInteger(count) || count < 1 || count > 2000 || !Number.isInteger(from) || from < 1) { console.error("--count and --from take whole numbers (count 1 to 2000)."); process.exit(1); }

async function openStore(): Promise<{ store: Store; where: string; close: () => Promise<void> }> {
  const url = mongoUrl();
  if (!url) return { store: await FileStore.open(path.join(process.cwd(), ".data", "lessons")), where: "the local folder .data/lessons", close: async () => {} };
  const { store, client } = await MongoStore.open(url);
  let host = "in MONGODB_URI";
  try { host = `at ${new URL(url.replace(/^mongodb(\+srv)?:/, "http:")).hostname}`; } catch { /* several hosts: keep the general name */ }
  return { store, where: `the MongoDB database ${host}`, close: () => client.close() };
}

/** Pictures come from worker threads in order, a few ahead of the lesson building. */
function pictures(numbers: number[]) {
  const n = Math.max(1, Math.min(numbers.length, os.availableParallelism() - 1, 8)), pending = new Map<number, (px: Uint8Array) => void>(), ready = new Map<number, Uint8Array>();
  const workers = Array.from({ length: n }, () => new Worker(new URL("./worker.ts", import.meta.url)));
  let next = 0;
  const feed = (w: Worker) => { if (next < numbers.length) w.postMessage({ n: numbers[next++], w: W, h: H, aa: AA }); };
  for (const w of workers) {
    w.on("message", ({ n: k, px }: { n: number; px: Uint8Array }) => { const done = pending.get(k); if (done) { pending.delete(k); done(px); } else ready.set(k, px); feed(w); });
    feed(w);
  }
  return {
    get: (k: number) => new Promise<Uint8Array>((done) => { const px = ready.get(k); if (px) { ready.delete(k); done(px); } else pending.set(k, done); }),
    stop: () => Promise.all(workers.map((w) => w.terminate())),
  };
}

const numbers = Array.from({ length: count }, (_, i) => from + i);

if (preview) {
  const dir = path.join(process.cwd(), ".data", "examples"), pics = pictures(numbers);
  await mkdir(dir, { recursive: true });
  for (const n of numbers) {
    const s = scene(n, W, H);
    await sharp(Buffer.from(await pics.get(n)), { raw: { width: W, height: H, channels: 3 } }).png().toFile(path.join(dir, `${n}.png`));
    console.log(`${n}: ${titleFor(s.objects)}, light from the ${s.light}`);
  }
  await pics.stop();
  console.log(`Pictures are in ${dir}`);
  process.exit(0);
}

const { store, where, close } = await openStore();
if (mongoUrl() && !flag("--yes")) { console.error(`This would change ${where}. Add --yes to go ahead.`); await close(); process.exit(1); }

if (flag("--remove")) {
  const all = await store.listOwn(EXAMPLE_OWNER, 5000);
  for (const c of all) await store.remove(c.id, EXAMPLE_OWNER);
  console.log(`Removed ${all.length} examples from ${where}.`);
  await close();
  process.exit(0);
}

console.log(`Adding examples ${from} to ${from + count - 1} to ${where}.`);
const todo: number[] = [];
for (const n of numbers) if (!(await store.find(exampleId(n)))) todo.push(n);
if (todo.length < numbers.length) console.log(`${numbers.length - todo.length} are there already and are left as they are.`);
const pics = pictures(todo), start = Date.now();
// The first examples get the newest dates, so the gallery shows them in number order. Real shares are always newer.
const base = Date.now();
let made = 0, failed = 0;
for (const n of todo) {
  const s = scene(n, W, H), title = titleFor(s.objects);
  try {
    const png = await sharp(Buffer.from(await pics.get(n)), { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
    const { lesson, image } = await createLesson(png, { frame: null, detail: "balanced", scope: "auto" });
    // The light is known exactly here, so the directions say where it really comes from.
    lesson.geometry.facts.light = s.light as typeof lesson.geometry.facts.light;
    lesson.coaching = { ...writeCoaching(lesson.geometry, false), title };
    const at = new Date(base - n * 60_000), { width, height } = lesson.geometry;
    await store.insert({
      id: exampleId(n), ownerId: EXAMPLE_OWNER, title, meta: `${lesson.coaching.difficulty}, ${lesson.coaching.minutes} min`, width, height, lesson,
      preview: previewOf(lesson.geometry), shareable: true, shareNote: null, waiting: false, publishedAt: at, blocked: false, createdAt: at, expiresAt: null, example: true,
    }, image);
    made++;
    console.log(`${n}: ${title} (${lesson.coaching.difficulty}, ${lesson.coaching.minutes} min)`);
  } catch (e) {
    failed++;
    console.error(`${n}: ${title} could not be made:`, e instanceof Error ? e.message : e);
  }
}
await pics.stop();
await close();
console.log(`Added ${made} examples in ${Math.round((Date.now() - start) / 1000)} s${failed ? `, ${failed} failed` : ""}.`);
process.exit(failed && !made ? 1 : 0);
