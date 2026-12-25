"use client";
import { useState } from "react";
import { useInsert } from "@/components/insert/provider";
import { Wordmark } from "./wordmark";

export function Footer() {
  const { pick } = useInsert(), [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked: nothing to confirm */ }
  };
  return (
    <footer className="footer">
      <div className="footer-top">
        <p className="read">Contour finds the lines that are already in your picture and teaches you to draw them in one of three ways: big to small, square by square, or light and dark.</p>
        <div>
          <button className="large" onClick={() => pick()}>Insert an image</button>
          <button className="large" onClick={copy} aria-live="polite">{copied ? "Link copied" : "Copy the link to Contour"}</button>
        </div>
      </div>
      <div className="footer-low">
        <p className="read">Your pictures are private unless you share them.</p>
        <p className="read">Shared pictures are checked first and can be reported by anyone.</p>
      </div>
      <Wordmark />
    </footer>
  );
}
