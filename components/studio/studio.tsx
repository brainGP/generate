"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Choice } from "@/components/site/choice";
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
import { Overlay, Paper, type Help } from "./paper";
import { dropProgress, loadMethod, loadProgress, saveMethod, saveProgress, slot, takeNotice, type Ink, type Progress } from "./storage";

const EMPTY: Progress = { step: 0, ink: [], scores: {} };

/** Asks for a method on the first visit, then opens the desk. */
export function Studio({ lesson }: { lesson: LessonView }) {
  const { id, geometry } = lesson, [method, setMethod] = useState<MethodId | null>(null), [ready, setReady] = useState(false), [moved, setMoved] = useState(false);
  // Changing screens starts at the top and tells screen readers where they are. A first page load does not move focus.
  useEffect(() => { if (moved) arrive(); }, [moved, method]);
  useEffect(() => { const m = loadMethod(id); setMethod(m && METHOD_IDS.includes(m) ? m : null); setReady(true); }, [id]);
  if (!ready) return <main className="methods" aria-busy="true" />;
  if (!method) return <MethodPicker geometry={geometry} suggested={suggest(geometry)} onPick={(m) => { saveMethod(id, m); setMethod(m); setMoved(true); }} />;
  return <Desk key={`${id}:${method}`} lesson={lesson} method={method} onMethod={() => { setMethod(null); setMoved(true); }} />;
}

/** Moves to the top and puts focus on the heading of a screen that has just replaced another. */
export function arrive() { scrollTo(0, 0); document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }); }

/** Help fades as you improve: follow the line, then only its points, then just look. */
const HELP: { id: Help; name: string; title: string }[] = [{ id: "trace", name: "Trace", title: "Follow the lines" }, { id: "marks", name: "Marks", title: "Only starts, ends and turns" }, { id: "none", name: "Look", title: "No help on the paper" }];

function Desk({ lesson, method, onMethod }: { lesson: LessonView; method: MethodId; onMethod: () => void }) {
  const { geometry: geo, coaching } = lesson, id = slot(lesson.id, method), stages = STAGES[method], last = stages.length;
  const [state, setState] = useState<Progress>(() => { const p = loadProgress(id); return p ? { ...p, step: Math.min(last, Math.max(0, p.step)) } : EMPTY; });
  const [past, setPast] = useState<Ink[][]>([]), part = state.part ?? 0;
  const [erasing, setErasing] = useState(false), [own, setOwn] = useState<{ grade?: Grade; grip?: Grip }>({});
  const [pane, setPane] = useState<"photo" | "paper">("photo"), [show, setShow] = useState<"photo" | "tones" | "result">("photo");
  const [zoom, setZoom] = useState<boolean | null>(null), [help, setHelp] = useState<Help>("trace"), [showGuide, setGuide] = useState(true), [showGrid, setGrid] = useState(method === "grid");
  const [progress, setProgress] = useState(1), [result, setResult] = useState<Score | null>(null), [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false), frame = useRef(0), done = state.step >= last, n = Math.min(state.step, last - 1), stage = stages[n], step = stage.step;

  const parts = useMemo(() => stageParts(geo, stage, method), [geo, stage, method]), at = Math.min(part, parts.length - 1), current = parts[at], more = at < parts.length - 1;
  const plan = useMemo(() => guidePart(current, step, geo), [current, step, geo]), now = plan.strokes;
  const whole = useMemo(() => parts.flatMap((p) => p.strokes), [parts]), before = useMemo(() => stages.slice(0, n).flatMap((s) => s.from), [stages, n]);
  const advice = useMemo(() => pencilFor(step, geo, current.box), [step, geo, current]), grade = own.grade ?? advice.grade, grip = own.grip ?? advice.grip;
  const copy = useMemo(() => copyFor(method, stage, geo, coaching), [method, stage, geo, coaching]);
  const zoomed = zoom ?? !!stage.cells, view = useMemo(() => (zoomed ? viewOf(current.box, geo.width, geo.height) : WHOLE), [zoomed, current, geo]);
  const cell = current.label ? current.box : null;

  useEffect(() => setNotice(takeNotice()), []);
  const was = useRef(done);
  useEffect(() => { if (was.current !== done) { was.current = done; arrive(); } }, [done]);
  useEffect(() => { if (!saveProgress(id, state)) setNotice("This browser has no room left, so new lines are not being saved. Finish and download this drawing, or clear an older one with Start again."); }, [id, state]);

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
    setState((s) => ({ ...s, step: to, part: 0 })); setOwn({}); setErasing(false); setZoom(null); setPane("photo"); setNotice(null);
    setShow(method === "tone" && (stages[to]?.step === "shade" || stages[to]?.step === "accents") ? "tones" : "photo");
  }, [last, method, stages]);
  const goPart = useCallback((i: number) => { setState((s) => ({ ...s, part: i })); setOwn({}); setErasing(false); setNotice(null); }, []);
  const next = useCallback(() => (more ? goPart(at + 1) : go(state.step + 1)), [more, at, goPart, go, state.step]);
  const back = useCallback(() => (at ? goPart(at - 1) : go(state.step - 1)), [at, goPart, go, state.step]);

  const change = (nextInk: (ink: Ink[]) => Ink[]) => { setState((s) => ({ ...s, ink: nextInk(s.ink) })); setResult(null); };
  const remember = () => setPast((p) => [...p.slice(-60), state.ink]);
  const undo = useCallback(() => { if (!past.length) return; const ink = past[past.length - 1]; setPast(past.slice(0, -1)); setState((s) => ({ ...s, ink })); setResult(null); }, [past]);

  const check = () => {
    const tone = step === "shade" || step === "accents", asked = parts.slice(0, at + 1).flatMap((p) => p.strokes);
    const r = scoreStep(asked, [...before.flatMap((s) => geo.strokes[s]), ...whole], inkStrokes(state.ink.filter((i) => i.step === step)), geo, tone ? 28 : 17, tone);
    // The step's own score always counts every part, so a good first square cannot stand for all of them.
    const own = state.ink.filter((i) => i.step === step), all = more ? scoreStep(whole, [...before.flatMap((s) => geo.strokes[s]), ...whole], inkStrokes(own), geo, tone ? 28 : 17, tone) : r;
    setResult(tone ? { ...r, message: r.message.replace("There are lines still missing", "There is shadow still missing").replace(/\blines\b/g, "shading") } : r); setPane("paper"); setNotice(null);
    if (whole.length && own.length) setState((s) => ({ ...s, scores: { ...s.scores, [step]: Math.max(all.score, s.scores[step] ?? 0) } }));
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

  const drew = useMemo(() => state.ink.some((i) => i.step === step), [state.ink, step]);
  const tall = view.h ?? geo.height, sheet = { "--r": geo.width / view.z / tall } as React.CSSProperties;
  const ratio = { "--r": geo.width / geo.height } as React.CSSProperties;

  if (done) return <Finished lesson={lesson} progress={state} stages={stages} onStep={go} onMethod={onMethod} onRestart={() => { dropProgress(id); setPast([]); setState(EMPTY); }} />;

  return (
    <main className="studio">
      <h1 className="vh" tabIndex={-1}>How to draw: {coaching.title}</h1>
      <div className="panes">
        <section className="pane photo" data-shown={pane === "photo"} style={ratio} aria-label="Photo">
          <div className="pane-tools">
            <PaneSwitch pane={pane} set={setPane} />
            <div className="track over" role="group" aria-label="Photo view">
              <button onClick={play}>Replay</button>
              <button aria-pressed={showGuide} onClick={() => setGuide(!showGuide)}>Guide</button>
              <button aria-pressed={showGrid} onClick={() => setGrid(!showGrid)}>Grid</button>
              <button aria-pressed={zoomed} onClick={() => setZoom(!zoomed)}>Zoom</button>
              <button aria-pressed={show === "tones"} title="See the photo as five flat greys" onClick={() => setShow(show === "tones" ? "photo" : "tones")}>Tones</button>
              <button aria-pressed={show === "result"} title="See the finished drawing" onClick={() => setShow(show === "result" ? "photo" : "result")}>Result</button>
            </div>
          </div>
          <div className="sheet" style={sheet}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lesson.image} alt={coaching.title} style={{ inset: "auto", width: `${view.z * 100}%`, height: `${(geo.height / tall) * 100}%`, left: `${(-view.x / geo.width) * view.z * 100}%`, top: `${(-view.y / tall) * 100}%` }} />
            <Overlay geometry={geo} now={now} cell={cell} start={plan.start} view={view} show={show} image={lesson.image} progress={progress} showGuide={showGuide} showGrid={showGrid} />
          </div>
          {notice && <div className="toast" role="status" style={{ gridTemplateColumns: "1fr auto" }}><span>{notice}</span><button onClick={() => setNotice(null)}>Close</button></div>}
        </section>
        <section className="pane paper" data-shown={pane === "paper"} style={ratio} aria-label="Your paper">
          <div className="pane-tools">
            <PaneSwitch pane={pane} set={setPane} />
            <div className="track over" role="group" aria-label="Drawing tools">
              <select aria-label="Pencil grade" value={grade} onChange={(e) => { setOwn({ ...own, grade: e.target.value as Grade }); setErasing(false); }}>{GRADES.map((v) => <option key={v}>{v}</option>)}</select>
              <button aria-pressed={!erasing && grip === "point"} title="Draw with the point" onClick={() => { setOwn({ ...own, grip: "point" }); setErasing(false); }}>Point</button>
              <button aria-pressed={!erasing && grip === "side"} title="Shade with the side" onClick={() => { setOwn({ ...own, grip: "side" }); setErasing(false); }}>Side</button>
              <button aria-pressed={erasing} onClick={() => setErasing(true)}>Eraser</button>
              <button onClick={undo} disabled={!past.length}>Undo</button>
              <button onClick={() => { remember(); change((l) => l.filter((i) => i.step !== step)); }} disabled={!drew}>Clear<span className="vh"> this step</span></button>
            </div>
            <Choice className="track over" label="Help on the paper" value={help} options={HELP} onChange={setHelp} />
          </div>
          <div className="sheet" style={sheet}>
            <Paper busy={busy} geometry={geo} step={step} grade={grade} grip={grip} before={before} whole={whole} cell={cell} now={now} view={view} ink={state.ink} progress={progress} help={help} start={plan.start} showGrid={showGrid}
              missed={result?.missed ?? []} tool={erasing ? "eraser" : "pencil"} onInk={(i) => { remember(); change((l) => [...l, i]); }} onErase={(hits) => { if (hits.size) remember(); change((l) => l.filter((i) => !hits.has(i))); }} />
          </div>
          {result && <div className="toast" role="status"><b className="large" style={{ fontWeight: 500 }}>{result.score}</b><span>{result.message}</span></div>}
        </section>
      </div>
      <div className="desk">
        <ol className="steps">
          {stages.map((s, i) => (
            <li key={s.step} style={{ display: "contents" }}>
              <button onClick={() => go(i)} aria-current={i === n ? "step" : undefined} data-done={state.scores[s.step] !== undefined} aria-label={`Step ${i + 1}, ${s.name}`}>
                <b>{s.name}</b><span>{state.scores[s.step] ?? ""}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="coach" aria-live="polite">
          <h2 className="large">{copy.title}{parts.length > 1 && <span className="part">{current.label ? `${current.label}, ` : "Part "}{at + 1} of {parts.length}</span>}</h2>
          {at === 0 && <p className="read">{copy.instruction}</p>}
          {plan.text && <p className="read">{plan.text}</p>}
          {(at === 0 || !plan.text) && <p className="read quiet">{copy.tip}</p>}
        </div>
        <div className="lead">
          <b className="large">{advice.grade}</b>
          <p className="read">{advice.grip === "side" ? "Side of the lead. " : ""}{advice.how}</p>
        </div>
        <div className="go">
          <button className="plain" onClick={onMethod} title={`Now: ${METHODS[method].name}`}>Method</button>
          <button className="plain" onClick={back} disabled={!state.step && !at}>Back</button>
          <button className="plain" onClick={check}>Check</button>
          <button className="solid" onClick={next}>{more ? (current.label ? "Next square" : "Next part") : n === last - 1 ? "Finish" : "Next step"}</button>
        </div>
      </div>
    </main>
  );
}

function PaneSwitch({ pane, set }: { pane: "photo" | "paper"; set: (p: "photo" | "paper") => void }) {
  return (
    <div className="track over pane-switch" role="group" aria-label="Show">
      <button aria-pressed={pane === "photo"} onClick={() => set("photo")}>Photo</button>
      <button aria-pressed={pane === "paper"} onClick={() => set("paper")}>Paper</button>
    </div>
  );
}
