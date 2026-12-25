import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewer, signIn, signOut } from "@/lib/admin";
import { allow, sameOrigin, visitorKey } from "@/lib/guard";
import { isUuid } from "@/lib/ids";
import { decide } from "@/lib/lessons";

const Body = z.union([z.object({ key: z.string().min(1).max(200) }), z.object({ leave: z.literal(true) }), z.object({ id: z.string().refine(isUuid), what: z.enum(["approve", "refuse", "undo"]) })]);
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Reviewer actions: sign in with a personal key, then approve or refuse shared pictures. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "That request was not understood.");
  if ("key" in body.data) {
    if (!(await allow(`admin:${visitorKey(req)}`, 10))) return fail(429, "Too many attempts. Try again tomorrow.");
    return (await signIn(body.data.key)) ? NextResponse.json({ ok: true }) : fail(401, "That key is not right.");
  }
  if ("leave" in body.data) { await signOut(); return NextResponse.json({ ok: true }); }
  const who = await reviewer();
  if (!who) return fail(401, "Sign in again.");
  return (await decide(body.data.id, who, body.data.what)) ? NextResponse.json({ ok: true }) : fail(404, "Someone else has already decided on this, or its owner removed it.");
}
