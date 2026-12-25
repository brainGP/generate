import { NextResponse } from "next/server";
import { z } from "zod";
import { createLesson, PictureError, typeOf } from "@/lib/create";
import { DETAILS, SCOPES, SHEET, type Detail, type Scope } from "@/lib/engine/types";
import { allow, ensureOwner, limit, sameOrigin, visitorKey } from "@/lib/guard";
import { countLessons, MAX_LESSONS, saveLesson } from "@/lib/lessons";
import type { CreateReply } from "@/lib/view";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 4_000_000; // Vercel rejects request bodies above 4.5 MB.
const unit = z.number().min(0).max(SHEET);
const Frame = z.object({ x: unit, y: unit, w: unit.min(20), h: unit.min(20) }).nullable();
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) return fail(413, "This image is larger than 4 MB. Use a smaller one.");

  let file: FormDataEntryValue | null, frame: z.infer<typeof Frame>, detail: Detail, scope: Scope;
  try {
    const form = await req.formData();
    file = form.get("image");
    frame = Frame.parse(JSON.parse(String(form.get("frame") ?? "null")));
    detail = z.enum(DETAILS).parse(form.get("detail") ?? "balanced");
    scope = z.enum(SCOPES).parse(form.get("scope") ?? "auto");
  } catch { return fail(400, "The upload was incomplete. Try again."); }
  if (!(file instanceof File) || !file.size) return fail(400, "No image was attached.");
  if (file.size > MAX_BYTES) return fail(413, "This image is larger than 4 MB. Use a smaller one.");

  try {
    const who = visitorKey(req);
    if (!(await allow(`lesson:${who}`, limit("LESSONS_PER_VISITOR_PER_DAY", 60)))) return fail(429, "You have reached today's limit. Come back tomorrow.");
    // Protects the database and the bill if many addresses are used at once.
    if (!(await allow("lesson:all", limit("LESSONS_PER_DAY", 1000)))) return fail(429, "Many lessons were made today, so this is closed until tomorrow.");
    const owner = await ensureOwner();
    if ((await countLessons(owner)) >= MAX_LESSONS) return fail(409, "Your lesson list is full. Delete one to make room.");
    const { lesson, image, sharing } = await createLesson(Buffer.from(await file.arrayBuffer()), { frame, detail, scope });
    const id = await saveLesson(owner, lesson, image, sharing);
    const body: CreateReply = id ? { id } : { draft: { ...lesson, id: "draft", image: `data:${typeOf(image)};base64,${image.toString("base64")}`, access: "draft" } };
    return NextResponse.json(body, { status: 201 });
  } catch (e) {
    if (e instanceof PictureError) return fail(422, e.message);
    console.error("[lessons] create failed", e);
    return fail(500, "The lesson could not be made. Try again in a moment.");
  }
}
