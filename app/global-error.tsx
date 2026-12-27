"use client";
import { useEffect, useState } from "react";
import { LANG_COOKIE, pickLang, translator, type Lang } from "@/lib/i18n";
import { mn } from "@/lib/i18n/mn";

/**
 * Shown only when the whole site's frame fails, so it cannot use the site's styles or language settings.
 * It reads the visitor's language choice itself after loading, and keeps its own small styles.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    const chosen = document.cookie.split("; ").find((c) => c.startsWith(`${LANG_COOKIE}=`))?.slice(LANG_COOKIE.length + 1);
    setLang(pickLang(chosen, navigator.languages?.join(",") ?? navigator.language));
  }, []);
  const t = translator(lang === "mn" ? mn : null), digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang={lang}>
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 16, padding: 24, textAlign: "center", background: "#f6f5f1", color: "#1d1717", fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
        <title>Contour</title>
        <h1 style={{ margin: 0, fontSize: 26 }}>{t("This page did not load")}</h1>
        <p style={{ margin: 0, maxWidth: "46ch", lineHeight: 1.5, opacity: 0.75 }}>{t("Your drawings are safe in this browser. Try loading the page again.")}</p>
        <button onClick={() => retry()} style={{ font: "inherit", fontWeight: 600, padding: "12px 22px", border: 0, borderRadius: 999, background: "#1d1717", color: "#faf9f6", cursor: "pointer" }}>{t("Try again")}</button>
        {digest && <p style={{ margin: 0, fontSize: 13, opacity: 0.6 }}>{t("Error code {code}", { code: digest })}</p>}
      </body>
    </html>
  );
}
