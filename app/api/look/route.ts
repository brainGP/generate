import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanPicture, PictureError } from "@/lib/create";
import { SHEET } from "@/lib/engine/types";
import { allow, limit, sameOrigin, visitorKey } from "@/lib/guard";
import type { LookReply } from "@/lib/view";
import { recognise } from "@/lib/vision/recognise";

export const maxDuration = 60;
const unit = z.number().min(0).max(SHEET);
const Frame = z.object({ x: unit, y: unit, w: unit.min(20), h: unit.min(20) }).nullable();
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Finds the main subject so the preview matches the finished lesson. Nothing is stored. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return fail(413, "This preview is too large.");
  if (!(await allow(`look:${visitorKey(req)}`, limit("LOOKS_PER_VISITOR_PER_DAY", 150))) || !(await allow("look:all", limit("LOOKS_PER_DAY", 5000)))) return fail(429, "You have reached today's limit.");
  try {
    const form = await req.formData(), file = form.get("image"), frame = Frame.parse(JSON.parse(String(form.get("frame") ?? "null")));
    if (!(file instanceof File) || file.size > 2_000_000) return fail(400, "No image was attached.");
    const { image } = await cleanPicture(Buffer.from(await file.arrayBuffer()));
    const r = await recognise(image, { frame, safety: false });
    const body: LookReply = {
      subject: r.subject && { w: r.subject.w, h: r.subject.h, data: Buffer.from(r.subject.data).toString("base64") },
    };
    return NextResponse.json(body);
  } catch (e) {
    if (e instanceof PictureError) return fail(422, e.message);
    if (e instanceof z.ZodError || e instanceof SyntaxError || e instanceof TypeError) return fail(400, "The upload was incomplete.");
    console.error("[look]", e);
    return fail(500, "The picture could not be read.");
  }
}
