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
  return { title: l ? t("How to draw: {title}", { title: t(l.coaching.title) }) : t("Lesson not found"), robots: l && (l.access === "sample" || l.access === "public") ? undefined : { index: false } };
}
export default async function Page({ params }: Props) {
  const lesson = await load((await params).id);
  if (!lesson) notFound();
  return <Studio key={lesson.id} lesson={lesson} />;
}
