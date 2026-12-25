import "server-only";
import type { Geometry, Lesson, Stroke } from "./engine/types";
import { isUuid } from "./ids";
import { hasReviewer, manualReview } from "./admin";
import { getStore } from "./store";
import type { CardRow, StoredLesson } from "./store/types";
import type { LessonCard, LessonView } from "./view";

export const MAX_LESSONS = 100;
const REPORTS_TO_HIDE = 3;

const previewOf = (g: Geometry): Stroke[] =>
  [...g.strokes.outline.slice(0, 60), ...g.strokes.forms.slice(0, 80), ...g.strokes.details.slice(0, 60)].map((s) => s.map(Math.round));
const toCard = (r: CardRow): LessonCard => ({
  id: r.id, title: r.title, width: r.width, height: r.height, strokes: r.preview, image: `/api/lessons/${r.id}/image`,
  meta: r.meta,
});
const isPublic = (l: StoredLesson) => Boolean(l.publishedAt) && !l.blocked;

/** Yours, or public. A stranger's private id looks exactly like a missing one. */
async function readable(id: string, owner: string | null) {
  const store = isUuid(id) ? await getStore() : null, l = (await store?.find(id)) ?? null;
  return store && l && (isPublic(l) || (owner !== null && l.ownerId === owner)) ? { store, l } : null;
}

export async function listOwn(owner: string | null) { return owner ? ((await (await getStore())?.listOwn(owner, MAX_LESSONS)) ?? []).map(toCard) : []; }
export async function listPublic() { return ((await (await getStore())?.listPublic(48)) ?? []).map(toCard); }
export async function countLessons(owner: string) { return (await (await getStore())?.countOwn(owner)) ?? 0; }

export async function saveLesson(owner: string, lesson: Lesson, image: Buffer, check: { shareable: boolean; note: string | null }): Promise<string | null> {
  const store = await getStore();
  if (!store) return null;
  const id = crypto.randomUUID(), { width, height } = lesson.geometry;
  await store.insert({
    id, ownerId: owner, title: `${lesson.coaching.difficulty} drawing`, meta: `${lesson.coaching.minutes} min`, width, height, lesson, preview: previewOf(lesson.geometry),
    shareable: check.shareable, shareNote: check.note, waiting: false, publishedAt: null, blocked: false, createdAt: new Date(),
  }, image);
  return id;
}

export async function findLesson(id: string, owner: string | null): Promise<LessonView | null> {
  const hit = await readable(id, owner);
  if (!hit) return null;
  const { l } = hit, access = l.ownerId !== owner ? "guest" : isPublic(l) ? "public" : l.waiting ? "waiting" : "private";
  return { id, image: `/api/lessons/${id}/image`, access, ...l.lesson };
}
export async function findImage(id: string, owner: string | null) { return (await readable(id, owner))?.store.image(id) ?? null; }
export async function deleteLesson(id: string, owner: string | null) { return isUuid(id) && owner ? ((await (await getStore())?.remove(id, owner)) ?? false) : false; }

/** Shares or unshares your own lesson. Returns an explanation when it cannot be shared. */
export async function setPublic(id: string, owner: string | null, on: boolean): Promise<"ok" | "waiting" | "missing" | { refused: string }> {
  const store = isUuid(id) && owner ? await getStore() : null, l = await store?.find(id);
  if (!store || !owner || !l || l.ownerId !== owner) return "missing";
  if (on && l.blocked) return { refused: "This picture was removed from the gallery and cannot be shared again." };
  if (on && !l.shareable) return { refused: l.shareNote ?? "This picture cannot be shared. It stays private." };
  if (on && manualReview()) return (await store.setWaiting(id, owner, true)) ? "waiting" : "missing";
  return (await store.setPublic(id, owner, on ? new Date() : null)) ? "ok" : "missing";
}

/** Records one report per visitor and hides the lesson once enough visitors agree. With a reviewer it goes back to them, so a few people cannot remove it for good. */
export async function reportLesson(id: string, reporter: string): Promise<boolean> {
  const store = isUuid(id) ? await getStore() : null, l = await store?.find(id);
  if (!store || !l || !isPublic(l) || l.ownerId === reporter) return false;
  if ((await store.report(id, reporter)) >= REPORTS_TO_HIDE) await (hasReviewer() ? store.hold(id) : store.block(id));
  return true;
}
