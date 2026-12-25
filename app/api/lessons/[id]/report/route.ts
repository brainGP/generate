import { NextResponse } from "next/server";
import { allow, ensureOwner, sameOrigin, visitorKey } from "@/lib/guard";
import { reportLesson } from "@/lib/lessons";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "This request came from another site." }, { status: 403 });
  const { id } = await params, who = visitorKey(req);
  // One report per network per lesson per day: clearing cookies must not be enough to hide someone's work.
  if (!(await allow(`report:${who}`, 10)) || !(await allow(`report:${who}:${id.slice(0, 36)}`, 1)))
    return NextResponse.json({ error: "You have already reported this." }, { status: 429 });
  const ok = await reportLesson(id, await ensureOwner());
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Lesson not found." }, { status: 404 });
}
