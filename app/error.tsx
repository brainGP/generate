"use client";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";

/** Shown when a page fails. `retry` fetches the page again, so a short database hiccup recovers by itself. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT(), digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main className="state">
      <span><Icon name="info" size={28} /></span>
      <h1 className="large">{t("This page did not load")}</h1>
      <p className="read">{t("Your drawings are safe in this browser. Try loading the page again.")}</p>
      <button className="solid" onClick={() => retry()}><Icon name="replay" />{t("Try again")}</button>
      {digest && <p className="read error-code">{t("Error code {code}", { code: digest })}</p>}
    </main>
  );
}
