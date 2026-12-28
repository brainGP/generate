import camera from "@/data/samples/camera.json";
import chair from "@/data/samples/chair.json";
import kettle from "@/data/samples/kettle.json";
import lamp from "@/data/samples/lamp.json";
import mug from "@/data/samples/mug.json";
import pear from "@/data/samples/pear.json";
import type { Lesson } from "./engine/types";
import type { LessonCard, LessonView } from "./view";

const all = { kettle, pear, mug, lamp, chair, camera } as unknown as Record<string, Lesson>;
export const SAMPLE_IDS = Object.keys(all);

export const findSample = (id: string): LessonView | null =>
  Object.hasOwn(all, id) ? { id, image: `/samples/${id}.webp`, access: "sample", ...all[id] } : null;

export const sampleCards: LessonCard[] = SAMPLE_IDS.map((id) => {
  const { geometry: g, coaching: c } = all[id];
  return {
    id, example: true as const, title: c.title, meta: `${c.difficulty}, ${c.minutes} min`, width: g.width, height: g.height, image: `/samples/${id}.webp`,
    strokes: [...g.strokes.outline, ...g.strokes.forms, ...g.strokes.details, ...g.strokes.shade].map((s) => s.map(Math.round)),
  };
});
