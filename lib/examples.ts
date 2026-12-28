/**
 * Example lessons: original still lifes rendered by `scripts/examples` and added with `npm run examples`.
 * They are Contour's own pictures, always shown as examples, never as something a visitor made.
 */

/** Owner of every example. Not a cookie id, so nobody can ever be signed in as it. */
export const EXAMPLE_OWNER = "contour-examples";

/** Objects a still life can hold, by the English name used in titles. */
export const OBJECTS = ["Apple", "Pear", "Egg", "Lemon", "Ball", "Cube", "Book", "Mug", "Cup", "Bowl", "Bottle", "Vase", "Jar", "Candle"] as const;
export type ObjectName = (typeof OBJECTS)[number];

/** One object by name, two joined, and three or more named by the largest one. */
export function titleFor(names: readonly ObjectName[]): string {
  const [a, b] = names;
  if (names.length === 1) return a;
  if (names.length === 2) return `${a} and ${b.toLowerCase()}`;
  return `Still life with ${a.toLowerCase()}`;
}

/** Every title an example can have, so that each one is translated. */
export function allTitles(): string[] {
  const out: string[] = [];
  for (const a of OBJECTS) {
    out.push(titleFor([a]), titleFor([a, a, a]));
    for (const b of OBJECTS) if (b !== a) out.push(titleFor([a, b]));
  }
  return out;
}

/** The same number always gives the same id, so adding examples twice never makes copies. */
export function exampleId(n: number): string {
  let h = 0x811c9dc5 ^ n;
  const hex = Array.from({ length: 32 }, (_, i) => { h = Math.imul(h ^ (i + n * 131), 0x01000193) >>> 0; return (h >>> 24 & 15).toString(16); }).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
