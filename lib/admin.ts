import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "contour_admin";
/** A short key could be guessed from many addresses, so it does not count as one. */
const key = () => { const k = process.env.ADMIN_KEY?.trim(); return k && k.length >= 16 ? k : null; };
export const hasReviewer = () => key() !== null;
const stamp = (k: string) => createHmac("sha256", k).update("contour-admin-v1").digest("hex");
const same = (a: string, b: string) => { const x = createHmac("sha256", "cmp").update(a).digest(), y = createHmac("sha256", "cmp").update(b).digest(); return timingSafeEqual(x, y); };

/** On the public site a person always approves shared pictures. Without a valid ADMIN_KEY they simply wait. */
export const manualReview = () => hasReviewer() || Boolean(process.env.VERCEL || process.env.ADMIN_KEY);

export async function isAdmin(): Promise<boolean> {
  const k = key(), c = (await cookies()).get(COOKIE)?.value;
  return Boolean(k && c && same(c, stamp(k)));
}
export async function signIn(given: string): Promise<boolean> {
  const k = key();
  if (!k || !same(given, k)) return false;
  (await cookies()).set(COOKIE, stamp(k), { httpOnly: true, sameSite: "strict", secure: Boolean(process.env.VERCEL), path: "/", maxAge: 60 * 60 * 12 });
  return true;
}
