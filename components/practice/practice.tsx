"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Choice } from "@/components/site/choice";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { begin, guide, inkStrokes } from "@/components/studio/paint";
import { Paper, useRepaint, type Help } from "@/components/studio/paper";
import { HELP, PaneSwitch } from "@/components/studio/studio";
import type { Ink } from "@/components/studio/storage";
import { GRADES, type Grade, type Grip } from "@/lib/coach/pencil";
import { WHOLE } from "@/lib/engine/parts";
import { scoreStep } from "@/lib/engine/score";
import type { StepId, Stroke } from "@/lib/engine/types";
import { asGeometry, DRILL_IDS, DRILLS, H, isTonal, judgeEven, judgeSteps, makeExercise, W, type Exercise, type Verdict } from "@/lib/practice/drills";
import { addToLog, lessonScores, loadLog, weakest, type Log } from "@/lib/practice/log";
import { cellsOf, darknessOf, rimOf } from "./measure";

const ratio = { "--r": W / H } as React.CSSProperties;

export function Practice({ wanted }: { wanted: StepId | null }) {
  const t = useT(), [id, setId] = useState<StepId | null>(wanted), [weak, setWeak] = useState<StepId | null>(null), [log, setLog] = useState<Log>({});
  // What needs work is known only in the browser, so the first choice is made there.
  useEffect(() => { const w = weakest(lessonScores()); setWeak(w); setLog(loadLog()); setId((v) => v ?? w ?? "frame"); }, []);
  if (!id) return <main className="studio" aria-busy="true" />;
  return (
    <main className="studio">
      <h1 className="vh" tabIndex={-1}>{t("Practice")}</h1>
      <Board key={id} id={id} log={log[id] ?? []} weak={weak === id} onScore={(n) => setLog(addToLog(id, n))}>
        <nav className="steps scroll" aria-label={t("Exercises")}>
          {DRILL_IDS.map((d, i) => (
            <button key={d} onClick={() => setId(d)} aria-current={d === id ? "step" : undefined} data-done={!!log[d]?.length}><i aria-hidden="true">{i + 1}</i><b>{t(DRILLS[d].name)}</b><span>{log[d]?.length ? Math.max(...log[d]) : ""}</span></button>
          ))}
        </nav>
      </Board>
    </main>
  );
}

function Board({ id, log, weak, onScore, children }: { id: StepId; log: number[]; weak: boolean; onScore: (n: number) => void; children: React.ReactNode }) {
  const t = useT(), drill = DRILLS[id], tonal = isTonal(id);
  const [seed, setSeed] = useState(1), [ink, setInk] = useState<Ink[]>([]), [past, setPast] = useState<Ink[][]>([]), [result, setResult] = useState<(Verdict & { missed: Stroke[] }) | null>(null);
  const [erasing, setErasing] = useState(false), [grade, setGrade] = useState<Grade>(drill.grade), [grip, setGrip] = useState<Grip>(drill.grip), [help, setHelp] = useState<Help>(drill.help), [pane, setPane] = useState<"photo" | "paper">("photo");
  const busy = useRef(false), work = useMemo(() => makeExercise(id, seed), [id, seed]), geo = useMemo(() => asGeometry(id, work.strokes), [id, work]);
  // A different version each visit. Set after the first paint so the server and the browser agree on it.
  useEffect(() => setSeed(1 + Math.floor(Math.random() * 1e6)), []);

  const change = (next: (l: Ink[]) => Ink[]) => { setPast((p) => [...p.slice(-60), ink]); setInk(next); setResult(null); };
  const undo = useCallback(() => { if (!past.length || busy.current) return; setInk(past[past.length - 1]); setPast(past.slice(0, -1)); setResult(null); }, [past]);
  const again = () => { setSeed((s) => s + 1); setInk([]); setPast([]); setResult(null); setErasing(false); setPane("photo"); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [undo]);

  const check = () => {
    let v: Verdict & { missed: Stroke[] };
    if (tonal) {
      const dark = darknessOf(ink);
      v = { ...(id === "shade" ? judgeEven(work.areas.map((a) => cellsOf(a).map(dark)), Math.max(...work.areas.flatMap((a) => rimOf(a)).map(dark)), t) : judgeSteps(work.areas.map((a) => dark(cellsOf(a, 1, 0.12)[0])), t)), missed: [] };
    } else v = scoreStep(work.strokes, work.strokes, inkStrokes(ink), { width: W, height: H }, drill.tolerance, false, t);
    setResult(v); setPane("paper");
    if (ink.length) onScore(v.score);
  };
  const best = log.length ? Math.max(...log) : null, less = help === "trace" ? "Marks" : help === "marks" ? "Look" : null;

  return (
    <>
      <div className="panes">
        <section className="pane photo" data-shown={pane === "photo"} style={ratio} aria-label={t("Example")}>
          <div className="pane-tools"><PaneSwitch pane={pane} set={setPane} first={t("Example")} /></div>
          <div className="sheet" style={ratio}><Example work={work} id={id} /></div>
        </section>
        <section className="pane paper" data-shown={pane === "paper"} style={ratio} aria-label={t("Your paper")}>
          <div className="pane-tools">
            <PaneSwitch pane={pane} set={setPane} first={t("Example")} />
            <div className="track over" role="group" aria-label={t("Drawing tools")}>
              <select aria-label={t("Pencil grade")} value={grade} onChange={(e) => { setGrade(e.target.value as Grade); setErasing(false); }}>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
              <button aria-pressed={!erasing && grip === "point"} onClick={() => { setGrip("point"); setErasing(false); }}><Icon name="pencil" size={16} />{t("Point")}</button>
              <button aria-pressed={!erasing && grip === "side"} onClick={() => { setGrip("side"); setErasing(false); }}><Icon name="tone" size={16} />{t("Side")}</button>
              <button aria-pressed={erasing} onClick={() => setErasing(true)}><Icon name="eraser" size={16} />{t("Eraser")}</button>
              <button onClick={undo} disabled={!past.length}><Icon name="undo" size={16} />{t("Undo")}</button>
              <button onClick={() => change(() => [])} disabled={!ink.length}><Icon name="trash" size={16} />{t("Clear")}</button>
            </div>
            {!tonal && <Choice className="track over" label={t("Help on the paper")} value={help} options={HELP.map((h) => ({ id: h.id, name: t(h.name), title: t(h.title) }))} onChange={setHelp} />}
          </div>
          <div className="sheet" style={ratio}>
            <Paper busy={busy} geometry={geo} step={id} grade={grade} grip={grip} before={[]} whole={work.strokes} cell={null} now={work.strokes} view={WHOLE} ink={ink} progress={1} help={help} start={null} showGrid={false}
              missed={result?.missed ?? []} tool={erasing ? "eraser" : "pencil"} onInk={(i) => change((l) => [...l, i])} onErase={(hits) => { if (hits.size) change((l) => l.filter((i) => !hits.has(i))); }} />
          </div>
          {result && <div className="toast" role="status"><b>{result.score}</b><span>{result.message}{result.score >= 85 && !tonal && less && ` ${t("Next time try it with {help}.", { help: t(less) })}`}</span></div>}
        </section>
      </div>
      <div className="desk">
        {children}
        <div className="coach">
          <h2 className="large">{t(drill.name)}{weak && <span className="part">{t("Your weakest step in lessons")}</span>}</h2>
          <p className="read">{t(drill.how)}</p>
          <p className="read quiet">{t(drill.why)}</p>
        </div>
        <div className="lead">
          <b className="large">{drill.grade}</b>
          <p className="read">{best === null ? t("Two minutes a day is enough. Check it, then do another.") : t("Best {best}. Your last tries: {list}.", { best, list: log.slice(-5).join(", ") })}</p>
        </div>
        <div className="go">
          <button className="plain" onClick={again}><Icon name="replay" size={16} />{t("New one")}</button>
          <button className="solid" onClick={check}><Icon name="target" size={16} />{t("Check")}</button>
        </div>
      </div>
    </>
  );
}

function Example({ work, id }: { work: Exercise; id: StepId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useRepaint(ref, () => {
    const { g, k } = begin(ref.current!, W), u = 1 / k;
    work.areas.forEach((a, i) => { g.fillStyle = `rgb(29 23 23 / ${id === "shade" ? 0.42 : [0, 0.22, 0.45, 0.7, 0.95][i]})`; g.fillRect(a.x, a.y, a.w, a.h); });
    guide(g, work.strokes, "#1d1717", (isTonal(id) ? 0.8 : 1.8) * u);
  }, [work, id]);
  return <canvas ref={ref} aria-hidden="true" />;
}
