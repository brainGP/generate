import type { Metadata } from "next";
import { Keep } from "@/components/account/keep";
import { Faq } from "@/components/help/faq";
import { Gallery, type Tab } from "@/components/gallery/gallery";
import { Footer } from "@/components/site/footer";
import { JsonLd } from "@/components/site/json-ld";
import { getOwner } from "@/lib/guard";
import { accountState } from "@/lib/account";
import { keepDays, listOwn, listPublic, PAGE } from "@/lib/lessons";
import { getLang } from "@/lib/i18n/server";
import { sampleCards } from "@/lib/samples";
import { siteUrl } from "@/lib/site";
import { homeData } from "@/lib/structured";

// "?view=yours" is the same page with a different tab, so search engines get one address.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const { view, page } = await searchParams, tab: Tab = view === "yours" ? "yours" : "all", pages = Math.min(10, Math.max(1, Math.floor(Number(page)) || 1));
  const { t, lang } = await getLang();
  const quiet = (what: string) => (e: unknown) => { console.error(`[home] ${what}`, e); return []; };
  const [mine, shared, account] = await Promise.all([getOwner().then(listOwn).catch(quiet("own lessons")), listPublic(pages).catch(quiet("public lessons")), accountState().catch((e) => { console.error("[home] account", e); return null; })]);
  const cards = { all: [...shared, ...sampleCards], yours: mine }, more = tab === "all" && shared.length >= PAGE * pages && pages < 10 ? `/?page=${pages + 1}` : null;
  return <><Gallery tab={tab} hero={cards.all[0] ?? null} cards={cards[tab]} counts={{ all: cards.all.length, yours: cards.yours.length }} more={more} keep={account && <Keep hasCode={account.code} days={keepDays()} lessons={mine.length} />} /><Faq lang={lang} t={t} /><Footer /><JsonLd data={homeData(t, lang, siteUrl())} /></>;
}
