import { Gallery, type Tab } from "@/components/gallery/gallery";
import { Footer } from "@/components/site/footer";
import { getOwner } from "@/lib/guard";
import { listOwn, listPublic } from "@/lib/lessons";
import { sampleCards } from "@/lib/samples";

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view, tab: Tab = view === "yours" ? "yours" : "all";
  const quiet = (what: string) => (e: unknown) => { console.error(`[home] ${what}`, e); return []; };
  const [mine, shared] = await Promise.all([getOwner().then(listOwn).catch(quiet("own lessons")), listPublic().catch(quiet("public lessons"))]);
  const cards = { all: [...shared, ...sampleCards], yours: mine };
  return <><Gallery tab={tab} cards={cards[tab]} counts={{ all: cards.all.length, yours: cards.yours.length }} /><Footer /></>;
}
