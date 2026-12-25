import "server-only";
import sharp from "sharp";
import { headsFrom, writeCoaching } from "./coach/basic";
import { sharingCheck } from "./coach/share";
import { buildGeometry, WORK_EDGE } from "./engine/build";
import { SHEET, type Box, type Detail, type Lesson, type Scope } from "./engine/types";
import { recognise } from "./vision/recognise";

export class PictureError extends Error {}
const EDGE = 1280;

/** Checks and re-encodes an upload. Re-encoding also drops location and camera data. */
export async function cleanPicture(input: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  let image: Buffer, width: number, height: number;
  try {
    const src = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
    if (!["jpeg", "png", "webp"].includes((await src.metadata()).format ?? "")) throw new Error("format");
    const out = await src.rotate().resize(EDGE, EDGE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).toColourspace("srgb").jpeg({ quality: 86, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    ({ data: image } = out); ({ width, height } = out.info);
  } catch { throw new PictureError("This file could not be read as a JPEG, PNG or WebP image."); }
  if (Math.min(width, height) < 64) throw new PictureError("This image is too small. Use one at least 64 pixels on each side.");
  if (Math.max(width, height) / Math.min(width, height) > 6) throw new PictureError("This image is too long and thin. Crop it and try again.");
  return { image, width, height };
}

export type Wish = { frame: Box | null; detail: Detail; scope: Scope };
export type Made = { lesson: Lesson; image: Buffer; sharing: { shareable: boolean; note: string | null } };

/** Picture in, lesson out. */
export async function createLesson(input: Buffer, { frame, detail, scope }: Wish): Promise<Made> {
  const { image, width, height } = await cleanPicture(input);
  const [found, raw] = await Promise.all([
    recognise(image, { frame }),
    sharp(image).resize(WORK_EDGE, WORK_EDGE, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  // The gallery check always covers the whole stored picture; the lesson only cares about what is framed.
  const sharing = sharingCheck(found);
  const within = (b: Box) => !frame || (b.x + b.w / 2 > frame.x && b.x + b.w / 2 < frame.x + frame.w && b.y + b.h / 2 > frame.y && b.y + b.h / 2 < frame.y + frame.h);
  const k = SHEET / Math.max(width, height), fit = (b: Box): Box => { const x = Math.max(0, b.x), y = Math.max(0, b.y); return { x, y, w: Math.min(width * k, b.x + b.w) - x, h: Math.min(height * k, b.y + b.h) - y }; };
  const faces = (found.faces ?? []).filter(within).map(fit);

  const picture = { w: raw.info.width, h: raw.info.height, rgb: raw.data };
  const geometry = buildGeometry(picture, { box: frame, detail, scope, subject: found.subject });
  const heads = headsFrom(faces);
  geometry.strokes.shapes.push(...heads);
  return { image, sharing, lesson: { geometry, coaching: writeCoaching(geometry, heads.length > 0) } };
}
