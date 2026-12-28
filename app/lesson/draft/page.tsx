"use client";
import { useEffect, useState } from "react";
import { useInsert } from "@/components/insert/provider";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { loadDraft } from "@/components/studio/storage";
import { Studio, StudioSkeleton } from "@/components/studio/studio";
import type { LessonView } from "@/lib/view";

/** Used when the site has no database: the lesson lives in this tab. */
export default function Draft() {
  const t = useT(), [lesson, setLesson] = useState<LessonView | null | undefined>(undefined), { pick } = useInsert();
  useEffect(() => setLesson(loadDraft()), []);
  if (lesson === undefined) return <StudioSkeleton />;
  if (lesson) return <Studio lesson={lesson} />;
  return (
    <main className="state">
      <span><Icon name="image" size={28} /></span>
      <h1 className="large">{t("This lesson has closed")}</h1>
      <p className="read">{t("It was only kept in its own tab. Insert the picture again to make a new one.")}</p>
      <button className="solid" onClick={() => pick()}><Icon name="upload" />{t("Insert image")}</button>
    </main>
  );
}
