"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";
import { english, LANG_COOKIE, translator, type Lang, type T, type Words } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; t: T }>({ lang: "en", t: english });
export const useT = () => useContext(Ctx).t;
export const useLang = () => useContext(Ctx).lang;

export function LangProvider({ lang, words, children }: { lang: Lang; words: Words | null; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: translator(words) }), [lang, words]);
  return <Ctx value={value}>{children}</Ctx>;
}

/** Names the other language in that language, so it can be found by the people who need it. */
export function LangSwitch() {
  const { lang } = useContext(Ctx), router = useRouter(), other = lang === "en" ? "mn" : "en";
  const change = () => { document.cookie = `${LANG_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  return <button className="lang" onClick={change} lang={other}>{other === "mn" ? "Монгол" : "English"}</button>;
}
