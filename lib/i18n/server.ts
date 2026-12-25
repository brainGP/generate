import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { LANG_COOKIE, pickLang, translator, type Lang, type T, type Words } from ".";
import { mn } from "./mn";

/** Words are sent to the browser only for visitors who need them. */
export const getLang = cache(async (): Promise<{ lang: Lang; words: Words | null; t: T }> => {
  const lang = pickLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language")), words = lang === "mn" ? mn : null;
  return { lang, words, t: translator(words) };
});
