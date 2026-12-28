import type { MetadataRoute } from "next";
import { isLive, siteUrl } from "@/lib/site";

/** Previews and local runs ask search engines to stay away; the live site lists only public pages. */
export default function robots(): MetadataRoute.Robots {
  if (!isLive()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/review", "/new", "/lesson/draft"] },
    sitemap: new URL("/sitemap.xml", siteUrl()).href,
  };
}
