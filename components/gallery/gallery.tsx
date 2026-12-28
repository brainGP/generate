"use client";
import Link from "next/link";
import { useInsert } from "@/components/insert/provider";
import { Icon, type IconName } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import type { LessonCard as Card } from "@/lib/view";
import { LessonCard } from "./lesson-card";

export type Tab = "all" | "yours";

/** Wide pictures take a full row, the rest pair up at equal height with their own proportions kept. */
function layout(cards: Card[]): Card[][] {
  const rows: Card[][] = [];
  let hold: Card | null = null;
  for (const c of cards) {
    if (c.width / c.height > 1.55) rows.push([c]);
    else if (hold) { rows.push([hold, c]); hold = null; }
    else hold = c;
  }
  if (hold) rows.push([hold]);
  return rows;
}

const TABS: { id: Tab; name: string; href: string }[] = [
  { id: "all", name: "All", href: "/" }, { id: "yours", name: "Yours", href: "/?view=yours" },
];

const HOW: { icon: IconName; title: string; text: string }[] = [
  { icon: "upload", title: "Insert a picture", text: "Choose, drop, paste or photograph it. Frame one part if you like." },
  { icon: "method", title: "Choose how to learn", text: "Big to small, square by square, or light and dark. Each one is shown on your own picture." },
  { icon: "pencil", title: "Draw it part by part", text: "Follow each line, check it against the photo, and let the help fade as you improve." },
];

export function Gallery({ tab, hero, counts, cards, keep, more }: {
  tab: Tab; /** Draws itself beside the headline. */ hero: Card | null; counts: Record<Tab, number>; cards: Card[]; /** Shown under your own lessons. */ keep?: React.ReactNode;
  /** Address of the next page of the gallery, when there is one. */ more?: string | null;
}) {
  const t = useT(), { pick } = useInsert(), shown = tab === "all" && hero ? cards.filter((c) => c.id !== hero.id) : cards;
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><Icon name="lock" size={15} />{t("Private by default. No account needed.")}</p>
          <h1 className="display">{t("Insert any image.")} <span className="marked">{t("Learn to draw exactly that.")}</span></h1>
          <p className="lede read">{t("Contour finds the lines that are already in your picture and teaches you to draw them in one of three ways: big to small, square by square, or light and dark.")}</p>
          <div className="actions">
            <button className="solid big" onClick={() => pick()}><Icon name="upload" />{t("Insert an image")}</button>
            <button className="plain big" onClick={() => pick(true)}><Icon name="camera" />{t("Take a photo")}</button>
          </div>
          <p className="hint"><Icon name="image" size={16} />{t("Drop or paste a picture")} {t("anywhere on this page")}</p>
        </div>
        {hero && <div className="hero-art" style={{ "--r": hero.width / hero.height } as React.CSSProperties}><LessonCard card={hero} lead loop /></div>}
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="vh">{t("How it works")}</h2>
        <ol className="how">
          {HOW.map((s) => <li key={s.title}><span><Icon name={s.icon} size={20} /></span><h3>{t(s.title)}</h3><p>{t(s.text)}</p></li>)}
        </ol>
      </section>

      <section aria-labelledby="gallery">
        <div className="gallery-head">
          <div>
            <h2 id="gallery">{t("Gallery")}</h2>
            <p className="quiet">{t("Start with a sample, or open one of your own.")}</p>
          </div>
          <nav className="track" aria-label={t("Gallery")}>
            {TABS.map((v) => <Link key={v.id} href={v.href} scroll={false} aria-current={v.id === tab ? "page" : undefined}>{t(v.name)} <span className="count">{counts[v.id]}</span></Link>)}
          </nav>
        </div>
        {shown.length ? (
          <div className="rows">
            {layout(shown).map((row) => (
              <div className="row" key={row[0].id}>
                {row.map((c) => <div key={c.id} style={{ "--r": c.width / c.height } as React.CSSProperties}><LessonCard card={c} /></div>)}
                {row.length === 1 && row[0].width / row[0].height <= 1.55 && (
                  <div style={{ "--r": row[0].width / row[0].height } as React.CSSProperties}>
                    <button className="slot" onClick={() => pick()}><span className="large">{t("Yours could go here")}</span><span><Icon name="upload" />{t("Insert image")}</span></button>
                  </div>
                )}
              </div>
            ))}
            {more && <p className="more"><Link className="plain big" href={more} scroll={false}><Icon name="image" />{t("Show more")}</Link></p>}
          </div>
        ) : tab === "yours" && (
          <div className="empty">
            <h3 className="large">{t("You have no lessons yet")}</h3>
            <p className="read quiet">{t("Insert a picture and it will be kept here, private to you.")}</p>
            <button className="solid" onClick={() => pick()}><Icon name="upload" />{t("Insert image")}</button>
          </div>
        )}
      </section>
      {tab === "yours" && keep}
    </main>
  );
}
