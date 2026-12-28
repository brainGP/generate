import type { MetadataRoute } from "next";
import { listExamples } from "@/lib/lessons";
import { SAMPLE_IDS } from "@/lib/samples";
import { siteUrl } from "@/lib/site";

// Made again at most once an hour, so new example lessons appear without a new deployment.
export const revalidate = 3600;

/** Public pages, the built-in lessons and the example lessons. Private and visitor lessons are never listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const at = (path: string) => new URL(path, siteUrl()).href;
  const examples = await listExamples().catch((e) => { console.error("[sitemap] examples", e instanceof Error ? e.message : e); return []; });
  return [
    { url: at("/"), changeFrequency: "daily", priority: 1 },
    { url: at("/practice"), changeFrequency: "monthly", priority: 0.7 },
    { url: at("/help"), changeFrequency: "monthly", priority: 0.7 },
    ...SAMPLE_IDS.map((id) => ({ url: at(`/lesson/${id}`), changeFrequency: "monthly" as const, priority: 0.6, images: [at(`/samples/${id}.webp`)] })),
    ...examples.map((e) => ({ url: at(`/lesson/${e.id}`), lastModified: e.createdAt, changeFrequency: "yearly" as const, priority: 0.5, images: [at(`/api/lessons/${e.id}/image`)] })),
    { url: at("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];
}
