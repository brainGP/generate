import { ENTRIES, type Entry } from "./help/data";
import type { Lang, T } from "./i18n";
import type { LessonView } from "./view";

/**
 * Schema.org data that tells search and answer engines what each page is. Only facts the page itself shows:
 * no ratings, reviews or numbers that are not on the page.
 */
const pick = (e: Entry, lang: Lang) => (lang === "mn" ? e.mn : e.en);
const faq = (entries: Entry[], lang: Lang, base: URL) => ({
  "@type": "FAQPage", "@id": new URL("/help#questions", base).href, inLanguage: lang,
  mainEntity: entries.map((e) => { const [q, a] = pick(e, lang); return { "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }; }),
});

export function homeData(t: T, lang: Lang, base: URL) {
  const site = new URL("/", base).href, about = t("Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow.");
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${site}#site`, url: site, name: "Contour", inLanguage: ["en", "mn"], description: about },
      {
        "@type": "WebApplication", "@id": `${site}#app`, name: "Contour", url: site, description: about,
        applicationCategory: "EducationalApplication", operatingSystem: "Any (web browser)", inLanguage: ["en", "mn"], isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: [t("Big to small"), t("Square by square"), t("Light and dark"), t("Practice")],
      },
      faq(ENTRIES.filter((e) => e.faq), lang, base),
    ],
  };
}

export function helpData(lang: Lang, base: URL, title: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      faq(ENTRIES, lang, base),
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Contour", item: new URL("/", base).href },
        { "@type": "ListItem", position: 2, name: title, item: new URL("/help", base).href },
      ] },
    ],
  };
}

/** A lesson is a how-to: its seven steps, each with the instruction shown on the page. */
export function lessonData(l: LessonView, t: T, lang: Lang, base: URL, title: string) {
  const url = new URL(`/lesson/${l.id}`, base).href, c = l.coaching;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo", "@id": `${url}#howto`, url, name: title, inLanguage: lang,
    image: new URL(l.image, base).href, totalTime: `PT${c.minutes}M`, educationalLevel: t(c.difficulty),
    tool: [{ "@type": "HowToTool", name: t("Pencil") }, { "@type": "HowToTool", name: t("Paper") }],
    step: Object.values(c.steps).map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.title, text: s.instruction, url: `${url}#step-${i + 1}` })),
    isPartOf: { "@id": `${new URL("/", base).href}#site` },
  };
}
