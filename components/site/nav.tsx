"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInsert } from "@/components/insert/provider";

export function Nav() {
  const path = usePathname(), { pick } = useInsert();
  return (
    <header className="nav">
      <Link href="/" data-quiet={path !== "/"} aria-current={path === "/" ? "page" : undefined}>Contour</Link>
      <button onClick={() => pick()} data-quiet={path !== "/new" && path !== "/"}>Insert image</button>
    </header>
  );
}
