"use client";
import Link from "next/link";
import { useState } from "react";
import { useInsert } from "@/components/insert/provider";
import { useT } from "./lang";
import { Wordmark } from "./wordmark";

export function Footer() {
  const t = useT(), { pick } = useInsert(), [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked: nothing to confirm */ }
  };
  return (
    <footer className="footer">
      <div className="footer-top">
        <p className="read">{t("Contour finds the lines that are already in your picture and teaches you to draw them in one of three ways: big to small, square by square, or light and dark.")}</p>
        <div>
          <button className="large" onClick={() => pick()}>{t("Insert an image")}</button>
          <button className="large" onClick={copy} aria-live="polite">{copied ? t("Link copied") : t("Copy the link to Contour")}</button>
        </div>
      </div>
      <div className="footer-low">
        <p className="read">{t("Your pictures are private unless you share them.")}</p>
        <p className="read">{t("Shared pictures are checked first and can be reported by anyone.")}</p>
        <span className="footer-links"><Link href="/help">{t("Help")}</Link><Link href="/privacy">{t("Privacy")}</Link><a href="/llms.txt">llms.txt</a></span>
      </div>
      <Wordmark />
    </footer>
  );
}
