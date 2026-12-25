"use client";
import Link from "next/link";
import { useInsert } from "@/components/insert/provider";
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

export function Gallery({ tab, counts, cards, keep }: { tab: Tab; counts: Record<Tab, number>; cards: Card[]; /** Shown under your own lessons. */ keep?: React.ReactNode }) {
  const t = useT(), { pick } = useInsert();
  return (
    <main>
      <div className="intro">
        <h1><p>{t("Insert any image.")}<br />{t("Learn to draw exactly that.")}</p></h1>
        <nav className="track" aria-label={t("Gallery")}>
          {TABS.map((v) => <Link key={v.id} href={v.href} scroll={false} aria-current={v.id === tab ? "page" : undefined}>{t(v.name)} <span className="quiet">{counts[v.id]}</span></Link>)}
        </nav>
        <p className="quiet">{t("Drop or paste a picture")}<br />{t("anywhere on this page")}</p>
      </div>
      {cards.length ? (
        <div className="rows">
          {layout(cards).map((row, i) => (
            <div className="row" key={row[0].id}>
              {row.map((c) => <div key={c.id} style={{ "--r": c.width / c.height } as React.CSSProperties}><LessonCard card={c} lead={i === 0 && row.length === 1 && tab === "all"} /></div>)}
              {row.length === 1 && row[0].width / row[0].height <= 1.55 && (
                <div style={{ "--r": row[0].width / row[0].height } as React.CSSProperties}>
                  <button className="slot" onClick={() => pick()}><span className="large">{t("Yours could go here")}</span><span>{t("Insert image")}</span></button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          <h2 className="large">{t("You have no lessons yet")}</h2>
          <p className="read">{t("Insert a picture and it will be kept here, private to you.")}</p>
          <button className="solid" onClick={() => pick()}>{t("Insert image")}</button>
        </div>
      )}
      {tab === "yours" && keep}
    </main>
  );
}
