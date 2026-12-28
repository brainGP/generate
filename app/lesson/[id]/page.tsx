import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { JsonLd } from "@/components/site/json-ld";
import { Studio } from "@/components/studio/studio";
import { getOwner } from "@/lib/guard";
import { findLesson } from "@/lib/lessons";
import { getLang } from "@/lib/i18n/server";
import { findSample } from "@/lib/samples";
import { siteUrl } from "@/lib/site";
import { lessonData } from "@/lib/structured";
import type { LessonView } from "@/lib/view";

type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => findSample(id) ?? (await findLesson(id, await getOwner())));
/** Built-in and example lessons are Contour's own, so search engines and link previews may show them. Visitors' lessons never. */
const listed = (l: LessonView) => l.access === "sample" || Boolean(l.example);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await load((await params).id), { t } = await getLang();
  if (!l) return { title: t("Lesson not found"), robots: { index: false } };
  const title = t("How to draw: {title}", { title: t(l.coaching.title) });
  if (!listed(l)) return { title, robots: { index: false } };
  const description = t("A step-by-step drawing lesson: {level}, about {n} minutes, from the first frame to the last shadow.", { level: t(l.coaching.difficulty), n: l.coaching.minutes });
  const image = { url: l.image, alt: title };
  return {
    title, description, alternates: { canonical: `/lesson/${l.id}` },
    openGraph: { type: "article", siteName: "Contour", title, description, url: `/lesson/${l.id}`, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function Page({ params }: Props) {
  const lesson = await load((await params).id);
  if (!lesson) notFound();
  const { t, lang } = await getLang();
  return <>
    <Studio key={lesson.id} lesson={lesson} />
    {listed(lesson) && <JsonLd data={lessonData(lesson, t, lang, siteUrl(), t("How to draw: {title}", { title: t(lesson.coaching.title) }))} />}
  </>;
}
