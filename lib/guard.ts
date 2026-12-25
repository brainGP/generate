import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { isUuid } from "./ids";
import { getStore } from "./store";
import { mongoUrl } from "./store/url";

const COOKIE = "contour_owner";

export async function getOwner(): Promise<string | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  return isUuid(v) ? v : null;
}

export async function ensureOwner(): Promise<string> {
  const id = (await getOwner()) ?? crypto.randomUUID();
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && Boolean(process.env.VERCEL), path: "/", maxAge: 60 * 60 * 24 * 365 });
  return id;
}

/** Rejects writes sent from another website. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try { return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")); } catch { return false; }
}

const memory = new Map<string, number>();

/** Counts one use against a daily limit. Returns false when the limit is already used up. */
export async function allow(key: string, limit: number): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10), store = await getStore();
  if (store) return (await store.hit(key, day)) <= limit;
  // No database: a per-instance counter is the best available.
  const k = `${day}:${key}`, n = (memory.get(k) ?? 0) + 1;
  if (memory.size > 5000) memory.clear();
  memory.set(k, n);
  return n <= limit;
}

/** A daily, one-way visitor key, so addresses are never stored. */
export function visitorKey(req: Request): string {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const salt = process.env.RATE_SALT || mongoUrl() || "contour";
  return createHash("sha256").update(`${salt}:${new Date().toISOString().slice(0, 10)}:${ip}`).digest("hex").slice(0, 32);
}

export const limit = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && process.env[name] !== undefined && process.env[name] !== "" ? n : fallback;
};
