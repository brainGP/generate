"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useInsert } from "@/components/insert/provider";
import { critique } from "@/lib/engine/score";
import { METHOD_IDS, type Stage } from "@/lib/engine/method";
import type { StepId } from "@/lib/engine/types";
import type { LessonView } from "@/lib/view";
import { exportDrawing, inkStrokes } from "./paint";
import { dropProgress, slot, type Progress } from "./storage";

const PRACTICE: Record<StepId, { title: string; how: string }> = {
  frame: { title: "Practise measuring", how: "Pick three objects on your desk. For each, guess width against height, then measure it with your pencil held at arm's length." },
  shapes: { title: "Practise blocking in", how: "Draw one object five times with no more than eight straight lines. Take one minute each time." },
  outline: { title: "Practise slow contours", how: "Follow an edge with your eyes and let your hand move at the same speed. Look at the object more than the paper." },
  forms: { title: "Practise inner edges", how: "Before each inner line, name the outline point where it starts and the one where it ends." },
  details: { title: "Practise restraint", how: "Choose the ten marks that matter most and leave out the rest. Then compare it with the photo from two metres away." },
  shade: { title: "Practise even tone", how: "Fill small squares with parallel strokes until each is the same grey from edge to edge." },
  accents: { title: "Practise contrast", how: "Draw a strip of five boxes from white to your darkest dark. Use the last one only once in your next drawing." },
};

export function Finished({ lesson, progress, stages, onStep, onRestart, onMethod }: {
  lesson: LessonView; progress: Progress; stages: Stage[]; onMethod: () => void; onStep: (n: number) => void; onRestart: () => void;
}) {
  const { geometry: geo, coaching, access, id } = lesson, { pick } = useInsert(), router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [message, setMessage] = useState<string | null>(null), [sure, setSure] = useState(false), [shared, setShared] = useState(access === "public" || access === "waiting");
  const steps = stages.map((s) => s.step), names = Object.fromEntries(stages.map((s) => [s.step, s.name])) as Record<StepId, string>;
  const ink = progress.ink, drew = ink.some((i) => i.step !== "frame" && i.step !== "shapes");
  useEffect(() => { setUrl(exportDrawing(ink, geo.width, geo.height).toDataURL("image/png")); }, [ink, geo]);

  const scored = steps.filter((s) => progress.scores[s] !== undefined);
  const weak = [...scored].sort((a, b) => progress.scores[a]! - progress.scores[b]!)[0], best = [...scored].sort((a, b) => progress.scores[b]! - progress.scores[a]!)[0];
  const mean = scored.length ? Math.round(scored.reduce((n, s) => n + progress.scores[s]!, 0) / scored.length) : null;

  const remarks = useMemo(() => {
    const of = (...ids: StepId[]) => stages.filter((s) => ids.includes(s.step)).flatMap((s) => s.from).flatMap((s) => geo.strokes[s]), mine = (...ids: StepId[]) => inkStrokes(ink.filter((i) => ids.includes(i.step)));
    return critique({ contour: of("outline"), tone: of("shade", "accents") }, { contour: mine("outline"), tone: mine("shade", "accents") });
  }, [geo, ink, stages]);

  const call = async (label: string, path: string, init: RequestInit) => {
    setBusy(label); setMessage(null);
    try {
      const r = await fetch(`/api/lessons/${id}${path}`, init), body = r.status === 204 ? {} : await r.json().catch(() => null);
      if (!r.ok) { setMessage(body?.error ?? "That did not work. Try again."); return null; }
      return body;
    } catch { setMessage("No connection. Check your network and try again."); return null; } finally { setBusy(null); }
  };
  const share = async () => {
    const r = await call("share", "", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public: !shared }) });
    if (r) { setShared(!shared); setMessage(shared ? "It is private again." : (r as { waiting?: boolean }).waiting ? "Sent for approval. It appears in the public gallery once approved." : "Shared. It is now in the public gallery."); router.refresh(); }
  };
  const remove = async () => {
    if (!sure) return setSure(true);
    if (await call("delete", "", { method: "DELETE" })) { for (const m of METHOD_IDS) dropProgress(slot(id, m)); router.push("/?view=yours"); router.refresh(); }
  };

  return (
    <main className="done">
      <div className="done-pair" style={{ "--r": geo.width / geo.height } as React.CSSProperties}>
        {/* eslint-disable @next/next/no-img-element */}
        <figure><img src={lesson.image} alt={coaching.title} /><figcaption className="label"><b>Photo</b></figcaption></figure>
        <figure>{url && <img src={url} alt="Your drawing" />}<figcaption className="label"><b>{drew ? "Your drawing" : "Nothing drawn on screen"}</b></figcaption></figure>
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <div className="review">
        <div>
          <h1 className="large" tabIndex={-1}>{mean === null ? "You reached the end" : `${mean} out of 100`}</h1>
          {scored.length ? (
            <ul className="scores">{steps.map((s) => <li key={s}><span>{names[s]}</span><span className="bar"><i style={{ width: `${progress.scores[s] ?? 0}%` }} /></span><span>{progress.scores[s] ?? "–"}</span></li>)}</ul>
          ) : <p className="read">Use Check during a step to see how close your lines are to the photo. If you worked on real paper, hold it beside the screen and compare the frame first.</p>}
        </div>
        <div>
          {weak && best ? (
            <>
              <p className="large">{scored.length === 1 ? `You have checked one step: ${names[weak].toLowerCase()}.` : progress.scores[weak] === progress.scores[best] ? "Your steps are equally strong." : `Your ${names[best].toLowerCase()} is strongest. Work on ${names[weak].toLowerCase()} next.`}</p>
              <ul className="fixes">{remarks.map((r) => <li key={r.title}><h2>{r.title}</h2><p className="read">{r.how}</p></li>)}</ul>
              <div className="fixes"><div><h2>{PRACTICE[weak].title}</h2><p className="read">{PRACTICE[weak].how}</p></div></div>
              <p className="read">{mean! >= 75 ? "You are ready for less help. Draw it again and choose Marks or Look above the paper." : "Draw it again with Trace, one part at a time, before you take the help away."}</p>
              <div className="actions"><button className="plain" onClick={() => onStep(steps.indexOf(weak))}>Go back to {names[weak].toLowerCase()}</button></div>
            </>
          ) : <p className="large">Draw it once more with Marks instead of Trace, then with Look. That is when it starts to stick.</p>}
          {message && <p className="alert" role="status">{message}</p>}
          <div className="actions">
            {drew && url && <a className="plain" href={url} download={`${coaching.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-drawing.png`}>Download drawing</a>}
            <button className="plain" onClick={onRestart}>Start again</button>
            <button className="plain" onClick={onMethod}>Try another method</button>
            <button className="plain" onClick={() => pick()}>Insert another image</button>
          </div>
          {(access === "private" || access === "public" || access === "waiting") && (
            <div className="actions">
              <button className="plain" onClick={share} disabled={!!busy}>{busy === "share" ? "Sharing…" : shared ? "Make it private" : "Share in the public gallery"}</button>
              <button className="plain" onClick={remove} onBlur={() => setSure(false)} disabled={!!busy}>{sure ? "Delete for good?" : "Delete lesson"}</button>
            </div>
          )}
          {access === "guest" && <div className="actions"><button className="plain" disabled={!!busy} onClick={async () => { if (await call("report", "/report", { method: "POST" })) setMessage("Thank you. The picture has been reported."); }}>Report this picture</button></div>}
        </div>
      </div>
    </main>
  );
}
