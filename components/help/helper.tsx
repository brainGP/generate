"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/site/icon";
import { useLang, useT } from "@/components/site/lang";
import type { Entry } from "@/lib/help/data";
import type { Reply } from "@/lib/help/search";

type Engine = { reply: (q: string) => Reply; starters: Entry[] };
type Said = { from: "you"; text: string } | { from: "helper"; reply: Reply };

/** Loaded the first time the helper opens, so pages stay light for everyone who never asks. */
const load = async (): Promise<Engine> => {
  const [{ reply, STARTERS }, { ENTRIES }] = await Promise.all([import("@/lib/help/search"), import("@/lib/help/data")]);
  return { reply, starters: STARTERS.map((id) => ENTRIES.find((e) => e.id === id)!).filter(Boolean) };
};

/**
 * A small help chat. It is not a person and not an AI model: it searches Contour's own help answers and shows the best one.
 * Nothing typed here leaves the browser. Hidden on the drawing screens, where it would cover the paper.
 */
export function Helper() {
  const t = useT(), lang = useLang(), path = usePathname(), [open, setOpen] = useState(false), [engine, setEngine] = useState<Engine | null>(null);
  const [said, setSaid] = useState<Said[]>([]), [text, setText] = useState(""), input = useRef<HTMLInputElement>(null), list = useRef<HTMLOListElement>(null);
  const pick = (e: Entry) => (lang === "mn" ? e.mn : e.en);

  useEffect(() => {
    if (!open) return;
    if (!engine) load().then((e) => { setEngine(e); setSaid((s) => (s.length ? s : [{ from: "helper", reply: { kind: "greeting", suggestions: e.starters } }])); }).catch(() => setEngine(null));
    input.current?.focus();
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open, engine]);
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: "nearest" }); }, [said]);

  if (/^\/(lesson|new|review)(\/|$)/.test(path)) return null;
  const ask = (q: string) => {
    const clean = q.trim().slice(0, 300);
    if (!clean || !engine) return;
    const next: Said[] = [{ from: "you", text: clean }, { from: "helper", reply: engine.reply(clean) }];
    setSaid((s) => [...s, ...next].slice(-30));
    setText("");
  };
  const chips = (entries: Entry[]) => entries.length > 0 && (
    <span className="helper-chips">{entries.map((e) => <button key={e.id} type="button" onClick={() => ask(pick(e)[0])}>{pick(e)[0]}</button>)}</span>
  );
  const show = (r: Reply) => {
    if (r.kind === "answer") {
      const [, a] = pick(r.entry);
      return <>
        <p>{a}</p>
        <span className="helper-links">
          {r.entry.href && <Link href={r.entry.href} onClick={() => setOpen(false)}>{t("Open")}</Link>}
          <Link href={`/help#${r.entry.id}`} onClick={() => setOpen(false)}>{t("Read on the help page")}</Link>
        </span>
        {r.related.length > 0 && <><span className="helper-more">{t("Related")}</span>{chips(r.related)}</>}
      </>;
    }
    if (r.kind === "unsure") return <><p>{t("I am not sure about that. I only know Contour's help answers, so try other words or one of these:")}</p>{chips(r.suggestions)}</>;
    if (r.kind === "thanks") return <p>{t("You are welcome. Happy drawing.")}</p>;
    return <><p>{t("Hello. Ask me about Contour, the drawing steps, pencils or privacy.")}</p>{chips(r.suggestions)}</>;
  };

  return (
    <>
      {open && (
        <section className="helper" role="dialog" aria-modal="false" aria-labelledby="helper-title">
          <header>
            <div><h2 id="helper-title">{t("Contour helper")}</h2><p>{t("Automatic answers from Contour's help pages. Not a person and not an AI model.")}</p></div>
            <button type="button" className="plain icon" onClick={() => setOpen(false)} aria-label={t("Close")}><Icon name="close" size={18} /></button>
          </header>
          <ol ref={list} aria-live="polite">
            {!engine && <li className="from-helper"><p>{t("Loading the answers…")}</p></li>}
            {said.map((s, i) => <li key={i} className={s.from === "you" ? "from-you" : "from-helper"}>{s.from === "you" ? <p>{s.text}</p> : show(s.reply)}</li>)}
          </ol>
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Ask a question")} aria-label={t("Ask a question")} maxLength={300} enterKeyHint="send" />
            <button className="solid" type="submit" disabled={!engine || !text.trim()} aria-label={t("Ask")}><Icon name="next" size={18} /></button>
          </form>
        </section>
      )}
      <button type="button" className="helper-launch solid" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Icon name={open ? "close" : "help"} size={18} /><span>{open ? t("Close") : t("Ask")}</span></button>
    </>
  );
}
