import type { Lesson, Stroke } from "./engine/types";

/** sample: built in. draft: lives in this tab only. private/waiting/public: saved, yours. guest: someone else's public lesson. */
export type Access = "sample" | "draft" | "private" | "waiting" | "public" | "guest";
export type LessonCard = { id: string; title: string; meta: string; width: number; height: number; image: string; strokes: Stroke[]; /** Days until a private lesson is deleted, when that is soon. */ left?: number; /** Contour's own lesson, shown with an Example tag. */ example?: true };
export type LessonView = Lesson & { id: string; image: string; access: Access; /** Drawings are kept on the server too, because the owner has a private code. */ synced?: boolean; /** One of Contour's own example lessons. */ example?: true };
export type CreateReply = { id: string } | { draft: LessonView };
export type LookReply = { subject: { w: number; h: number; data: string } | null };
