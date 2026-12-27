"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/site/lang";

/** `at` names the control through its data-tour attribute; `pane` is the side that must be open on a phone. */
const STOPS: { at: string; pane: "photo" | "paper"; title: string; text: string }[] = [
  { at: "photo", pane: "photo", title: "Watch the line", text: "The dark lines show what to draw now. The dot is where your pencil starts. Press Replay to watch it again." },
  { at: "paper", pane: "paper", title: "Draw it here", text: "Use a finger, a stylus or a mouse. You can also draw on real paper and follow along." },
  { at: "help", pane: "paper", title: "Take the help away", text: "Trace shows the lines. Marks shows only the points. Look shows nothing, and that is the goal." },
  { at: "lead", pane: "paper", title: "The right pencil", text: "Each part says which pencil to use and how to hold it. It is already chosen for you above the paper." },
  { at: "check", pane: "paper", title: "Check, then go on", text: "Check compares your lines with the photo and says what to fix. Next takes you to the following part." },
];
const KEY = "contour:toured";
export const toured = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };

/** A short walk past the real controls. It never blocks them: you can draw or press anything while it is open. */
export function Tour({ onPane, onEnd }: { onPane: (p: "photo" | "paper") => void; onEnd: () => void }) {
  const t = useT(), [i, setI] = useState(0), [spot, setSpot] = useState<{ x: number; y: number; w: number; h: number } | null>(null), card = useRef<HTMLDivElement>(null), stop = STOPS[i], last = i === STOPS.length - 1;
  const end = useCallback(() => { try { localStorage.setItem(KEY, "1"); } catch { /* it will simply show again */ } onEnd(); }, [onEnd]);

  useEffect(() => { onPane(stop.pane); }, [stop, onPane]);
  useEffect(() => {
    const target = () => [...document.querySelectorAll<HTMLElement>(`[data-tour="${stop.at}"]`)].find((e) => e.offsetParent !== null);
    const measure = () => { const r = target()?.getBoundingClientRect(); setSpot(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null); };
    const first = requestAnimationFrame(() => { target()?.scrollIntoView({ block: "nearest" }); measure(); card.current?.querySelector<HTMLElement>(".solid")?.focus({ preventScroll: true }); });
    addEventListener("resize", measure); addEventListener("scroll", measure, { passive: true });
    return () => { cancelAnimationFrame(first); removeEventListener("resize", measure); removeEventListener("scroll", measure); };
  }, [stop]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "Escape") end(); }; addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, [end]);

  // Large areas hold the card inside; small controls get it above or below.
  const style: React.CSSProperties = {};
  if (spot) {
    const W = innerWidth, H = innerHeight, w = Math.min(320, W - 20), big = spot.h > 260;
    style.width = w; style.left = Math.min(W - w - 10, Math.max(10, big ? spot.x + 10 : spot.x + spot.w / 2 - w / 2));
    if (big) style.bottom = Math.max(10, H - spot.y - spot.h + 10); else if (spot.y > H / 2) style.bottom = H - spot.y + 10; else { style.top = spot.y + spot.h + 10; style.bottom = "auto"; }
  }
  return (
    <>
      {spot && <div className="tour-ring" aria-hidden="true" style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }} />}
      <div ref={card} className="tour" role="dialog" aria-label={t("How it works")} style={style} data-ready={!!spot}>
        <div aria-live="polite"><h2>{t(stop.title)}</h2><p className="read">{t(stop.text)}</p></div>
        <div className="actions"><span role="img" aria-label={t("{n} of {all}", { n: i + 1, all: STOPS.length })}>{STOPS.map((_, k) => <i key={k} data-on={k === i} />)}</span>
          {!last && <button className="plain" onClick={end}>{t("Skip")}</button>}
          <button className="solid" onClick={() => (last ? end() : setI(i + 1))}>{last ? t("Start drawing") : t("Next")}</button>
        </div>
      </div>
    </>
  );
}
