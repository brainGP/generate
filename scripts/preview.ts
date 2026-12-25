// Dev helper: `npx tsx scripts/preview.ts out.png image...` shows photo, lines and finished drawing for each image.
import { readFile } from "node:fs/promises";
import sharp, { type OverlayOptions } from "sharp";
import { buildGeometry, WORK_EDGE } from "../lib/engine/build";
import { STEP_IDS, type StepId } from "../lib/engine/types";
import { recognise } from "../lib/vision/recognise";

const [out, ...files] = process.argv.slice(2), C = 720, tiles: OverlayOptions[] = [];
for (const [row, f] of files.entries()) {
  const { data, info } = await sharp(f).resize(WORK_EDGE, WORK_EDGE, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const r = await recognise(await readFile(f), { safety: false }), t = performance.now(), g = buildGeometry({ w: info.width, h: info.height, rgb: data }, { subject: r.subject });
  console.log(f.split("/").pop(), g.mode, Math.round(performance.now() - t) + "ms", Math.round(JSON.stringify(g).length / 1024) + "KB", STEP_IDS.map((s) => `${s}:${g.strokes[s].length}`).join(" "));
  const svg = (ids: readonly StepId[]) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${C}" height="${C}" viewBox="0 0 1000 1000"><rect width="100%" height="100%" fill="#f9f9f9"/>${ids.flatMap((s) => g.strokes[s].map((l) => `<polyline points="${l.join(" ")}" fill="none" stroke="#1d1717" stroke-width="${s === "outline" ? 2.6 : s === "forms" ? 1.9 : 1.2}" ${s === "shade" || s === "accents" ? 'opacity="0.7"' : ""}/>`)).join("")}</svg>`);
  const cells = [await sharp(f).resize(C, C, { fit: "contain", background: "#fff", position: "left top" }).toBuffer(), svg(["outline"]), svg(["outline", "forms", "details"]), svg(["outline", "forms", "details", "shade", "accents"])];
  cells.forEach((input, i) => tiles.push({ input, left: i * C, top: row * C }));
}
await sharp({ create: { width: C * 4, height: C * files.length, channels: 3, background: "#fff" } }).composite(tiles).png().toFile(out);
process.exit(0);
