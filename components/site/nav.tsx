"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInsert } from "@/components/insert/provider";
import { Icon } from "./icon";
import { LangSwitch, useT } from "./lang";

/** The app icon, drawn small: one contour stroke on citron. */
export function Mark() {
  return <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#e9fe79" /><path d="M44 21A17 17 0 1 0 44 43" fill="none" stroke="#1d1717" strokeWidth="9" strokeLinecap="round" /></svg>;
}

export function Nav() {
  const path = usePathname(), { pick } = useInsert(), t = useT(), here = (p: string) => (path === p ? "page" : undefined);
  return (
    <header className="nav">
      <Link href="/" className="brand" aria-label="Contour"><Mark /><span>Contour</span></Link>
      <nav className="nav-links" aria-label={t("Main")}>
        <Link href="/" aria-current={here("/")}><Icon name="image" size={16} />{t("Gallery")}</Link>
        <Link href="/practice" aria-current={here("/practice")}><Icon name="pencil" size={16} />{t("Practice")}</Link>
        <Link href="/help" className="nav-help" aria-current={here("/help")}><Icon name="help" size={16} />{t("Help")}</Link>
      </nav>
      <div className="nav-end">
        <LangSwitch />
        <button className="solid" onClick={() => pick()}><Icon name="upload" size={17} /><span className="label-long">{t("Insert image")}</span></button>
      </div>
    </header>
  );
}
