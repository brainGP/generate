/** English text is its own key, so the code reads normally and a missing translation falls back to English. */
export const LANGS = ["en", "mn"] as const;
export type Lang = (typeof LANGS)[number];
export type Words = Record<string, string>;
export type T = (text: string, values?: Record<string, string | number>) => string;

export const LANG_COOKIE = "contour_lang";
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

/** A translator. `{name}` in a text is replaced with the value of that name. */
export const translator = (words: Words | null): T => (text, values) => {
  const said = words && Object.hasOwn(words, text) ? words[text] : text;
  return values ? said.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(values, name) ? String(values[name]) : all)) : said;
};
export const english = translator(null);

/** The visitor's own choice first, then what the browser asks for. */
export function pickLang(chosen: string | undefined, accept: string | null): Lang {
  if (isLang(chosen)) return chosen;
  const first = (accept ?? "").split(",").map((s) => { const [tag, q] = s.trim().split(";q="); return { tag: tag.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 }; }).sort((a, b) => b.q - a.q).find((x) => isLang(x.tag));
  return (first?.tag as Lang) ?? "en";
}
