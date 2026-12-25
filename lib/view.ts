import type { Lesson, Stroke } from "./engine/types";

/** sample: built in. draft: lives in this tab only. private/waiting/public: saved, yours. guest: someone else's public lesson. */
export type Access = "sample" | "draft" | "private" | "waiting" | "public" | "guest";
export type LessonCard = { id: string; title: string; meta: string; width: number; height: number; image: string; strokes: Stroke[] };
export type LessonView = Lesson & { id: string; image: string; access: Access };
export type CreateReply = { id: string } | { draft: LessonView };
export type LookReply = { subject: { w: number; h: number; data: string } | null };
