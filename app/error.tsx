"use client";
import { useT } from "@/components/site/lang";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return <main className="empty" style={{ paddingTop: 120 }}><h1 className="large">{t("This page did not load")}</h1><p className="read">{t("Your drawings are safe in this browser. Try loading the page again.")}</p><button className="solid" onClick={reset}>{t("Try again")}</button></main>;
}
