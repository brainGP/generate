"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/components/site/lang";
import { Choice } from "@/components/site/choice";
import { Icon } from "@/components/site/icon";
import { speak } from "@/lib/coach/basic";
import { copyFor, METHODS } from "@/lib/coach/method";
import { guidePart } from "@/lib/coach/part";
import { GRADES, pencilFor, type Grade, type Grip } from "@/lib/coach/pencil";
import { METHOD_IDS, stageParts, STAGES, suggest, type MethodId } from "@/lib/engine/method";
import { viewOf, WHOLE } from "@/lib/engine/parts";
import { scoreStep, type Score } from "@/lib/engine/score";
import type { LessonView } from "@/lib/view";
import { Finished } from "./finished";
import { MethodPicker } from "./method-picker";
import { inkStrokes } from "./paint";
import { pull, push } from "./sync";
import { Tour, toured } from "./tour";
import { Overlay, Paper, type Help } from "./paper";
import { dropProgress, loadMethod, loadProgress, saveMethod, saveProgress, slot, takeNotice, type Ink, type Progress } from "./storage";

const EMPTY: Progress = { step: 0, ink: [], scores: {} };

/** Asks for a method on the first visit, then opens the desk. */
export function Studio({ lesson }: { lesson: LessonView }) {
  const { id, geometry } = lesson, [method, setMethod] = useState<MethodId | null>(null), [ready, setReady] = useState(false), [moved, setMoved] = useState(false);
  // Changing screens starts at the top and tells screen readers where they are. A first page load does not move focus.
  useEffect(() => { if (moved) arrive(); }, [moved, method]);
  useEffect(() => { const m = loadMethod(id); setMethod(m && METHOD_IDS.includes(m) ? m : null); setReady(true); }, [id]);
  if (!ready) return <StudioSkeleton />;
  if (!method) return <MethodPicker geometry={geometry} suggested={suggest(geometry)} onPick={(m) => { saveMethod(id, m); setMethod(m); setMoved(true); }} />;
  return <Desk key={`${id}:${method}`} lesson={lesson} method={method} onMethod={() => { setMethod(null); setMoved(true); }} />;
}

/** Holds the shape of the desk while the lesson opens, so nothing jumps. */
export function StudioSkeleton() {
  const t = useT();
  return <main className="studio-skeleton" aria-busy="true" aria-label={t("Opening the lesson")}><div><div className="skeleton" /><div className="skeleton" /></div><div className="skeleton" /></main>;
}

/** Moves to the top and puts focus on the heading of a screen that has just replaced another. */
export function arrive() { scrollTo(0, 0); document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }); }

/** Help fades as you improve: follow the line, then only its points, then just look. */
export const HELP: { id: Help; name: string; title: string }[] = [{ id: "trace", name: "Trace", title: "Follow the lines" }, { id: "marks", name: "Marks", title: "Only starts, ends and turns" }, { id: "none", name: "Look", title: "No help on the paper" }];

function Desk({ lesson, method, onMethod }: { lesson: LessonView; method: MethodId; onMethod: () => void }) {
  const t = useT(), { geometry: geo } = lesson, coaching = useMemo(() => speak(lesson, lesson.access === "sample", t), [lesson, t]), id = slot(lesson.id, method), stages = STAGES[method], last = stages.length;
  const [state, setState] = useState<Progress>(() => { const p = loadProgress(id); return p ? { ...p, step: Math.min(last, Math.max(0, p.step)) } : EMPTY; });
  const mayPull = useRef(true), edit = useCallback((next: (s: Progress) => Progress) => { mayPull.current = false; setState((s) => ({ ...next(s), at: Date.now() })); }, []);
  const [past, setPast] = useState<Ink[][]>([]), part = state.part ?? 0;
  const [erasing, setErasing] = useState(false), [own, setOwn] = useState<{ grade?: Grade; grip?: Grip }>({});
  const [pane, setPane] = useState<"photo" | "paper">("photo"), [show, setShow] = useState<"photo" | "tones" | "result">("photo");
  const [zoom, setZoom] = useState<boolean | null>(null), [help, setHelp] = useState<Help>("trace"), [showGuide, setGuide] = useState(true), [showGrid, setGrid] = useState(method === "grid");
  const [progress, setProgress] = useState(1), [result, setResult] = useState<Score | null>(null), [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false), frame = useRef(0), done = state.step >= last, n = Math.min(state.step, last - 1), stage = stages[n], step = stage.step;

  const parts = useMemo(() => stageParts(geo, stage, method), [geo, stage, method]), at = Math.min(part, parts.length - 1), current = parts[at], more = at < parts.length - 1;
  const plan = useMemo(() => guidePart(current, step, geo, t), [current, step, geo, t]), now = plan.strokes;
  const whole = useMemo(() => parts.flatMap((p) => p.strokes), [parts]), before = useMemo(() => stages.slice(0, n).flatMap((s) => s.from), [stages, n]);
  const advice = useMemo(() => pencilFor(step, geo, current.box), [step, geo, current]), grade = own.grade ?? advice.grade, grip = own.grip ?? advice.grip;
  const copy = useMemo(() => copyFor(method, stage, geo, coaching, t), [method, stage, geo, coaching, t]);
  const zoomed = zoom ?? !!stage.cells, view = useMemo(() => (zoomed ? viewOf(current.box, geo.width, geo.height) : WHOLE), [zoomed, current, geo]);
  const cell = current.label ? current.box : null;

  useEffect(() => setNotice(takeNotice()), []);
  const was = useRef(done);
  useEffect(() => { if (was.current !== done) { was.current = done; arrive(); } }, [done]);
  // With a private code the drawing also lives on the server. The newer copy wins when a lesson is opened.
  const latest = useRef(state), sent = useRef(0);
  latest.current = state;
  const send = useCallback(async (leaving = false) => {
    const p = latest.current;
    if (!lesson.synced || !p.at || p.at <= sent.current) return;
    sent.current = p.at;
    const problem = await push(lesson.id, method, p, leaving);
    if (problem) { sent.current = 0; if (!leaving) setNotice(t(problem)); }
  }, [lesson.synced, lesson.id, method, t]);
  useEffect(() => {
    if (!lesson.synced) return;
    let live = true;
    pull(lesson.id, method).then((p) => {
      if (!live || !p) return;
      const here = latest.current.at ?? (latest.current.ink.length ? 1 : 0);
      if ((p.at ?? 0) > here && mayPull.current) { sent.current = p.at ?? 0; setState({ ...p, step: Math.min(last, p.step) }); setPast([]); } else if (here <= (p.at ?? 0)) sent.current = p.at ?? 0;
    });
    const hide = () => { if (document.visibilityState === "hidden") void send(true); };
    document.addEventListener("visibilitychange", hide);
    return () => { live = false; document.removeEventListener("visibilitychange", hide); void send(true); };
  }, [lesson.synced, lesson.id, method, last, send]);
  useEffect(() => { if (!lesson.synced || !state.at) return; const later = setTimeout(() => void send(), 4000); return () => clearTimeout(later); }, [state, lesson.synced, send]);

  useEffect(() => { if (!saveProgress(id, state)) setNotice(t("This browser has no room left, so new lines are not being saved. Finish and download this drawing, or clear an older one with Start again.")); }, [id, state, t]);

  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setProgress(1);
    const time = Math.min(5200, 1100 + now.length * 45), t0 = performance.now();
    const tick = (t: number) => { const v = Math.min(1, Math.max(0, (t - t0) / time)); setProgress(v); if (v < 1) frame.current = requestAnimationFrame(tick); };
    frame.current = requestAnimationFrame(tick);
  }, [now]);
  useEffect(() => { setResult(null); if (!done) play(); return () => cancelAnimationFrame(frame.current); }, [done, play]);

  const go = useCallback((i: number) => {
    const to = Math.min(last, Math.max(0, i));
    edit((s) => ({ ...s, step: to, part: 0 })); setOwn({}); setErasing(false); setZoom(null); setPane("photo"); setNotice(null);
    setShow(method === "tone" && (stages[to]?.step === "shade" || stages[to]?.step === "accents") ? "tones" : "photo");
  }, [last, method, stages]);
  const goPart = useCallback((i: number) => { edit((s) => ({ ...s, part: i })); setOwn({}); setErasing(false); setNotice(null); }, []);
  const next = useCallback(() => (more ? goPart(at + 1) : go(state.step + 1)), [more, at, goPart, go, state.step]);
  const back = useCallback(() => (at ? goPart(at - 1) : go(state.step - 1)), [at, goPart, go, state.step]);

  const change = (nextInk: (ink: Ink[]) => Ink[]) => { edit((s) => ({ ...s, ink: nextInk(s.ink) })); setResult(null); };
  const remember = () => setPast((p) => [...p.slice(-60), state.ink]);
  const undo = useCallback(() => { if (!past.length) return; const ink = past[past.length - 1]; setPast(past.slice(0, -1)); edit((s) => ({ ...s, ink })); setResult(null); }, [past]);

  const check = () => {
    const tone = step === "shade" || step === "accents", asked = parts.slice(0, at + 1).flatMap((p) => p.strokes);
    const r = scoreStep(asked, [...before.flatMap((s) => geo.strokes[s]), ...whole], inkStrokes(state.ink.filter((i) => i.step === step)), geo, tone ? 28 : 17, tone, t);
    // The step's own score always counts every part, so a good first square cannot stand for all of them.
    const own = state.ink.filter((i) => i.step === step), all = more ? scoreStep(whole, [...before.flatMap((s) => geo.strokes[s]), ...whole], inkStrokes(own), geo, tone ? 28 : 17, tone, t) : r;
    setResult(r); setPane("paper"); setNotice(null);
    if (whole.length && own.length) edit((s) => ({ ...s, scores: { ...s.scores, [step]: Math.max(all.score, s.scores[step] ?? 0) } }));
  };

  useEffect(() => {
    if (done) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || busy.current || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === "g") setGuide((v) => !v);
      else if (e.key === "e") setErasing((v) => !v);
      else if (e.key === "z") setZoom(!zoomed);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [done, next, back, undo, zoomed]);

  const [touring, setTouring] = useState(false), endTour = useCallback(() => setTouring(false), []);
  useEffect(() => { if (!toured()) setTouring(true); }, []);

  const drew = useMemo(() => state.ink.some((i) => i.step === step), [state.ink, step]);
  const tall = view.h ?? geo.height, sheet = { "--r": geo.width / view.z / tall } as React.CSSProperties;
  const ratio = { "--r": geo.width / geo.height } as React.CSSProperties;

  if (done) return <Finished lesson={lesson} coaching={coaching} progress={state} stages={stages} onStep={go} onMethod={onMethod} onRestart={() => { dropProgress(id); setPast([]); edit(() => EMPTY); }} />;

  return (
    <main className="studio">
      <h1 className="vh" tabIndex={-1}>{t("How to draw: {title}", { title: coaching.title })}</h1>
      <div className="panes">
        <section className="pane photo" data-tour="photo" data-shown={pane === "photo"} style={ratio} aria-label={t("Photo")}>
          <div className="pane-tools">
            <PaneSwitch pane={pane} set={setPane} />
            <div className="track over" role="group" aria-label={t("Photo view")}>
              <button onClick={play}><Icon name="replay" size={16} />{t("Replay")}</button>
              <button aria-pressed={showGuide} onClick={() => setGuide(!showGuide)} title="G"><Icon name="eye" size={16} />{t("Guide")}</button>
              <button aria-pressed={showGrid} onClick={() => setGrid(!showGrid)}><Icon name="grid" size={16} />{t("Grid")}</button>
              <button aria-pressed={zoomed} onClick={() => setZoom(!zoomed)} title="Z"><Icon name="zoom" size={16} />{t("Zoom")}</button>
              <button aria-pressed={show === "tones"} title={t("See the photo as five flat greys")} onClick={() => setShow(show === "tones" ? "photo" : "tones")}><Icon name="tone" size={16} />{t("Tones")}</button>
              <button aria-pressed={show === "result"} title={t("See the finished drawing")} onClick={() => setShow(show === "result" ? "photo" : "result")}><Icon name="image" size={16} />{t("Result")}</button>
              <button aria-pressed={touring} onClick={() => setTouring(!touring)}><Icon name="help" size={16} />{t("How it works")}</button>
            </div>
          </div>
          <div className="sheet" style={sheet}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lesson.image} alt={coaching.title} style={{ inset: "auto", width: `${view.z * 100}%`, height: `${(geo.height / tall) * 100}%`, left: `${(-view.x / geo.width) * view.z * 100}%`, top: `${(-view.y / tall) * 100}%` }} />
            <Overlay geometry={geo} now={now} cell={cell} start={plan.start} view={view} show={show} image={lesson.image} progress={progress} showGuide={showGuide} showGrid={showGrid} />
          </div>
          {notice && <div className="toast" role="status" style={{ gridTemplateColumns: "1fr auto" }}><span>{notice}</span><button onClick={() => setNotice(null)} aria-label={t("Close")} title={t("Close")}><Icon name="close" size={16} /></button></div>}
        </section>
        <section className="pane paper" data-tour="paper" data-shown={pane === "paper"} style={ratio} aria-label={t("Your paper")}>
          <div className="pane-tools">
            <PaneSwitch pane={pane} set={setPane} />
            <div className="track over" role="group" aria-label={t("Drawing tools")}>
              <select aria-label={t("Pencil grade")} value={grade} onChange={(e) => { setOwn({ ...own, grade: e.target.value as Grade }); setErasing(false); }}>{GRADES.map((v) => <option key={v}>{v}</option>)}</select>
              <button aria-pressed={!erasing && grip === "point"} title={t("Draw with the point")} onClick={() => { setOwn({ ...own, grip: "point" }); setErasing(false); }}><Icon name="pencil" size={16} />{t("Point")}</button>
              <button aria-pressed={!erasing && grip === "side"} title={t("Shade with the side")} onClick={() => { setOwn({ ...own, grip: "side" }); setErasing(false); }}><Icon name="tone" size={16} />{t("Side")}</button>
              <button aria-pressed={erasing} onClick={() => setErasing(true)} title="E"><Icon name="eraser" size={16} />{t("Eraser")}</button>
              <button onClick={undo} disabled={!past.length} title="Ctrl Z"><Icon name="undo" size={16} />{t("Undo")}</button>
              <button onClick={() => { remember(); change((l) => l.filter((i) => i.step !== step)); }} disabled={!drew} aria-label={t("Clear this step")}><Icon name="trash" size={16} />{t("Clear")}</button>
            </div>
            <Choice className="track over" tour="help" label={t("Help on the paper")} value={help} options={HELP.map((h) => ({ id: h.id, name: t(h.name), title: t(h.title) }))} onChange={setHelp} />
          </div>
          <div className="sheet" style={sheet}>
            <Paper busy={busy} geometry={geo} step={step} grade={grade} grip={grip} before={before} whole={whole} cell={cell} now={now} view={view} ink={state.ink} progress={progress} help={help} start={plan.start} showGrid={showGrid}
              missed={result?.missed ?? []} tool={erasing ? "eraser" : "pencil"} onInk={(i) => { remember(); change((l) => [...l, i]); }} onErase={(hits) => { if (hits.size) remember(); change((l) => l.filter((i) => !hits.has(i))); }} />
          </div>
          {result && <div className="toast" role="status"><b>{result.score}</b><span>{result.message}</span></div>}
        </section>
      </div>
      <div className="desk">
        <ol className="steps">
          {stages.map((s, i) => (
            <li key={s.step} style={{ display: "contents" }}>
              <button onClick={() => go(i)} aria-current={i === n ? "step" : undefined} data-done={state.scores[s.step] !== undefined} aria-label={t("Step {n}, {name}", { n: i + 1, name: t(s.name) })}>
                <i aria-hidden="true">{state.scores[s.step] !== undefined && i !== n ? <Icon name="check" size={13} /> : i + 1}</i><b>{t(s.name)}</b><span>{state.scores[s.step] ?? ""}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="coach" aria-live="polite">
          <h2 className="large">{copy.title}{parts.length > 1 && <span className="part">{current.label ? t("{label}, {n} of {all}", { label: current.label, n: at + 1, all: parts.length }) : t("Part {n} of {all}", { n: at + 1, all: parts.length })}</span>}</h2>
          {at === 0 && <p className="read">{copy.instruction}</p>}
          {plan.text && <p className="read">{plan.text}</p>}
          {(at === 0 || !plan.text) && <p className="read quiet">{copy.tip}</p>}
        </div>
        <div className="lead" data-tour="lead">
          <b className="large">{advice.grade}</b>
          <p className="read"><small>{t("Pencil")}</small>{advice.grip === "side" && `${t("Side of the lead.")} `}{t(advice.how)}</p>
        </div>
        <div className="go">
          <button className="plain" onClick={onMethod} title={t("Now: {name}", { name: t(METHODS[method].name) })}><Icon name="method" size={16} />{t("Method")}</button>
          <button className="plain" onClick={back} disabled={!state.step && !at} title="←"><Icon name="back" size={16} />{t("Back")}</button>
          <button className="plain" data-tour="check" onClick={check}><Icon name="target" size={16} />{t("Check")}</button>
          <button className="solid" onClick={next} title="→">{more ? (current.label ? t("Next square") : t("Next part")) : n === last - 1 ? t("Finish") : t("Next step")}<Icon name={n === last - 1 && !more ? "check" : "next"} size={16} /></button>
        </div>
      </div>
      {touring && <Tour onPane={setPane} onEnd={endTour} />}
    </main>
  );
}

export function PaneSwitch({ pane, set, first }: { pane: "photo" | "paper"; set: (p: "photo" | "paper") => void; first?: string }) {
  const t = useT();
  return (
    <div className="track over pane-switch" role="group" aria-label={t("Show")}>
      <button aria-pressed={pane === "photo"} onClick={() => set("photo")}>{first ?? t("Photo")}</button>
      <button aria-pressed={pane === "paper"} onClick={() => set("paper")}>{t("Paper")}</button>
    </div>
  );
}
