"use client";
import { useRef } from "react";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { METHODS } from "@/lib/coach/method";
import { METHOD_IDS, gridLines, stageParts, STAGES, type MethodId } from "@/lib/engine/method";
import type { Geometry } from "@/lib/engine/types";
import { begin, drawing, guide } from "./paint";
import { useRepaint } from "./paper";

/** Shows this very picture part-way through each method, so the choice needs no jargon. */
export function MethodPicker({ geometry, suggested, onPick }: { geometry: Geometry; suggested: MethodId; onPick: (m: MethodId) => void }) {
  const t = useT();
  return (
    <main className="methods">
      <header>
        <h1 tabIndex={-1}>{t("How do you want to learn it?")}</h1>
        <p className="read quiet">{t("Each way is shown on your own picture. You can switch at any time.")}</p>
      </header>
      <div className="method-row">
        {METHOD_IDS.map((m) => (
          <button key={m} className="method" data-suggested={m === suggested} onClick={() => onPick(m)} style={{ "--r": geometry.width / geometry.height } as React.CSSProperties}>
            <span className="method-view"><Halfway geometry={geometry} method={m} />{m === suggested && <span className="label"><b>{t("Suggested for this picture")}</b></span>}</span>
            <span className="large">{t(METHODS[m].name)}</span>
            <span className="read">{t(METHODS[m].line)}</span>
            <span className="read quiet">{t(METHODS[m].best)}</span>
            <span className="method-go">{t("Start with this")}<Icon name="next" size={16} /></span>
          </button>
        ))}
      </div>
    </main>
  );
}

function Halfway({ geometry: geo, method }: { geometry: Geometry; method: MethodId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useRepaint(ref, () => {
    const { g, k } = begin(ref.current!, geo.width), u = 1 / k, ink = "#1d1717";
    if (method === "lines") { guide(g, geo.strokes.shapes, "rgb(29 23 23 / 0.35)", 1.1 * u); guide(g, geo.strokes.outline, ink, 1.8 * u); }
    else if (method === "grid") {
      guide(g, gridLines(geo.width, geo.height), "rgb(29 23 23 / 0.3)", u);
      const parts = stageParts(geo, STAGES.grid[1], "grid");
      for (const p of parts.slice(0, Math.ceil(parts.length * 0.55))) guide(g, p.strokes, ink, 1.3 * u);
    } else drawing(g, geo, ["shade", "accents"], 1.4 * u);
  });
  return <canvas ref={ref} aria-hidden="true" />;
}
