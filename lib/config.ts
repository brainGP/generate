import { reviewersFrom } from "./reviewers";
import { mongoUrl } from "./store/url";

/**
 * Settings that are missing or weak in a production deployment. Each line says what happens and how to fix it.
 * Logged once when the server starts, so a mistake shows in the logs instead of as a quiet failure.
 */
export function configProblems(env: Record<string, string | undefined> = process.env): string[] {
  const out: string[] = [], onVercel = Boolean(env.VERCEL), url = mongoUrl(env);
  const named = ["MONGODB_URI", "DATABASE_URL", "MONGODB_URL"].find((n) => env[n]?.trim());
  if (named && !url) out.push(`${named} is set but is not a MongoDB address (it must start with mongodb:// or mongodb+srv://). Lessons are not being saved.`);
  else if (!url && onVercel) out.push("No database is set (MONGODB_URI or DATABASE_URL). Lessons only live in the visitor's open tab and the gallery is empty.");
  if (env.ADMIN_KEY?.trim() && env.ADMIN_KEY.trim().length < 16) out.push("ADMIN_KEY is shorter than 16 characters, so it is ignored. Nobody can approve shared pictures.");
  else if (!reviewersFrom(env).length && onVercel) out.push("No ADMIN_KEY is set. Shared pictures wait for review, and nobody can approve them, so the public gallery stays empty.");
  if (url && !env.RATE_SALT?.trim()) out.push("RATE_SALT is not set. Visitor limits fall back to the database address as their secret. Set RATE_SALT to a long random value.");
  if (env.SITE_URL?.trim() && !/^https:\/\//i.test(env.SITE_URL.trim()) && env.VERCEL_ENV === "production") out.push("SITE_URL should start with https:// on the live site.");
  for (const name of ["LESSONS_PER_VISITOR_PER_DAY", "LOOKS_PER_VISITOR_PER_DAY", "SHARES_PER_VISITOR_PER_DAY", "LESSONS_PER_DAY", "LOOKS_PER_DAY", "KEEP_DAYS", "LOSSLESS_KB"]) {
    const v = env[name]?.trim();
    if (v && !(Number.isFinite(Number(v)) && Number(v) >= 0)) out.push(`${name} is "${v}", which is not a number. The default is used instead.`);
  }
  return out;
}
