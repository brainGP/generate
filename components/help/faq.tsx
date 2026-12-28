import Link from "next/link";
import { Icon } from "@/components/site/icon";
import { ENTRIES } from "@/lib/help/data";
import type { Lang, T } from "@/lib/i18n";

/** The most asked questions, answered in plain sentences on the home page. */
export function Faq({ lang, t }: { lang: Lang; t: T }) {
  return (
    <section className="faq" aria-labelledby="faq">
      <div className="faq-head">
        <h2 id="faq">{t("Questions and answers")}</h2>
        <Link className="plain" href="/help"><Icon name="help" size={16} />{t("All questions")}</Link>
      </div>
      <div className="faq-list">
        {ENTRIES.filter((e) => e.faq).map((e) => {
          const [q, a] = lang === "mn" ? e.mn : e.en;
          return <details key={e.id}><summary>{q}</summary><p>{a}</p></details>;
        })}
      </div>
    </section>
  );
}
