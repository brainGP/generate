import { ENTRIES, TOPICS, type Entry } from "./data";

/**
 * The helper's search: BM25 ranking over Contour's own help entries, in English and Mongolian at once.
 * No model and no network: words are split, common words dropped, endings trimmed, and small typos forgiven.
 * Runs the same in the browser and in tests, in well under a millisecond per question.
 */

const STOP = new Set((
  "a an the is are am was be been to of in on at for and or i you my me mine it its this that these those do does did how what why when where who whom which " +
  "can could should would will shall may might must with from your yours there here we our us so if not no yes get got use using about into than then them they " +
  "have has had just also very much many more most some any all one there's it's i'm don't can't dont cant please tell want need way thing things make made " +
  "би чи та бид миний чиний таны юу юуг яаж яагаад вэ бэ уу үү юм бол ба болон эсвэл энэ тэр эдгээр тэдгээр гэж гэсэн байна байх байдаг болох хэрхэн ямар " +
  "хаана хэзээ хэн нь ч л дээр доор их бага ийм тийм мөн гэхдээ хэрэв надад танд үед тул болно хэрэгтэй"
).split(" "));

const CYRILLIC = /[\u0400-\u04ff]/;

/** One word to the form it is indexed under: English endings trimmed, Mongolian words cut to their first letters, since endings stack onto the stem. */
export function stem(word: string): string {
  if (CYRILLIC.test(word)) return word.length > 5 ? word.slice(0, 5) : word;
  for (const [end, put] of [["ies", "y"], ["ing", ""], ["edly", ""], ["ed", ""], ["es", ""], ["ly", ""], ["s", ""]] as const)
    if (word.endsWith(end) && word.length - end.length >= 3) return word.slice(0, -end.length) + put;
  return word;
}

/** Words of a text, lower case, without punctuation and without common words. */
export function words(text: string): string[] {
  return text.normalize("NFKC").toLowerCase().replace(/[’']/g, "'").split(/[^\p{L}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, "")).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
}

type Doc = { entry: Entry; tf: Map<string, number>; len: number };
const FIELDS = (e: Entry): [string, number][] => [
  [`${e.en[0]} ${e.mn[0]}`, 3], [e.kw ?? "", 2], [`${TOPICS[e.topic][0]} ${TOPICS[e.topic][1]}`, 1], [`${e.en[1]} ${e.mn[1]}`, 1],
];

let index: { docs: Doc[]; df: Map<string, number>; avg: number; vocab: string[] } | null = null;
function build() {
  const docs: Doc[] = ENTRIES.map((entry) => {
    const tf = new Map<string, number>();
    let len = 0;
    for (const [text, weight] of FIELDS(entry)) for (const w of words(text)) { tf.set(w, (tf.get(w) ?? 0) + weight); len += weight; }
    return { entry, tf, len };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  return { docs, df, avg: docs.reduce((a, d) => a + d.len, 0) / docs.length, vocab: [...df.keys()] };
}

/** At most one letter added, dropped, swapped or changed per four letters, so "pencl" still finds "pencil". */
function near(a: string, b: string, limit: number): boolean {
  if (Math.abs(a.length - b.length) > limit) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > limit) return false;
    prev = row;
  }
  return prev[b.length] <= limit;
}

/** Words of a question as the index knows them; an unknown word becomes the closest known one, if there is one. */
function known(text: string): string[] {
  const ix = (index ??= build());
  return words(text).flatMap((w) => {
    if (ix.df.has(w)) return [w];
    if (w.length < 4) return [];
    const limit = w.length >= 8 ? 2 : 1, close = ix.vocab.find((v) => v[0] === w[0] && near(w, v, limit));
    return close ? [close] : [];
  });
}

export type Hit = { entry: Entry; score: number };

/** Entries ranked for a question, best first. Empty when nothing matches. */
export function search(question: string, limit = 4): Hit[] {
  const ix = (index ??= build()), terms = [...new Set(known(question))], n = ix.docs.length, k1 = 1.2, b = 0.75;
  if (!terms.length) return [];
  return ix.docs.map((d) => {
    let score = 0;
    for (const t of terms) {
      const f = d.tf.get(t);
      if (!f) continue;
      const df = ix.df.get(t)!, idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / ix.avg)));
    }
    return { entry: d.entry, score };
  }).filter((h) => h.score > 0).sort((x, y) => y.score - x.score).slice(0, limit);
}

/** Short replies that need no search. */
const END = "(?=$|[\\s!?.,])";
const GREET = new RegExp(`^(hi|hello|hey|yo|good (morning|evening|afternoon)|сайн( уу| байна уу)?|сайнуу|мэнд)${END}`, "iu");
const THANKS = new RegExp(`^(thanks?|thank you|thx|ty|cheers|баярлалаа|баярлаа|гайхалтай|ok|okay|ойлголоо|за)${END}`, "iu");

export type Reply =
  | { kind: "answer"; entry: Entry; related: Entry[] }
  | { kind: "unsure"; suggestions: Entry[] }
  | { kind: "greeting" | "thanks"; suggestions: Entry[] };

/** Below this the best match is a guess, so the helper says it is not sure and offers topics instead. */
export const CONFIDENT = 2.2;
export const STARTERS = ["insert", "methods", "grades", "help-fades", "code", "private"];
const starters = () => STARTERS.map((id) => ENTRIES.find((e) => e.id === id)!);

/** What the helper says to a question. */
export function reply(question: string): Reply {
  const q = question.trim();
  if (GREET.test(q) && q.split(/\s+/).length <= 4) return { kind: "greeting", suggestions: starters() };
  if (THANKS.test(q) && q.split(/\s+/).length <= 4) return { kind: "thanks", suggestions: [] };
  const hits = search(q);
  if (!hits.length || hits[0].score < CONFIDENT) return { kind: "unsure", suggestions: hits.length ? hits.slice(0, 3).map((h) => h.entry) : starters().slice(0, 3) };
  return { kind: "answer", entry: hits[0].entry, related: hits.slice(1).filter((h) => h.score >= hits[0].score * 0.5).slice(0, 2).map((h) => h.entry) };
}
