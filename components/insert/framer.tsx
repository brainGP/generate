"use client";
import { useT } from "@/components/site/lang";
import { useEffect, useRef, useState } from "react";
import type { Box, Geometry } from "@/lib/engine/types";

type Grab = { kind: string; x: number; y: number; from: Box };
const CORNERS = { nw: [0, 0], ne: [1, 0], sw: [0, 1], se: [1, 1] } as const;

/** Shows the picture with a movable, resizable frame. Coordinates are sheet units (long edge = 1000). */
export function Framer({ picture, frame, onFrame, lines, locked }: {
  picture: HTMLCanvasElement; frame: Box | null; onFrame: (b: Box | null) => void; lines: Geometry | null; locked: boolean;
}) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null), view = useRef<HTMLCanvasElement>(null), grab = useRef<Grab | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const long = Math.max(picture.width, picture.height), W = (picture.width / long) * 1000, H = (picture.height / long) * 1000;

  useEffect(() => {
    const parent = host.current!.parentElement!;
    const fit = () => {
      const k = Math.min((parent.clientWidth - 20) / W, (parent.clientHeight - 120) / H);
      setSize({ w: Math.floor(W * k), h: Math.floor(H * k) });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(parent); fit();
    return () => ro.disconnect();
  }, [W, H]);
  useEffect(() => {
    const c = view.current!;
    c.width = picture.width; c.height = picture.height;
    c.getContext("2d")!.drawImage(picture, 0, 0);
  }, [picture]);

  const at = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: Math.min(W, Math.max(0, ((e.clientX - r.left) / r.width) * W)), y: Math.min(H, Math.max(0, ((e.clientY - r.top) / r.height) * H)) };
  };
  const down = (e: React.PointerEvent) => {
    if (locked || lines || e.button) return;
    const p = at(e), kind = (e.target as HTMLElement).dataset.grab ?? "new";
    host.current!.setPointerCapture(e.pointerId);
    grab.current = { kind, ...p, from: frame ?? { ...p, w: 0, h: 0 } };
  };
  const move = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const p = at(e), f = g.from;
    if (g.kind === "move") return onFrame({ ...f, x: Math.min(W - f.w, Math.max(0, f.x + p.x - g.x)), y: Math.min(H - f.h, Math.max(0, f.y + p.y - g.y)) });
    const c = CORNERS[g.kind as keyof typeof CORNERS];
    const ax = c ? (c[0] ? f.x : f.x + f.w) : g.x, ay = c ? (c[1] ? f.y : f.y + f.h) : g.y;
    onFrame({ x: Math.min(ax, p.x), y: Math.min(ay, p.y), w: Math.abs(p.x - ax), h: Math.abs(p.y - ay) });
  };
  const up = () => { if (grab.current && frame && (frame.w < 40 || frame.h < 40)) onFrame(null); grab.current = null; };
  const pc = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div ref={host} className="framer" style={{ width: size.w, height: size.h }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <canvas ref={view} role="img" aria-label={t("Your picture")} />
      {lines && (
        <svg className="lines" viewBox={`0 0 ${lines.width} ${lines.height}`} role="img" aria-label={t("Preview of the lines you will draw")}>
          {(["outline", "forms", "details"] as const).flatMap((s) => lines.strokes[s].map((p, i) => <polyline key={s + i} points={p.join(" ")} />))}
        </svg>
      )}
      {frame && !lines && (
        <div className="frame" data-grab="move" style={{ left: pc(frame.x, W), top: pc(frame.y, H), width: pc(frame.w, W), height: pc(frame.h, H) }}>
          {Object.entries(CORNERS).map(([k, [x, y]]) => <i key={k} data-grab={k} style={{ left: `${x * 100}%`, top: `${y * 100}%`, cursor: k === "nw" || k === "se" ? "nwse-resize" : "nesw-resize" }} />)}
        </div>
      )}
    </div>
  );
}
