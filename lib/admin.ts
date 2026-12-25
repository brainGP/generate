import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { reviewersFrom, type Reviewer } from "./reviewers";

const COOKIE = "contour_admin", HOURS = 12;
const all = () => reviewersFrom(process.env);
export const hasReviewer = () => all().length > 0;

const same = (a: string, b: string) => { const x = createHmac("sha256", "cmp").update(a).digest(), y = createHmac("sha256", "cmp").update(b).digest(); return timingSafeEqual(x, y); };
const seal = (r: Reviewer, until: number) => createHmac("sha256", r.key).update(`contour-admin-v2:${r.name}:${until}`).digest("hex");

/** On the public site a person always approves shared pictures. Without a valid key they simply wait. */
export const manualReview = () => hasReviewer() || Boolean(process.env.VERCEL || process.env.ADMIN_KEY || process.env.REVIEWERS);

/** The signed-in reviewer's name. Signed with that person's own key, so removing the key signs them out at once. */
export async function reviewer(): Promise<string | null> {
  const [until, seen] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!seen || !(Number(until) > Date.now())) return null;
  return all().find((r) => same(seen, seal(r, Number(until))))?.name ?? null;
}
export async function signIn(given: string): Promise<boolean> {
  const r = all().find((x) => same(given.trim(), x.key));
  if (!r) return false;
  const until = Date.now() + HOURS * 3_600_000;
  (await cookies()).set(COOKIE, `${until}.${seal(r, until)}`, { httpOnly: true, sameSite: "strict", secure: Boolean(process.env.VERCEL), path: "/", maxAge: HOURS * 3600 });
  return true;
}
export async function signOut() { (await cookies()).delete(COOKIE); }
