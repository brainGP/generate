/**
 * The site's public address, used for links that leave the page: sharing previews, the sitemap and robots.txt.
 * SITE_URL wins (set it once a custom domain is connected). On Vercel the production domain is used for the live
 * site and the deployment's own address for previews, so a preview never points search engines at itself as the real site.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): URL {
  const given = env.SITE_URL?.trim();
  if (given && /^https?:\/\/[^\s/]+/i.test(given)) {
    try { return new URL(given); } catch { /* fall through to the platform's address */ }
  }
  const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL : env.VERCEL_URL;
  return new URL(host ? `https://${host}` : "http://localhost:3000");
}

/** True only on the live site, so previews and local runs are kept out of search results. */
export const isLive = (env: Record<string, string | undefined> = process.env) =>
  env.VERCEL ? env.VERCEL_ENV === "production" : env.NODE_ENV === "production";
