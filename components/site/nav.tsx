"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInsert } from "@/components/insert/provider";
import { LangSwitch, useT } from "./lang";

export function Nav() {
  const path = usePathname(), { pick } = useInsert(), t = useT();
  return (
    <header className="nav">
      <Link href="/" data-quiet={path !== "/"} aria-current={path === "/" ? "page" : undefined}>Contour</Link>
      <nav aria-label={t("Main")}>
        <LangSwitch />
        <Link href="/practice" data-quiet={path !== "/practice" && path !== "/"} aria-current={path === "/practice" ? "page" : undefined}>{t("Practice")}</Link>
        <button onClick={() => pick()} data-quiet={path !== "/new" && path !== "/"}>{t("Insert image")}</button>
      </nav>
    </header>
  );
}
