"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useInsert } from "@/components/insert/provider";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { DRILLS } from "@/lib/practice/drills";
import { critique } from "@/lib/engine/score";
import { METHOD_IDS, type Stage } from "@/lib/engine/method";
import type { Coaching, StepId } from "@/lib/engine/types";
import type { LessonView } from "@/lib/view";
import { exportDrawing, inkStrokes } from "./paint";
import { dropProgress, slot, type Progress } from "./storage";

export function Finished({ lesson, coaching, progress, stages, onStep, onRestart, onMethod }: {
  lesson: LessonView; coaching: Coaching; progress: Progress; stages: Stage[]; onMethod: () => void; onStep: (n: number) => void; onRestart: () => void;
}) {
  const t = useT(), { geometry: geo, access, id } = lesson, { pick } = useInsert(), router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [message, setMessage] = useState<string | null>(null), [sure, setSure] = useState(false), [shared, setShared] = useState(access === "public" || access === "waiting");
  const steps = stages.map((s) => s.step), names = Object.fromEntries(stages.map((s) => [s.step, t(s.name)])) as Record<StepId, string>;
  const ink = progress.ink, drew = ink.some((i) => i.step !== "frame" && i.step !== "shapes");
  useEffect(() => { setUrl(exportDrawing(ink, geo.width, geo.height).toDataURL("image/png")); }, [ink, geo]);

  const scored = steps.filter((s) => progress.scores[s] !== undefined);
  const weak = [...scored].sort((a, b) => progress.scores[a]! - progress.scores[b]!)[0], best = [...scored].sort((a, b) => progress.scores[b]! - progress.scores[a]!)[0];
  const mean = scored.length ? Math.round(scored.reduce((n, s) => n + progress.scores[s]!, 0) / scored.length) : null;

  const remarks = useMemo(() => {
    const of = (...ids: StepId[]) => stages.filter((s) => ids.includes(s.step)).flatMap((s) => s.from).flatMap((s) => geo.strokes[s]), mine = (...ids: StepId[]) => inkStrokes(ink.filter((i) => ids.includes(i.step)));
    return critique({ contour: of("outline"), tone: of("shade", "accents") }, { contour: mine("outline"), tone: mine("shade", "accents") }, t);
  }, [geo, ink, stages, t]);

  const call = async (label: string, path: string, init: RequestInit) => {
    setBusy(label); setMessage(null);
    try {
      const r = await fetch(`/api/lessons/${id}${path}`, init), body = r.status === 204 ? {} : await r.json().catch(() => null);
      if (!r.ok) { setMessage(t(body?.error ?? "That did not work. Try again.")); return null; }
      return body;
    } catch { setMessage(t("No connection. Check your network and try again.")); return null; } finally { setBusy(null); }
  };
  const share = async () => {
    const r = await call("share", "", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public: !shared }) });
    if (r) { setShared(!shared); setMessage(shared ? t("It is private again.") : (r as { waiting?: boolean }).waiting ? t("Sent for approval. It appears in the public gallery once approved.") : t("Shared. It is now in the public gallery.")); router.refresh(); }
  };
  const remove = async () => {
    if (!sure) return setSure(true);
    if (await call("delete", "", { method: "DELETE" })) { for (const m of METHOD_IDS) dropProgress(slot(id, m)); router.push("/?view=yours"); router.refresh(); }
  };

  return (
    <main className="done">
      <div className="done-pair" style={{ "--r": geo.width / geo.height } as React.CSSProperties}>
        {/* eslint-disable @next/next/no-img-element */}
        <figure><img src={lesson.image} alt={coaching.title} /><figcaption className="label"><b>{t("Photo")}</b></figcaption></figure>
        <figure>{url && <img src={url} alt={t("Your drawing")} />}<figcaption className="label"><b>{drew ? t("Your drawing") : t("Nothing drawn on screen")}</b></figcaption></figure>
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <div className="review">
        <div>
          <div className="score-head">
            {mean !== null && <Ring value={mean} />}
            <h1 className="large" tabIndex={-1}>{mean === null ? t("You reached the end") : t("{n} out of 100", { n: mean })}</h1>
          </div>
          {scored.length ? (
            <ul className="scores">{steps.map((s) => <li key={s}><span>{names[s]}</span><span className="bar"><i style={{ width: `${progress.scores[s] ?? 0}%` }} /></span><span>{progress.scores[s] ?? "–"}</span></li>)}</ul>
          ) : <p className="read">{t("Use Check during a step to see how close your lines are to the photo. If you worked on real paper, hold it beside the screen and compare the frame first.")}</p>}
        </div>
        <div>
          {weak && best ? (
            <>
              <p className="large">{scored.length === 1 ? t("You have checked one step: {name}.", { name: names[weak] }) : progress.scores[weak] === progress.scores[best] ? t("Your steps are equally strong.") : t("Strongest: {best}. Work on this next: {weak}.", { best: names[best], weak: names[weak] })}</p>
              <ul className="fixes">{remarks.map((r) => <li key={r.title}><h2>{r.title}</h2><p className="read">{r.how}</p></li>)}</ul>
              <div className="fixes"><div><h2>{t("Exercise: {name}", { name: t(DRILLS[weak].name) })}</h2><p className="read">{t(DRILLS[weak].how)}</p></div></div>
              <p className="read">{mean! >= 75 ? t("You are ready for less help. Draw it again and choose Marks or Look above the paper.") : t("Draw it again with Trace, one part at a time, before you take the help away.")}</p>
              <div className="actions"><Link className="solid" href={`/practice?on=${weak}`}><Icon name="pencil" size={16} />{t("Practise this now")}</Link><button className="plain" onClick={() => onStep(steps.indexOf(weak))}><Icon name="back" size={16} />{t("Go back to this step")}</button></div>
            </>
          ) : <p className="large">{t("Draw it once more with Marks instead of Trace, then with Look. That is when it starts to stick.")}</p>}
          {message && <p className="alert" role="status">{message}</p>}
          <div className="toolbox">
          <div className="actions">
            {drew && url && <a className="plain" href={url} download={`${coaching.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-drawing.png`}><Icon name="download" size={16} />{t("Download drawing")}</a>}
            <button className="plain" onClick={onRestart}><Icon name="replay" size={16} />{t("Start again")}</button>
            <button className="plain" onClick={onMethod}><Icon name="method" size={16} />{t("Try another method")}</button>
            <button className="plain" onClick={() => pick()}><Icon name="upload" size={16} />{t("Insert another image")}</button>
          </div>
          {(access === "private" || access === "public" || access === "waiting") && (
            <div className="actions">
              <button className="plain" onClick={share} disabled={!!busy}><Icon name={shared ? "lock" : "share"} size={16} />{busy === "share" ? t("Sharing…") : shared ? t("Make it private") : t("Share in the public gallery")}</button>
              <button className="plain" data-danger={sure} onClick={remove} onBlur={() => setSure(false)} disabled={!!busy}><Icon name="trash" size={16} />{sure ? t("Delete for good?") : t("Delete lesson")}</button>
            </div>
          )}
          {access === "guest" && <div className="actions"><button className="plain" disabled={!!busy} onClick={async () => { if (await call("report", "/report", { method: "POST" })) setMessage(t("Thank you. The picture has been reported.")); }}>{t("Report this picture")}</button></div>}
          </div>
        </div>
      </div>
    </main>
  );
}

/** The overall score as a ring that fills to it. */
function Ring({ value }: { value: number }) {
  const r = 32, len = 2 * Math.PI * r;
  return (
    <span className="ring" aria-hidden="true">
      <svg viewBox="0 0 76 76"><circle cx="38" cy="38" r={r} /><circle cx="38" cy="38" r={r} strokeDasharray={len} strokeDashoffset={len * (1 - Math.min(100, Math.max(0, value)) / 100)} /></svg>
      <span>{value}</span>
    </span>
  );
}
