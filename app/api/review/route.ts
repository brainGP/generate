import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin, signIn } from "@/lib/admin";
import { allow, sameOrigin, visitorKey } from "@/lib/guard";
import { isUuid } from "@/lib/ids";
import { getStore } from "@/lib/store";

const Body = z.union([z.object({ key: z.string().min(1).max(200) }), z.object({ id: z.string().refine(isUuid), approve: z.boolean() })]);
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Operator actions: sign in with ADMIN_KEY, then approve or refuse shared pictures. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "That request was not understood.");
  if ("key" in body.data) {
    if (!(await allow(`admin:${visitorKey(req)}`, 10))) return fail(429, "Too many attempts. Try again tomorrow.");
    return (await signIn(body.data.key)) ? NextResponse.json({ ok: true }) : fail(401, "That key is not right.");
  }
  if (!(await isAdmin())) return fail(401, "Sign in again.");
  const store = await getStore();
  if (!store) return fail(503, "No database is connected.");
  if (body.data.approve) return (await store.approve(body.data.id)) ? NextResponse.json({ ok: true }) : fail(404, "It is no longer waiting.");
  await store.block(body.data.id);
  return NextResponse.json({ ok: true });
}
