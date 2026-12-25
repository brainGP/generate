"use client";
import Link from "next/link";
import { useInsert } from "@/components/insert/provider";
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

export function Gallery({ tab, counts, cards }: { tab: Tab; counts: Record<Tab, number>; cards: Card[] }) {
  const { pick } = useInsert();
  return (
    <main>
      <div className="intro">
        <h1><p>Insert any image.<br />Learn to draw exactly that.</p></h1>
        <nav className="track" aria-label="Gallery">
          {TABS.map((t) => <Link key={t.id} href={t.href} scroll={false} aria-current={t.id === tab ? "page" : undefined}>{t.name} <span className="quiet">{counts[t.id]}</span></Link>)}
        </nav>
        <p className="quiet">Drop or paste a picture<br />anywhere on this page</p>
      </div>
      {cards.length ? (
        <div className="rows">
          {layout(cards).map((row, i) => (
            <div className="row" key={row[0].id}>
              {row.map((c) => <div key={c.id} style={{ "--r": c.width / c.height } as React.CSSProperties}><LessonCard card={c} lead={i === 0 && row.length === 1 && tab === "all"} /></div>)}
              {row.length === 1 && row[0].width / row[0].height <= 1.55 && (
                <div style={{ "--r": row[0].width / row[0].height } as React.CSSProperties}>
                  <button className="slot" onClick={() => pick()}><span className="large">Yours could go here</span><span>Insert image</span></button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          <h2 className="large">You have no lessons yet</h2>
          <p className="read">Insert a picture and it will be kept here, private to this browser.</p>
          <button className="solid" onClick={() => pick()}>Insert image</button>
        </div>
      )}
    </main>
  );
}
