import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Studio } from "@/components/studio/studio";
import { getOwner } from "@/lib/guard";
import { findLesson } from "@/lib/lessons";
import { getLang } from "@/lib/i18n/server";
import { findSample } from "@/lib/samples";

type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => findSample(id) ?? (await findLesson(id, await getOwner())));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await load((await params).id), { t } = await getLang();
  if (!l) return { title: t("Lesson not found"), robots: { index: false } };
  const title = t("How to draw: {title}", { title: t(l.coaching.title) });
  // Only lessons anyone may open get an address of their own in search results.
  return l.access === "sample" || l.access === "public" ? { title, alternates: { canonical: `/lesson/${l.id}` } } : { title, robots: { index: false } };
}
export default async function Page({ params }: Props) {
  const lesson = await load((await params).id);
  if (!lesson) notFound();
  return <Studio key={lesson.id} lesson={lesson} />;
}
