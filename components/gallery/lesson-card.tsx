"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/site/lang";
import type { LessonCard as Card } from "@/lib/view";

const toPath = (s: number[]) => { let d = `M${s[0]} ${s[1]}`; for (let i = 2; i < s.length; i += 2) d += `L${s[i]} ${s[i + 1]}`; return d; };

/** A photograph that redraws itself as its own line work on hover or focus; `lead` does it once on arrival, `loop` keeps doing it. */
export function LessonCard({ card, lead = false, loop = false }: { card: Card; lead?: boolean; loop?: boolean }) {
  const t = useT(), [, level, minutes] = /^(?:(\w+), )?(\d+) min$/.exec(card.meta) ?? [], meta = minutes ? `${level ? `${t(level)}, ` : ""}${t("{n} min", { n: minutes })}` : card.meta;
  const [drawn, setDrawn] = useState(false), touched = useRef(false);
  useEffect(() => {
    if (!lead || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Drawn for a few seconds, then the photo again. A pointer on the card takes over and stops the loop.
    let wait = 0;
    const draw = (v: boolean, after: number) => { wait = window.setTimeout(() => { if (touched.current) return; setDrawn(v); if (v) draw(false, 5100); else if (loop) draw(true, 2600); }, after); };
    draw(true, 1100);
    return () => clearTimeout(wait);
  }, [lead, loop]);
  const show = (v: boolean) => (e: React.PointerEvent | React.FocusEvent) => {
    if ("pointerType" in e && e.pointerType !== "mouse") return;
    touched.current = true; setDrawn(v);
  };
  const len = card.strokes.map((s) => { let l = 0; for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return l; });
  const total = len.reduce((a, b) => a + b, 1), time = 3.2;
  let run = 0;
  return (
    <Link href={`/lesson/${card.id}`} className="card" data-drawn={drawn} style={{ "--r": card.width / card.height } as React.CSSProperties}
      onPointerEnter={show(true)} onPointerLeave={show(false)} onFocus={show(true)} onBlur={show(false)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.image} alt="" loading={lead ? "eager" : "lazy"} fetchPriority={lead ? "high" : "auto"} decoding="async" />
      <svg viewBox={`0 0 ${card.width} ${card.height}`} aria-hidden="true">
        {card.strokes.map((s, i) => {
          const t = (run / total) * time, d = Math.max(0.05, (len[i] / total) * time); run += len[i];
          return <path key={i} d={toPath(s)} pathLength={1} style={{ "--t": `${t.toFixed(3)}s`, "--d": `${d.toFixed(3)}s` } as React.CSSProperties} />;
        })}
      </svg>
      {card.example && <span className="tag">{t("Example")}</span>}
      <span className="label"><b>{t(card.title)}</b><span>{card.left ? t("Deleted in {n} days", { n: card.left }) : meta}</span></span>
    </Link>
  );
}
