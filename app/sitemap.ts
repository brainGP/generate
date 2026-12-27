import type { MetadataRoute } from "next";
import { SAMPLE_IDS } from "@/lib/samples";
import { siteUrl } from "@/lib/site";

/** Public pages only. Private lessons are never listed, and shared ones are reached from the gallery. */
export default function sitemap(): MetadataRoute.Sitemap {
  const at = (path: string) => new URL(path, siteUrl()).href;
  return [
    { url: at("/"), changeFrequency: "daily", priority: 1 },
    { url: at("/practice"), changeFrequency: "monthly", priority: 0.7 },
    ...SAMPLE_IDS.map((id) => ({ url: at(`/lesson/${id}`), changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: at("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];
}
