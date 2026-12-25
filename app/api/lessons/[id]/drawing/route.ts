import { gunzipSync, gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GRADES } from "@/lib/coach/pencil";
import { METHOD_IDS } from "@/lib/engine/method";
import { STEP_IDS } from "@/lib/engine/types";
import { allow, getOwner, sameOrigin, visitorKey } from "@/lib/guard";
import { findDrawing, saveDrawing } from "@/lib/lessons";

type Ctx = { params: Promise<{ id: string }> };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const Method = z.enum(METHOD_IDS), score = z.number().min(0).max(100);
const Drawing = z.object({
  at: z.number().int().positive(), step: z.number().int().min(0).max(20), part: z.number().int().min(0).max(200).optional(),
  scores: z.partialRecord(z.enum(STEP_IDS), score),
  ink: z.array(z.object({ step: z.enum(STEP_IDS), pts: z.array(z.number().min(-2000).max(3000)).min(3).max(60_000), soft: z.literal(true).optional(), grade: z.enum(GRADES).optional() })).max(20_000),
});
const MAX = 3_000_000, MAX_PACKED = 600_000;

export async function GET(req: Request, { params }: Ctx) {
  const m = Method.safeParse(new URL(req.url).searchParams.get("method"));
  if (!m.success) return fail(400, "That request was not understood.");
  const d = await findDrawing((await params).id, await getOwner(), m.data);
  return d ? new Response(new Uint8Array(gunzipSync(d.data)), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }) : new Response(null, { status: 204 });
}

export async function PUT(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const m = Method.safeParse(new URL(req.url).searchParams.get("method"));
  if (!m.success) return fail(400, "That request was not understood.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return fail(413, "This drawing is too large to keep on your other devices. It is safe in this browser.");
  if (!(await allow(`draw:${visitorKey(req)}`, 4000))) return fail(429, "You have reached today's limit. Come back tomorrow.");
  const text = await req.text();
  if (text.length > MAX) return fail(413, "This drawing is too large to keep on your other devices. It is safe in this browser.");
  let body: z.infer<typeof Drawing>;
  try { body = Drawing.parse(JSON.parse(text)); } catch { return fail(400, "That request was not understood."); }
  // A clock that runs ahead must not block later drawings from other devices.
  const at = Math.min(body.at, Date.now()), packed = gzipSync(JSON.stringify({ ...body, at }));
  if (packed.length > MAX_PACKED) return fail(413, "This drawing is too large to keep on your other devices. It is safe in this browser.");
  const r = await saveDrawing((await params).id, await getOwner(), m.data, packed, at);
  return r === "missing" ? fail(404, "Lesson not found.") : NextResponse.json({ ok: true, stored: r === "ok" });
}
