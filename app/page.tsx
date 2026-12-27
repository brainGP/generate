import type { Metadata } from "next";
import { Keep } from "@/components/account/keep";
import { Gallery, type Tab } from "@/components/gallery/gallery";
import { Footer } from "@/components/site/footer";
import { getOwner } from "@/lib/guard";
import { accountState } from "@/lib/account";
import { keepDays, listOwn, listPublic } from "@/lib/lessons";
import { sampleCards } from "@/lib/samples";

// "?view=yours" is the same page with a different tab, so search engines get one address.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view, tab: Tab = view === "yours" ? "yours" : "all";
  const quiet = (what: string) => (e: unknown) => { console.error(`[home] ${what}`, e); return []; };
  const [mine, shared, account] = await Promise.all([getOwner().then(listOwn).catch(quiet("own lessons")), listPublic().catch(quiet("public lessons")), accountState().catch((e) => { console.error("[home] account", e); return null; })]);
  const cards = { all: [...shared, ...sampleCards], yours: mine };
  return <><Gallery tab={tab} hero={cards.all[0] ?? null} cards={cards[tab]} counts={{ all: cards.all.length, yours: cards.yours.length }} keep={account && <Keep hasCode={account.code} days={keepDays()} lessons={mine.length} />} /><Footer /></>;
}
