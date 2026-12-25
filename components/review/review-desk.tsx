"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

async function send(body: unknown): Promise<string | null> {
  try {
    const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? null : ((await r.json().catch(() => null))?.error ?? "That did not work. Try again.");
  } catch { return "No connection. Check your network and try again."; }
}

export function SignIn() {
  const router = useRouter(), [error, setError] = useState<string | null>(null);
  return (
    <main className="empty" style={{ paddingTop: 120 }}>
      <h1 className="large">Gallery review</h1>
      <form className="actions" onSubmit={async (e) => { e.preventDefault(); const bad = await send({ key: new FormData(e.currentTarget).get("key") }); if (bad) setError(bad); else router.refresh(); }}>
        <label className="vh" htmlFor="key">Admin key</label>
        <input id="key" name="key" type="password" required autoComplete="current-password" placeholder="Admin key" className="field" />
        <button className="solid">Sign in</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
    </main>
  );
}

export function ReviewDesk({ items }: { items: { id: string; reports: number; ratio: number }[] }) {
  const [left, setLeft] = useState(items), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null);
  const decide = async (id: string, approve: boolean) => {
    setBusy(id); const bad = await send({ id, approve }); setBusy(null); setError(bad);
    if (!bad) setLeft((l) => l.filter((i) => i.id !== id));
  };
  return (
    <main className="done">
      <h1 className="large">{left.length ? `${left.length} to review` : "Nothing to review"}</h1>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="tiles">
        {left.map((i) => (
          <div key={i.id} style={{ "--r": i.ratio, display: "grid", gap: 10, alignContent: "start" } as React.CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <figure><img src={`/api/lessons/${i.id}/image`} alt="Shared picture" /></figure>
            {i.reports > 0 && <p>Reported by {i.reports === 1 ? "one visitor" : `${i.reports} visitors`}</p>}
            <div className="actions"><button className="solid" disabled={busy === i.id} onClick={() => decide(i.id, true)}>Approve</button><button className="plain" disabled={busy === i.id} onClick={() => decide(i.id, false)}>Refuse</button></div>
          </div>
        ))}
      </div>
    </main>
  );
}
