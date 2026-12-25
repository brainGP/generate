import { NextResponse } from "next/server";
import { z } from "zod";
import { leave, makeCode, useCode as enterCode } from "@/lib/account";
import { allow, sameOrigin, visitorKey } from "@/lib/guard";

const Body = z.union([z.object({ make: z.literal(true) }), z.object({ leave: z.literal(true) }), z.object({ code: z.string().min(1).max(60) })]);
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Private codes: make one, open lessons with one, or sign this browser out. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "That request was not understood.");
  const who = visitorKey(req);
  if ("make" in body.data) {
    if (!(await allow(`code:${who}`, 10))) return fail(429, "You have reached today's limit. Come back tomorrow.");
    const code = await makeCode();
    return code ? NextResponse.json({ code }, { headers: { "Cache-Control": "no-store" } }) : fail(503, "No database is connected.");
  }
  if ("leave" in body.data) return (await leave()) ? NextResponse.json({ ok: true }) : fail(409, "Make a code first, or these lessons could not be opened again.");
  if (!(await allow(`enter:${who}`, 20))) return fail(429, "Too many attempts. Try again tomorrow.");
  return (await enterCode(body.data.code)) ? NextResponse.json({ ok: true }) : fail(404, "That code is not right. Check each letter and try again.");
}
