import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewDesk, SignIn } from "@/components/review/review-desk";
import { hasReviewer, reviewer } from "@/lib/admin";
import { getStore } from "@/lib/store";

// Depends on the running server's settings, so it must never be prepared at build time.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review", robots: { index: false } };

export default async function Page() {
  if (!hasReviewer()) notFound();
  const name = await reviewer();
  if (!name) return <SignIn />;
  const store = await getStore(), [rows, log] = store ? await Promise.all([store.listWaiting(60), store.decisions(12)]) : [[], []], open = new Set(rows.map((r) => r.id));
  return <ReviewDesk name={name} items={rows.map((r) => ({ id: r.id, reports: r.reports }))} log={log.filter((d) => !open.has(d.lessonId)).map((d) => ({ id: d.lessonId, by: d.by, approved: d.approved, at: d.at.toISOString().slice(0, 16).replace("T", " ") }))} />;
}
