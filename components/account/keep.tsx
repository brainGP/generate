"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { pushAll } from "@/components/studio/sync";

async function ask(body: unknown): Promise<{ code?: string; error?: string }> {
  try {
    const r = await fetch("/api/account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), said = await r.json().catch(() => null);
    return r.ok ? (said ?? {}) : { error: said?.error ?? "That did not work. Try again." };
  } catch { return { error: "No connection. Check your network and try again." }; }
}

/** Lets someone keep their lessons without an account: a private code opens them on any device. */
export function Keep({ hasCode, days, lessons }: { hasCode: boolean; days: number; lessons: number }) {
  const t = useT(), router = useRouter(), [code, setCode] = useState<string | null>(null), [mode, setMode] = useState<"enter" | "renew" | "leave" | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [copied, setCopied] = useState(false), kept = hasCode || code !== null;
  const run = async (body: unknown, then: (r: { code?: string }) => void | Promise<void>) => {
    setBusy(true); setError(null); setCopied(false);
    const r = await ask(body);
    if (r.error) setError(t(r.error)); else await then(r);
    setBusy(false);
  };
  const make = () => run({ make: true }, async (r) => { setCode(r.code ?? null); setMode(null); await pushAll(); router.refresh(); });
  const enter = (given: string) => run({ code: given }, async () => { await pushAll(); setMode(null); setCode(null); router.refresh(); });
  const leave = async () => {
    setBusy(true); setError(null);
    // Drawings are removed from this browser only once they are safely stored.
    const left = await pushAll(true);
    if (left) { setBusy(false); setMode(null); setError(t("Some drawings could not be saved, so you are still signed in. Try again.")); return; }
    await run({ leave: true }, () => { setMode(null); setCode(null); router.refresh(); });
  };

  return (
    <section className="keep" aria-label={t("Keep your lessons")}>
      <div>
        <span><Icon name={kept ? "check" : "lock"} size={22} /></span>
        <h2 className="large">{kept ? t("Your lessons are kept") : t("Keep your lessons")}</h2>
      </div>
      <div>
        {code ? (
          <>
            <p className="read">{t("This is your private code. Write it down now, because it is shown only once. Anyone who has it can open your lessons.")}</p>
            <p className="code" translate="no">{code}</p>
            <div className="actions"><button className="solid" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setError(t("Copying is blocked here. Write the code down instead.")); } }}><Icon name={copied ? "check" : "copy"} />{copied ? t("Code copied") : t("Copy the code")}</button></div>
          </>
        ) : (
          <p className="read">{kept ? t("Enter your code on another device to open the same lessons and drawings there.") : t("Lessons belong to this browser. Make a private code to open them on other devices too. No email and no password.")}</p>
        )}
        {days > 0 && <p className="read quiet">{kept ? t("Private lessons are deleted {n} days after you last open them. Shared ones stay.", { n: days * 4 }) : t("Private lessons are deleted {n} days after you last open them, or {m} days with a code. Shared ones stay.", { n: days, m: days * 4 })}</p>}
        {mode === "enter" && (
          <form className="actions" onSubmit={(e) => { e.preventDefault(); enter(String(new FormData(e.currentTarget).get("code") ?? "")); }}>
            <label className="vh" htmlFor="code">{t("Private code")}</label>
            <input id="code" name="code" className="field" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX" />
            <button className="solid" disabled={busy}>{t("Open my lessons")}</button>
            <button type="button" className="plain" onClick={() => setMode(null)}>{t("Cancel")}</button>
          </form>
        )}
        {(mode === "renew" || mode === "leave") && (
          <>
            <p className="read">{mode === "renew" ? t("The old code stops working and every other device is signed out.") : t("Your lessons and drawings leave this browser. You need your code to open them again.")}</p>
            <div className="actions"><button className="solid" disabled={busy} onClick={mode === "renew" ? make : leave}>{mode === "renew" ? t("Make a new code") : t("Sign out here")}</button><button className="plain" onClick={() => setMode(null)}>{t("Cancel")}</button></div>
          </>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
        {!mode && (
          <div className="actions">
            {kept ? !code && <button className="plain" disabled={busy} onClick={() => setMode("renew")}>{t("Make a new code")}</button> : lessons > 0 && <button className="solid" disabled={busy} onClick={make}>{busy ? t("One moment") : t("Make my code")}</button>}
            {!kept && <button className="plain" disabled={busy} onClick={() => setMode("enter")}>{t("I have a code")}</button>}
            {kept && !code && <button className="plain" disabled={busy} onClick={() => setMode("leave")}>{t("Sign out here")}</button>}
          </div>
        )}
      </div>
    </section>
  );
}
