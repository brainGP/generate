"use client";
import { Choice } from "@/components/site/choice";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Box, Detail, Geometry, Scope } from "@/lib/engine/types";
import type { CreateReply, LookReply } from "@/lib/view";
import type { Hints } from "@/lib/engine/build";
import { saveDraft, setNotice } from "@/components/studio/storage";
import { Framer } from "./framer";
import { describe, inspect } from "./inspect";
import { useInsert } from "./provider";

const LEVELS: { id: Detail; name: string; note: string }[] = [
  { id: "simple", name: "Simple", note: "Only the lines that matter. Good for a first try or a phone." },
  { id: "balanced", name: "Balanced", note: "Main lines and the details you notice first." },
  { id: "fine", name: "Fine", note: "Every small mark the photo holds. Takes patience." },
];

function redraw(src: HTMLCanvasElement, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  paint(g); g.drawImage(src, 0, 0);
  return c;
}

/** Sends the exact pixels when they fit in one request: WebP at full quality is lossless in most browsers, PNG always is. */
async function pack(c: HTMLCanvasElement): Promise<Blob | null> {
  const as = (type: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  for (const [type, q] of [["image/webp", 1], ["image/png"], ["image/jpeg", 0.96], ["image/jpeg", 0.88]] as const) {
    const b = await as(type, q);
    if (b && b.type === type && b.size < 3_900_000) return b;
  }
  return null;
}

export function InsertPage() {
  const t = useT();
  const { picture, error: openError, pick, setPicture } = useInsert(), router = useRouter();
  const [frame, setFrame] = useState<Box | null>(null), [detail, setDetail] = useState<Detail>("balanced");
  const [view, setView] = useState<"photo" | "lines">("photo"), [lines, setLines] = useState<Geometry | null>(null);
  const [notes, setNotes] = useState<string[]>([]), [share, setShare] = useState(false);
  const [scope, setScope] = useState<Scope>("auto"), [subject, setSubject] = useState<Hints["subject"]>(null), [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null), turn = useRef(0);

  const kept = useRef(false);
  useEffect(() => { if (kept.current) kept.current = false; else setFrame(null); setView("photo"); setError(null); setLines(null); setNotes([]); }, [picture]);

  // Ask the server where the main subject is; the first preview does not wait for it.
  useEffect(() => {
    setSubject(null);
    if (!picture || scope !== "subject") { setLooking(false); return; }
    const stop = new AbortController();
    setLooking(true);
    const wait = setTimeout(async () => {
      try {
        const k = Math.min(1, 720 / Math.max(picture.width, picture.height)), c = document.createElement("canvas");
        c.width = Math.round(picture.width * k); c.height = Math.round(picture.height * k);
        c.getContext("2d")!.drawImage(picture, 0, 0, c.width, c.height);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88)), form = new FormData();
        form.set("image", blob!, "picture.jpg"); form.set("frame", JSON.stringify(frame));
        const res = await fetch("/api/look", { method: "POST", body: form, signal: stop.signal });
        const look = res.ok ? ((await res.json()) as LookReply) : null;
        if (look?.subject && !stop.signal.aborted) setSubject({ ...look.subject, data: Uint8Array.from(atob(look.subject.data), (ch) => ch.charCodeAt(0)) });
      } catch { /* The preview still works without it. */ } finally { if (!stop.signal.aborted) setLooking(false); }
    }, 350);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [picture, frame, scope]);

  // The same engine the server uses runs here in a worker, so the preview is what you will get.
  useEffect(() => {
    if (!picture) return;
    const id = ++turn.current;
    const wait = setTimeout(() => {
      const k = Math.min(1, (matchMedia("(pointer: coarse)").matches ? 640 : 1000) / Math.max(picture.width, picture.height)), w = Math.max(1, Math.round(picture.width * k)), h = Math.max(1, Math.round(picture.height * k));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.drawImage(picture, 0, 0, w, h);
      const rgba = g.getImageData(0, 0, w, h).data;
      setNotes(inspect(rgba, w, h, picture, t));
      worker.current ??= new Worker(new URL("../../lib/engine/worker.ts", import.meta.url), { type: "module" });
      worker.current.onmessage = (e: MessageEvent<{ id: number; geometry: Geometry }>) => { if (e.data.id === turn.current) setLines(e.data.geometry); };
      worker.current.postMessage({ id, w, h, rgba, hints: { box: frame, detail, scope, subject } });
    }, 220);
    return () => clearTimeout(wait);
  }, [picture, frame, detail, scope, subject, t]);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);

  if (!picture) return (
    <main className="insert">
      <div className="pick">
        <span><Icon name="upload" size={32} /></span>
        <h1>{t("Insert an image")}</h1>
        <p className="read">{t("Drop it here, paste it, or choose a file. Any photo works. You will draw it part by part.")}</p>
        {openError && <p className="alert" role="alert"><Icon name="info" />{t(openError)}</p>}
        <div><button className="solid big" onClick={() => pick()}><Icon name="image" />{t("Choose a file")}</button><button className="plain big" onClick={() => pick(true)}><Icon name="camera" />{t("Take a photo")}</button></div>
        <p className="quiet">{t("JPEG, PNG or WebP, up to 40 MB.")}</p>
      </div>
    </main>
  );

  const { width: w, height: h } = picture;
  const rotate = () => setPicture(redraw(picture, h, w, (g) => { g.translate(h, 0); g.rotate(Math.PI / 2); }));
  const mirror = () => setPicture(redraw(picture, w, h, (g) => { g.translate(w, 0); g.scale(-1, 1); }));
  const brighten = () => {
    // Done by hand: Safari has no canvas filters. Shadows are lifted more than highlights, so nothing burns out.
    const c = redraw(picture, w, h, () => {}), g = c.getContext("2d")!, d = g.getImageData(0, 0, w, h), curve = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * Math.pow(v / 255, 0.72));
    for (let i = 0; i < d.data.length; i++) if (i % 4 !== 3) d.data[i] = curve[d.data[i]];
    g.putImageData(d, 0, 0); kept.current = true; setPicture(c);
  };

  const make = async () => {
    setBusy(t("Finding the lines")); setError(null);
    const later = setTimeout(() => setBusy(t("Putting the lesson together")), 2500);
    try {
      const out = document.createElement("canvas"), k = Math.min(1, 1280 / Math.max(w, h));
      out.width = Math.round(w * k); out.height = Math.round(h * k);
      out.getContext("2d")!.drawImage(picture, 0, 0, out.width, out.height);
      const blob = await pack(out);
      if (!blob) throw new Error(t("The picture could not be prepared. Try another one."));
      const form = new FormData();
      form.set("image", blob, "picture"); form.set("frame", JSON.stringify(frame)); form.set("detail", detail); form.set("scope", scope);
      const res = await fetch("/api/lessons", { method: "POST", body: form });
      const reply = (await res.json().catch(() => null)) as (CreateReply & { error?: string }) | null;
      if (!res.ok || !reply) throw new Error(t(reply?.error ?? "The lesson could not be made. Try again in a moment."));
      if ("draft" in reply) { saveDraft(reply.draft); router.push("/lesson/draft"); return; }
      if (share) {
        setBusy(t("Sharing it"));
        const r = await fetch(`/api/lessons/${reply.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public: true }) }).catch(() => null);
        const said = await r?.json().catch(() => null);
        setNotice(r?.ok ? (said?.waiting ? t("Sent for approval. It appears in the public gallery once approved.") : t("Shared. It is now in the public gallery.")) : t(said?.error ?? "The picture was not shared. You can try again from this page."));
      }
      router.push(`/lesson/${reply.id}`); router.refresh();
    } catch (e) {
      setError(e instanceof TypeError ? t("No connection. Check your network and try again.") : e instanceof Error ? e.message : t("The lesson could not be made. Try again in a moment."));
      setBusy(null);
    } finally { clearTimeout(later); }
  };

  return (
    <main className="insert">
      <div className="stage">
        <div className="stage-tools">
          <div className="track over" role="group" aria-label={t("View")}>
            <button aria-pressed={view === "photo"} onClick={() => setView("photo")}><Icon name="image" size={16} />{t("Photo")}</button>
            <button aria-pressed={view === "lines"} onClick={() => setView("lines")} disabled={!lines}><Icon name="pencil" size={16} />{t("Lines")}</button>
          </div>
          <div className="track over" role="group" aria-label={t("Adjust")}>
            <button onClick={rotate} disabled={!!busy}><Icon name="rotate" size={16} />{t("Rotate")}</button>
            <button onClick={mirror} disabled={!!busy}><Icon name="mirror" size={16} />{t("Mirror")}</button>
            <button onClick={brighten} disabled={!!busy}><Icon name="sun" size={16} />{t("Brighten")}</button>
          </div>
        </div>
        <Framer picture={picture} frame={frame} onFrame={setFrame} lines={view === "lines" ? lines : null} locked={!!busy} />
        {busy && <div className="busy"><p className="alert" role="status"><span className="spinner" aria-hidden="true" />{busy}…</p></div>}
      </div>
      <div className="side">
        <section>
          <h1 className="large"><span className="step-no" aria-hidden="true">1</span>{t("What do you want to draw?")}</h1>
          <p className="read">{frame ? t("Only what is inside the frame will be drawn.") : t("Drag on the picture to frame just one part of it.")}</p>
          <Choice className="track wide" label={t("What to draw")} value={scope} options={[{ id: "auto", name: frame ? t("Everything in the frame") : t("Whole picture") }, { id: "subject", name: t("Main subject") }]} onChange={setScope} />
          {frame && <button className="plain" onClick={() => setFrame(null)}><Icon name="close" size={16} />{t("Remove the frame")}</button>}
        </section>
        <section>
          <h2><span className="step-no" aria-hidden="true">2</span>{t("How much detail?")}</h2>
          <Choice className="track wide" label={t("Detail")} value={detail} options={LEVELS.map((l) => ({ id: l.id, name: t(l.name) }))} onChange={setDetail} />
          <p className="read">{t(LEVELS.find((l) => l.id === detail)!.note)}</p>
        </section>
        <section className="notes" aria-live="polite">
          {!lines || looking ? <p><span className="spinner" aria-hidden="true" style={{ width: 16, height: 16 }} />{!lines ? t("Finding the lines…") : t("Looking for the main subject…")}</p> : <p><Icon name="sparkle" size={16} />{describe(lines, scope, t)}</p>}
          {notes.map((n) => <p key={n}><Icon name="info" size={16} />{n}</p>)}
        </section>
        <div className="end">
            <label className="check">
              <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
              <span>{t("Share in the public gallery once it is approved. Pictures with faces or nudity stay private.")}</span>
            </label>
          {(error || openError) && <p className="alert" role="alert"><Icon name="info" />{error ?? t(openError!)}</p>}
          <button className="solid big" onClick={make} disabled={!!busy} aria-busy={!!busy}>{busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="sparkle" />}{busy ? t("Making your lesson") : t("Make my lesson")}</button>
          <button className="plain" onClick={() => pick()} disabled={!!busy}><Icon name="image" size={16} />{t("Choose another image")}</button>
        </div>
      </div>
    </main>
  );
}
