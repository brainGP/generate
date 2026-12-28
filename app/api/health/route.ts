import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);

/**
 * For uptime monitors: 200 when the site can save lessons, 503 when its database cannot be reached.
 * It says nothing about settings or data, so it is safe to leave public.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const store = await within(getStore(), 6_000);
    if (!store) return NextResponse.json({ ok: true, database: "none" }, { headers });
    await within(store.ping(), 4_000);
    return NextResponse.json({ ok: true, database: "connected" }, { headers });
  } catch (e) {
    console.error("[health] database unreachable", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, database: "unreachable" }, { status: 503, headers });
  }
}
