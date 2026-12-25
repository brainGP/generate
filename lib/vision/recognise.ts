import { readFile } from "node:fs/promises";
import path from "node:path";
import * as tf from "@tensorflow/tfjs-core";
import { loadGraphModel, type GraphModel } from "@tensorflow/tfjs-converter";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import * as ort from "onnxruntime-web";
import sharp from "sharp";
import { SHEET, type Box } from "@/lib/engine/types";

export type Recognition = {
  /** How strongly each pixel belongs to the main subject, 0-255, `w` by `h`. */
  subject: { w: number; h: number; data: Uint8Array } | null;
  /** Null when the check could not run. */
  faces: Box[] | null;
  /** Probability that the picture is sexual, 0-1. Null when the check could not run. */
  unsafe: number | null;
};

const at = (...p: string[]) => path.join(/* turbopackIgnore: true */ process.cwd(), ...p);

type Models = { subject: ort.InferenceSession; faces: GraphModel; nsfw: GraphModel; anchors: tf.Tensor2D };
const held = globalThis as unknown as { __contourModels?: Promise<Models> };

async function graph(name: string): Promise<GraphModel> {
  const [json, bin] = await Promise.all([readFile(at("models", `${name}.json`), "utf8"), readFile(at("models", `${name}.bin`))]);
  const m = JSON.parse(json);
  return loadGraphModel({ load: async () => ({
    modelTopology: m.modelTopology, format: m.format, signature: m.signature, userDefinedMetadata: m.userDefinedMetadata,
    weightSpecs: m.weightsManifest.flatMap((w: { weights: unknown[] }) => w.weights),
    weightData: bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer,
  }) });
}

/** BlazeFace predicts offsets from a fixed grid of points: two per 16 px cell, then six per 32 px cell. */
function faceAnchors() {
  const a: number[][] = [];
  for (const [stride, n] of [[16, 2], [32, 6]]) for (let y = 0; y < 256 / stride; y++) for (let x = 0; x < 256 / stride; x++) for (let i = 0; i < n; i++) a.push([(x + 0.5) * stride, (y + 0.5) * stride]);
  return tf.tensor2d(a);
}

async function load(): Promise<Models> {
  // One thread each: serverless machines have few cores and worker start-up costs more than it saves.
  ort.env.wasm.numThreads = 1;
  setWasmPaths(at("node_modules", "@tensorflow", "tfjs-backend-wasm", "dist") + path.sep);
  await tf.setBackend("wasm");
  await tf.ready();
  const [subject, faces, nsfw] = await Promise.all([
    readFile(at("models", "u2netp.onnx")).then((b) => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ["wasm"] })),
    graph("blazeface"), graph("nsfw"),
  ]);
  return { subject, faces, nsfw, anchors: faceAnchors() };
}
const models = () => (held.__contourModels ??= load().catch((e) => { held.__contourModels = undefined; throw e; }));

const pixels = (img: Buffer, size: number, fit: "fill" | "contain") =>
  sharp(img).resize(size, size, { fit, background: "#808080", position: "left top" }).removeAlpha().toColourspace("srgb").raw().toBuffer();

/** U²-Net-p, https://github.com/xuebinqin/U-2-Net */
async function findSubject(m: Models, whole: Buffer, frame: Box | null) {
  const { width, height } = await sharp(whole).metadata(), k = Math.max(width, height) / SHEET;
  // A frame focuses the model: it sees only that area, with a little room around it.
  const pad = frame ? Math.max(frame.w, frame.h) * 0.06 : 0, left = frame ? Math.max(0, Math.round((frame.x - pad) * k)) : 0, top0 = frame ? Math.max(0, Math.round((frame.y - pad) * k)) : 0;
  const cw = frame ? Math.min(width - left, Math.round((frame.w + 2 * pad) * k)) : width, ch = frame ? Math.min(height - top0, Math.round((frame.h + 2 * pad) * k)) : height;
  const img = frame ? await sharp(whole).extract({ left, top: top0, width: cw, height: ch }).png().toBuffer() : whole;
  const S = 320, px = await pixels(img, S, "fill"), x = new Float32Array(3 * S * S), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  let top = 1;
  for (const v of px) if (v > top) top = v;
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) x[c * S * S + i] = (px[i * 3 + c] / top - mean[c]) / std[c];
  const out = await m.subject.run({ [m.subject.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) });
  const d = out[m.subject.outputNames[0]].data as Float32Array;
  let lo = Infinity, hi = -Infinity;
  for (const v of d) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi < 0.5) return null;
  const map = Uint8Array.from(d.subarray(0, S * S), (v) => ((v - lo) / (hi - lo)) * 255);
  if (!frame) return { w: S, h: S, data: map };
  // Put the framed result back into a map of the whole picture; everything outside the frame is background.
  const W = 480, scale = W / Math.max(width, height), ww = Math.max(2, Math.round(width * scale)), hh = Math.max(2, Math.round(height * scale)), data = new Uint8Array(ww * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) {
    const X = x / scale, Y = y / scale;
    if (X < frame.x * k || Y < frame.y * k || X > (frame.x + frame.w) * k || Y > (frame.y + frame.h) * k) continue;
    data[y * ww + x] = map[Math.min(S - 1, (((Y - top0) / ch) * S) | 0) * S + Math.min(S - 1, (((X - left) / cw) * S) | 0)];
  }
  return { w: ww, h: hh, data };
}

function overlap(a: Box, b: Box) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / (a.w * a.h + b.w * b.h - w * h) : 0;
}
/** Keeps the best of overlapping boxes. */
const distinct = <T extends { score: number; box: Box }>(list: T[], limit: number) => {
  const out: T[] = [];
  for (const f of list.sort((a, b) => b.score - a.score)) if (out.length < limit && !out.some((o) => overlap(o.box, f.box) > 0.4)) out.push(f);
  return out;
};

/** BlazeFace (Google, Apache-2.0), packaged by https://github.com/vladmandic/human */
async function facesIn(m: Models, img: Buffer) {
  const px = await pixels(img, 256, "contain");
  const t = tf.tidy(() => {
    const res = (m.faces.execute(tf.tensor4d(Float32Array.from(px, (v) => v / 127.5 - 1), [1, 256, 256, 3])) as tf.Tensor3D[]).sort((a, b) => a.size - b.size);
    // Scores and boxes arrive separately for the coarse (384) and fine (512) grids.
    const batch = tf.squeeze(tf.concat([tf.concat([res[1], res[3]], 2), tf.concat([res[0], res[2]], 2)], 1), [0]) as tf.Tensor2D;
    const score = tf.sigmoid(tf.slice(batch, [0, 0], [-1, 1])), mid = tf.add(tf.slice(batch, [0, 1], [-1, 2]), m.anchors), size = tf.slice(batch, [0, 3], [-1, 2]);
    return tf.concat([score, mid, size], 1) as tf.Tensor2D;
  });
  const rows = (await t.array()) as number[][]; t.dispose();
  return rows.filter((r) => r[0] > 0.6).map(([score, cx, cy, w, h]) => ({ score, box: { x: (cx - w / 2) / 256, y: (cy - h / 2) / 256, w: w / 256, h: h / 256 } }));
}
/** The whole picture, then four overlapping parts of it. */
const views = (width: number, height: number) => [{ left: 0, top: 0, width, height }, ...[0, 0.4].flatMap((fx) => [0, 0.4].map((fy) => ({ left: Math.floor(width * fx), top: Math.floor(height * fy), width: Math.floor(width * 0.6), height: Math.floor(height * 0.6) })))];

/** Looks at the whole picture, then at overlapping quarters, so faces in a crowd are found too. */
async function findFaces(m: Models, img: Buffer): Promise<Box[]> {
  const { width, height } = await sharp(img).metadata(), long = Math.max(width, height), k = SHEET / long, all: { score: number; box: Box }[] = [];
  // Pictures that arrive sideways or upside down are checked as well.
  const turned: { score: number; box: Box }[] = [];
  for (const a of [90, 180, 270]) for (const { score, box: b } of await facesIn(m, await sharp(img).rotate(a).png({ compressionLevel: 1 }).toBuffer())) if (score > 0.8) {
    const cx = (b.x + b.w / 2) * long, cy = (b.y + b.h / 2) * long, x = a === 90 ? cy : a === 180 ? width - cx : width - cy, y = a === 90 ? height - cx : a === 180 ? height - cy : cx, s = b.w * long;
    turned.push({ score, box: { x: (x - s / 2) * k, y: (y - s / 2) * k, w: s * k, h: s * k } });
  }
  for (const v of views(width, height)) {
    const size = Math.max(v.width, v.height);
    for (const { score, box: b } of await facesIn(m, await sharp(img).extract(v).png({ compressionLevel: 1 }).toBuffer()))
      all.push({ score, box: { x: (b.x * size + v.left) * k, y: (b.y * size + v.top) * k, w: b.w * size * k, h: b.h * size * k } });
  }
  return distinct([...all, ...turned], 24).map((f) => f.box);
}

/** NSFW MobileNetV2, https://github.com/infinitered/nsfwjs. Classes: Drawing, Hentai, Neutral, Porn, Sexy. */
async function rate(m: Models, img: Buffer): Promise<number> {
  const px = await pixels(img, 224, "fill");
  const t = tf.tidy(() => m.nsfw.execute(tf.tensor4d(Float32Array.from(px, (v) => v / 255), [1, 224, 224, 3])) as tf.Tensor);
  const p = await t.data(); t.dispose();
  return p[1] + p[3] + 0.6 * p[4];
}
/** Small areas are rated too, so something placed on a large empty canvas is not missed. They need stronger evidence. */
async function rateSafety(m: Models, img: Buffer): Promise<number> {
  const { width, height } = await sharp(img).metadata(), [whole, ...parts] = views(width, height);
  let worst = await rate(m, await sharp(img).extract(whole).toBuffer());
  for (const v of parts) worst = Math.max(worst, 0.6 * (await rate(m, await sharp(img).extract(v).png({ compressionLevel: 1 }).toBuffer())));
  return worst;
}

type What = { frame?: Box | null; safety?: boolean };

/** Finds the main subject and, when asked, runs the gallery checks. Runs entirely on this machine; nothing is sent anywhere. */
export async function recognise(img: Buffer, { frame = null, safety = true }: What = {}): Promise<Recognition> {
  const none: Recognition = { subject: null, faces: null, unsafe: null };
  let m: Models;
  try { m = await models(); } catch (e) { console.error("[recognise] models did not load", e); return none; }
  // Each check stands alone: one failing must not take the others down. Null means "not checked".
  const safe = async <T,>(what: string, job: () => Promise<T>): Promise<T | null> => { try { return await job(); } catch (e) { console.error(`[recognise] ${what}`, e); return null; } };
  const subject = await safe("subject", () => findSubject(m, img, frame));
  return { subject, faces: safety ? await safe("faces", () => findFaces(m, img)) : null, unsafe: safety ? await safe("safety", () => rateSafety(m, img)) : null };
}
