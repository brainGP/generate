import type { Metadata } from "next";
import { ReviewDesk, SignIn } from "@/components/review/review-desk";
import { isAdmin, hasReviewer } from "@/lib/admin";
import { getStore } from "@/lib/store";
import { notFound } from "next/navigation";

// Depends on the running server's settings, so it must never be prepared at build time.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review", robots: { index: false } };

export default async function Page() {
  if (!hasReviewer()) notFound();
  if (!(await isAdmin())) return <SignIn />;
  const rows = (await (await getStore())?.listWaiting(60)) ?? [];
  return <ReviewDesk items={rows.map((r) => ({ id: r.id, reports: r.reports, ratio: r.width / r.height }))} />;
}
