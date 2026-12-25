"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/site/lang";
import type { Box, Geometry, StepId, Stroke } from "@/lib/engine/types";
import type { Grade, Grip } from "@/lib/coach/pencil";
import type { View } from "@/lib/engine/parts";
import { ALL, begin, drawing, grid as drawGrid, guide, mark, marks, SOFT, tones } from "./paint";
import type { Ink } from "./storage";

export type Help = "trace" | "marks" | "none";
type Props = {
  geometry: Geometry; step: StepId; grade: Grade; grip: Grip;
  /** Engine steps already behind this stage, and every line of the stage itself. */
  before: StepId[]; whole: Stroke[]; cell: Box | null;
  ink: Ink[]; progress: number; help: Help; showGrid: boolean; missed: Stroke[];
  /** Lines of the current part, the rest of this step, and the visible area. */
  now: Stroke[]; view: View; /** True while a line is being drawn. */ busy: React.RefObject<boolean>;
  tool: "pencil" | "eraser"; start: [number, number] | null; onInk: (i: Ink) => void; onErase: (hits: Set<Ink>) => void;
};

/** Repaints when `deps` change, or on every render without them, and whenever its box changes size. */
export function useRepaint(ref: React.RefObject<HTMLCanvasElement | null>, paint: () => void, deps?: React.DependencyList) {
  const latest = useRef(paint);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { latest.current = paint; paint(); }, deps);
  // Leaving the page also counts as a size change, and by then the canvas is already gone.
  useEffect(() => { const ro = new ResizeObserver(() => { if (ref.current) latest.current(); }); ro.observe(ref.current!); return () => ro.disconnect(); }, [ref]);
}

/** The drawing surface: guides below, pencil above, with a separate canvas for the live line. */
export function Paper(p: Props) {
  const t = useT();
  const { geometry: geo, step } = p, base = useRef<HTMLCanvasElement>(null), drawn = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  const live = useRef<number[] | null>(null), pen = useRef(0), id = useRef(-1), wiped = useRef(new Set<Ink>());

  useRepaint(base, () => {
    const { g, k } = begin(base.current!, geo.width, p.view), u = 1 / k;
    if (p.showGrid) drawGrid(g, geo.width, geo.height, "rgb(29 23 23 / 0.14)", u);
    if (p.help === "trace") {
      drawing(g, geo, p.before, u, 0.55);
      if (p.now.length < p.whole.length) guide(g, p.whole, "rgb(29 23 23 / 0.13)", u);
      guide(g, p.now, "#8b8888", 2.4 * u, p.progress);
    } else if (p.help === "marks") marks(g, p.now, "#8b8888", 2.6 * u);
    if (p.help !== "none" && p.start) { g.fillStyle = "#1d1717"; g.beginPath(); g.arc(p.start[0], p.start[1], 4.5 * u, 0, 7); g.fill(); }
    if (p.cell) { g.strokeStyle = "#1d1717"; g.lineWidth = 1.5 * u; g.strokeRect(p.cell.x, p.cell.y, p.cell.w, p.cell.h); }
    const tonal = step === "shade" || step === "accents";
    guide(g, p.missed, tonal ? "rgb(29 23 23 / 0.3)" : "rgb(29 23 23 / 0.2)", (tonal ? 2.5 : 9) * u);
  });
  // Finished ink has its own canvas, so replaying a guide or erasing never repaints the rest.
  const paintInk = () => {
    const { g, k } = begin(drawn.current!, geo.width, p.view);
    for (const i of p.ink) if (!wiped.current.has(i)) { g.globalAlpha = i.step === "frame" || i.step === "shapes" ? 0.4 : 1; mark(g, i, 1 / k); }
    g.globalAlpha = 1;
  };
  useRepaint(drawn, paintInk, [p.ink, p.view, geo]);

  const point = (e: PointerEvent | React.PointerEvent, r: DOMRect): [number, number, number] => [
    Math.round((p.view.x + ((e.clientX - r.left) / r.width) * (geo.width / p.view.z)) * 10) / 10, Math.round((p.view.y + ((e.clientY - r.top) / r.height) * (p.view.h ?? geo.height)) * 10) / 10,
    e.pointerType === "pen" ? Math.round(e.pressure * 100) / 100 : 0.45,
  ];
  const wipe = (x: number, y: number) => {
    for (const i of p.ink) if (!wiped.current.has(i)) for (let j = 0; j < i.pts.length; j += 3) {
      const a = Math.max(0, j - 3), dx = i.pts[j] - i.pts[a], dy = i.pts[j + 1] - i.pts[a + 1], L = dx * dx + dy * dy;
      const t = L ? Math.min(1, Math.max(0, ((x - i.pts[a]) * dx + (y - i.pts[a + 1]) * dy) / L)) : 0;
      if (Math.hypot(i.pts[a] + dx * t - x, i.pts[a + 1] + dy * t - y) < 14 / p.view.z + (i.soft ? SOFT : 0)) { wiped.current.add(i); break; }
    }
  };
  const touch = useRef(false);
  const drop = () => { id.current = -1; live.current = null; p.busy.current = false; begin(top.current!, geo.width, p.view); if (wiped.current.size) { wiped.current = new Set(); paintInk(); } };
  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    // The pen always wins: if a palm landed first, its mark is dropped.
    if (id.current >= 0) { if (e.pointerType !== "pen" || touch.current === false) return; drop(); }
    // Once a stylus has been used, ignore the resting palm.
    if (e.pointerType === "pen") pen.current = Date.now();
    else if (e.pointerType === "touch" && Date.now() - pen.current < 60_000 && pen.current) return;
    e.preventDefault();
    top.current!.setPointerCapture(e.pointerId); id.current = e.pointerId; touch.current = e.pointerType === "touch"; p.busy.current = true;
    const q = point(e, top.current!.getBoundingClientRect());
    live.current = q; wiped.current = new Set();
    if (p.tool === "eraser") wipe(q[0], q[1]);
  };
  const move = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current || !live.current) return;
    const gone = wiped.current.size, r = top.current!.getBoundingClientRect(), n = e.nativeEvent, list = n.getCoalescedEvents?.() ?? [];
    for (const c of list.length ? list : [n]) {
      const q = point(c, r), l = live.current;
      if (Math.hypot(q[0] - l[l.length - 3], q[1] - l[l.length - 2]) < 1.2 / p.view.z) continue;
      l.push(...q);
      if (p.tool === "eraser") wipe(q[0], q[1]);
    }
    const { g, k } = begin(top.current!, geo.width, p.view);
    if (p.tool === "pencil") mark(g, { step, pts: live.current, grade: p.grade, ...(p.grip === "side" && { soft: true as const }) }, 1 / k);
    else {
      const l = live.current;
      g.strokeStyle = "rgb(29 23 23 / 0.5)"; g.lineWidth = 1 / k; g.beginPath(); g.arc(l[l.length - 3], l[l.length - 2], 14 / p.view.z, 0, 7); g.stroke();
      if (wiped.current.size > gone) paintInk();
    }
  };
  const up = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return;
    const l = live.current; id.current = -1; live.current = null; p.busy.current = false;
    begin(top.current!, geo.width, p.view);
    if (!l) return;
    if (p.tool === "pencil") p.onInk({ step, pts: l, grade: p.grade, ...(p.grip === "side" && { soft: true as const }) });
    else { const hits = wiped.current; wiped.current = new Set(); p.onErase(hits); }
  };
  return (
    <>
      <canvas ref={base} aria-hidden="true" />
      <canvas ref={drawn} aria-hidden="true" />
      <canvas ref={top} className="surface" role="img" aria-label={t("Paper. Draw here with a mouse, finger or stylus.")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { if (e.pointerId === id.current) drop(); }} />
    </>
  );
}

/** Guide lines laid over the photo, cased in white so they read on any picture. */
export function Overlay({ geometry: geo, now, cell, view, progress, start, showGuide, showGrid, show, image }: Pick<Props, "geometry" | "now" | "cell" | "view" | "progress" | "start" | "showGrid"> & { showGuide: boolean; show: "photo" | "tones" | "result"; image: string }) {
  const ref = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (show !== "tones" || flat) return;
    const img = new Image(); let live = true;
    img.onload = () => { if (live) setFlat(tones(img)); };
    img.src = image;
    return () => { live = false; };
  }, [show, image, flat]);
  useRepaint(ref, () => {
    const { g, k } = begin(ref.current!, geo.width, view), u = 1 / k;
    if (show === "tones" && flat) g.drawImage(flat, 0, 0, geo.width, geo.height);
    if (show === "result") { g.fillStyle = "#fff"; g.fillRect(0, 0, geo.width, geo.height); drawing(g, geo, ALL, u); return; }
    if (showGrid) { drawGrid(g, geo.width, geo.height, "rgb(249 249 249 / 0.75)", 2.2 * u); drawGrid(g, geo.width, geo.height, "rgb(29 23 23 / 0.55)", 0.8 * u); }
    if (cell) { g.strokeStyle = "#f9f9f9"; g.lineWidth = 5 * u; g.strokeRect(cell.x, cell.y, cell.w, cell.h); g.strokeStyle = "#1d1717"; g.lineWidth = 2 * u; g.strokeRect(cell.x, cell.y, cell.w, cell.h); }
    if (showGuide) { guide(g, now, "rgb(249 249 249 / 0.95)", 4.6 * u, progress); guide(g, now, "#1d1717", 1.6 * u, progress);
      if (start) { g.fillStyle = "#f9f9f9"; g.beginPath(); g.arc(start[0], start[1], 7 * u, 0, 7); g.fill(); g.fillStyle = "#1d1717"; g.beginPath(); g.arc(start[0], start[1], 4.5 * u, 0, 7); g.fill(); } }
  });
  return <canvas ref={ref} aria-hidden="true" />;
}
