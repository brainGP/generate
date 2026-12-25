import { NextResponse } from "next/server";
import { z } from "zod";
import { allow, getOwner, limit, sameOrigin, visitorKey } from "@/lib/guard";
import { deleteLesson, setPublic } from "@/lib/lessons";

type Ctx = { params: Promise<{ id: string }> };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function PATCH(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const body = z.object({ public: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "Send { public: true } or { public: false }.");
  const on = body.data.public;
  if (on && !(await allow(`share:${visitorKey(req)}`, limit("SHARES_PER_VISITOR_PER_DAY", 20)))) return fail(429, "Today's sharing limit is used up. Try again tomorrow.");
  const r = await setPublic((await params).id, await getOwner(), on);
  if (r === "missing") return fail(404, "Lesson not found.");
  if (r === "waiting") return NextResponse.json({ public: false, waiting: true });
  return r === "ok" ? NextResponse.json({ public: on }) : fail(422, r.refused);
}

export async function DELETE(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  return (await deleteLesson((await params).id, await getOwner())) ? new NextResponse(null, { status: 204 }) : fail(404, "Lesson not found.");
}
