import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/site/footer";
import { JsonLd } from "@/components/site/json-ld";
import { ENTRIES, TOPICS, type TopicId } from "@/lib/help/data";
import { getLang } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site";
import { helpData } from "@/lib/structured";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return { title: t("Help"), description: t("Answers about Contour, the three ways to learn, pencils, drawing tips, practice and privacy."), alternates: { canonical: "/help" } };
}

/** Every help answer as plain text, grouped by topic. The helper chat answers from the same entries. */
export default async function Help() {
  const { t, lang } = await getLang(), topics = Object.keys(TOPICS) as TopicId[], name = (id: TopicId) => TOPICS[id][lang === "mn" ? 1 : 0];
  return (
    <>
      <main className="legal help">
        <h1 className="display">{t("Help")}</h1>
        <p className="lede">{t("Answers about Contour, the three ways to learn, pencils, drawing tips, practice and privacy.")} {t("The helper button at the bottom of the page answers from the same list.")}</p>
        <nav aria-label={t("Topics")} className="help-topics">{topics.map((id) => <a key={id} href={`#${id}`}>{name(id)}</a>)}</nav>
        <div id="questions">
          {topics.map((id) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{name(id)}</h2>
              {ENTRIES.filter((e) => e.topic === id).map((e) => {
                const [q, a] = lang === "mn" ? e.mn : e.en;
                return (
                  <article key={e.id} id={e.id}>
                    <h3>{q}</h3>
                    <p>{a}{e.href && <> <Link href={e.href}>{t("Open")}</Link></>}</p>
                  </article>
                );
              })}
            </section>
          ))}
        </div>
      </main>
      <Footer />
      <JsonLd data={helpData(lang, siteUrl(), t("Help"))} />
    </>
  );
}
