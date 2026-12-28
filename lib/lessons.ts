import "server-only";
import type { Geometry, Lesson, Stroke } from "./engine/types";
import { EXAMPLE_OWNER } from "./examples";
import { isUuid } from "./ids";
import { hasReviewer, manualReview } from "./admin";
import { limit } from "./limit";
import { getStore } from "./store";
import type { CardRow, Store, StoredLesson } from "./store/types";
import type { LessonCard, LessonView } from "./view";

export const MAX_LESSONS = 100;
const REPORTS_TO_HIDE = 3;

export const previewOf = (g: Geometry): Stroke[] =>
  [...g.strokes.outline.slice(0, 60), ...g.strokes.forms.slice(0, 80), ...g.strokes.details.slice(0, 60)].map((s) => s.map(Math.round));
const toCard = (r: CardRow): LessonCard => ({
  id: r.id, title: r.title, width: r.width, height: r.height, strokes: r.preview, image: `/api/lessons/${r.id}/image`,
  meta: r.meta, ...(r.expiresAt && +r.expiresAt - Date.now() < 14 * DAY && { left: Math.max(1, Math.ceil((+r.expiresAt - Date.now()) / DAY)) }), ...(r.example && { example: true as const }),
});
const DAY = 86_400_000;
/** Private lessons are deleted this many days after they were last opened. 0 keeps them forever. */
export const keepDays = () => Math.max(0, limit("KEEP_DAYS", 90));
/** People with a private code are kept four times as long: they have shown that they want to come back. */
export async function lastDay(store: Store, owner: string): Promise<Date | null> {
  const n = keepDays();
  return n ? new Date(Date.now() + n * DAY * ((await store.hasCode(owner)) ? 4 : 1)) : null;
}
/** Opening a private lesson starts its time again, at most once a day. */
async function touch(store: Store, l: StoredLesson) {
  const at = l.publishedAt || l.waiting ? null : await lastDay(store, l.ownerId);
  if (at === null ? Boolean(l.expiresAt) : Math.abs(+at - +(l.expiresAt ?? 0)) > DAY) await store.expire(l.id, at);
}

const isPublic = (l: StoredLesson) => Boolean(l.publishedAt) && !l.blocked;

/** Yours, or public. A stranger's private id looks exactly like a missing one. */
async function readable(id: string, owner: string | null) {
  const store = isUuid(id) ? await getStore() : null, l = (await store?.find(id)) ?? null;
  return store && l && (isPublic(l) || (owner !== null && l.ownerId === owner)) ? { store, l } : null;
}

export async function listOwn(owner: string | null) { return owner ? ((await (await getStore())?.listOwn(owner, MAX_LESSONS)) ?? []).map(toCard) : []; }
/** The newest public lessons, a page of 48 at a time, at most 480. */
export const PAGE = 48;
export async function listPublic(pages = 1) { return ((await (await getStore())?.listPublic(PAGE * Math.min(10, Math.max(1, pages)))) ?? []).map(toCard); }
/** Contour's own example lessons, for the sitemap. Waits at most a few seconds, so a slow database never blocks it. */
export async function listExamples(): Promise<{ id: string; createdAt: Date }[]> {
  const rows = await Promise.race([(async () => (await (await getStore())?.listOwn(EXAMPLE_OWNER, 2000)) ?? [])(), new Promise<never>((_, no) => setTimeout(() => no(new Error("timed out")), 5000))]);
  return rows.filter((r) => r.example).map((r) => ({ id: r.id, createdAt: r.createdAt }));
}
export async function countLessons(owner: string) { return (await (await getStore())?.countOwn(owner)) ?? 0; }

export async function saveLesson(owner: string, lesson: Lesson, image: Buffer, check: { shareable: boolean; note: string | null }): Promise<string | null> {
  const store = await getStore();
  if (!store) return null;
  const id = crypto.randomUUID(), { width, height } = lesson.geometry;
  await store.insert({
    id, ownerId: owner, title: `${lesson.coaching.difficulty} drawing`, meta: `${lesson.coaching.minutes} min`, width, height, lesson, preview: previewOf(lesson.geometry),
    shareable: check.shareable, shareNote: check.note, waiting: false, publishedAt: null, blocked: false, createdAt: new Date(), expiresAt: await lastDay(store, owner),
  }, image);
  return id;
}

export async function findLesson(id: string, owner: string | null): Promise<LessonView | null> {
  const hit = await readable(id, owner);
  if (!hit) return null;
  const { l } = hit, mine = l.ownerId === owner;
  if (mine) await touch(hit.store, l).catch((e) => console.error("[lessons] touch", e));
  const access = !mine ? "guest" : isPublic(l) ? "public" : l.waiting ? "waiting" : "private";
  return { id, image: `/api/lessons/${id}/image`, access, synced: mine && (await hit.store.hasCode(l.ownerId)), ...l.lesson, ...(l.example && { example: true as const }) };
}
export async function findImage(id: string, owner: string | null) { return (await readable(id, owner))?.store.image(id) ?? null; }
export async function deleteLesson(id: string, owner: string | null) { return isUuid(id) && owner ? ((await (await getStore())?.remove(id, owner)) ?? false) : false; }

/** Shares or unshares your own lesson. Returns an explanation when it cannot be shared. */
export async function setPublic(id: string, owner: string | null, on: boolean): Promise<"ok" | "waiting" | "missing" | { refused: string }> {
  const store = isUuid(id) && owner ? await getStore() : null, l = await store?.find(id);
  if (!store || !owner || !l || l.ownerId !== owner) return "missing";
  if (on && l.blocked) return { refused: "This picture was removed from the gallery and cannot be shared again." };
  if (on && !l.shareable) return { refused: l.shareNote ?? "This picture cannot be shared. It stays private." };
  // Shared lessons are kept; one made private again gets a new date.
  await store.expire(id, on ? null : await lastDay(store, owner));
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

/** Your own drawing for a lesson, kept so it can be opened on another device. */
export async function saveDrawing(id: string, owner: string | null, method: string, data: Buffer, at: number): Promise<"ok" | "older" | "missing"> {
  const store = isUuid(id) && owner ? await getStore() : null, l = await store?.find(id);
  if (!store || !owner || !l || l.ownerId !== owner || !(await store.hasCode(owner))) return "missing";
  return (await store.putDrawing(id, method, data, at)) ? "ok" : "older";
}
export async function findDrawing(id: string, owner: string | null, method: string) {
  const store = isUuid(id) && owner ? await getStore() : null, l = await store?.find(id);
  return store && l && l.ownerId === owner ? store.drawing(id, method) : null;
}

/** A reviewer may see a picture only while it is, or was, offered for the gallery. */
export async function findReviewImage(id: string) {
  const store = isUuid(id) ? await getStore() : null, l = await store?.find(id);
  return store && l && (l.waiting || l.blocked || l.publishedAt) ? store.image(id) : null;
}
export async function decide(id: string, by: string, what: "approve" | "refuse" | "undo"): Promise<boolean> {
  const store = await getStore(), l = await store?.find(id);
  if (!store || !l) return false;
  if (what === "undo") { await store.expire(id, null); return store.requeue(id); }
  // Only what its owner offered can be decided on.
  if (what === "approve" ? !(await store.approve(id)) : !(l.waiting || l.publishedAt)) return false;
  if (what === "refuse") { await store.block(id); await store.expire(id, await lastDay(store, l.ownerId)); }
  await store.logDecision({ lessonId: id, by, approved: what === "approve", at: new Date() });
  return true;
}
