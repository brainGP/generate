"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/site/lang";

async function send(body: unknown): Promise<string | null> {
  try {
    const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? null : ((await r.json().catch(() => null))?.error ?? "That did not work. Try again.");
  } catch { return "No connection. Check your network and try again."; }
}

export function SignIn() {
  const t = useT(), router = useRouter(), [error, setError] = useState<string | null>(null);
  return (
    <main className="empty" style={{ paddingTop: 120 }}>
      <h1 className="large">{t("Gallery review")}</h1>
      <form className="actions" onSubmit={async (e) => { e.preventDefault(); const bad = await send({ key: new FormData(e.currentTarget).get("key") }); if (bad) setError(bad); else router.refresh(); }}>
        <label className="vh" htmlFor="key">{t("Reviewer key")}</label>
        <input id="key" name="key" type="password" required autoComplete="current-password" placeholder={t("Reviewer key")} className="field" />
        <button className="solid">{t("Sign in")}</button>
      </form>
      {error && <p className="alert" role="alert">{t(error)}</p>}
    </main>
  );
}

type Item = { id: string; reports: number };
type Past = { id: string; by: string; approved: boolean; at: string };

export function ReviewDesk({ name, items, log }: { name: string; items: Item[]; log: Past[] }) {
  const t = useT(), router = useRouter(), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null);
  const act = async (id: string, what: "approve" | "refuse" | "undo") => { setBusy(id); setError(await send({ id, what })); setBusy(null); router.refresh(); };
  return (
    <main className="done">
      <div className="bar-top">
        <h1 className="large">{items.length ? t("{n} to review", { n: items.length }) : t("Nothing to review")}</h1>
        <div className="actions"><span>{t("Signed in as {name}", { name })}</span><button className="plain" onClick={async () => { await send({ leave: true }); router.refresh(); }}>{t("Sign out")}</button></div>
      </div>
      {items.length > 0 && <p className="read">{t("Look for faces, nudity, private details such as addresses, and pictures that belong to someone else. When in doubt, refuse.")}</p>}
      {error && <p className="alert" role="alert">{t(error)}</p>}
      <div className="tiles">
        {items.map((i) => (
          <div key={i.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={`/api/lessons/${i.id}/image`} target="_blank" rel="noreferrer" title={t("Open at full size")}><img src={`/api/lessons/${i.id}/image`} alt={t("Shared picture")} /></a>
            {i.reports > 0 && <p>{t("Reports: {n}", { n: i.reports })}</p>}
            <div className="actions"><button className="solid" disabled={busy === i.id} onClick={() => act(i.id, "approve")}>{t("Approve")}</button><button className="plain" disabled={busy === i.id} onClick={() => act(i.id, "refuse")}>{t("Refuse")}</button></div>
          </div>
        ))}
      </div>
      {log.length > 0 && (
        <section>
          <h2 className="large">{t("Last decisions")}</h2>
          <ul className="log">
            {log.map((d) => (
              <li key={d.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/lessons/${d.id}/image`} alt="" />
                <span>{d.approved ? t("Approved by {name}", { name: d.by }) : t("Refused by {name}", { name: d.by })}</span><span className="quiet">{d.at}</span>
                <button className="plain" disabled={busy === d.id} onClick={() => act(d.id, "undo")}>{t("Undo")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
