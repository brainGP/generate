"use client";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main className="state">
      <span><Icon name="info" size={28} /></span>
      <h1 className="large">{t("This page did not load")}</h1>
      <p className="read">{t("Your drawings are safe in this browser. Try loading the page again.")}</p>
      <button className="solid" onClick={reset}><Icon name="replay" />{t("Try again")}</button>
    </main>
  );
}
