/** No I, L, O or U: they are easily misread on paper. */
export const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const spaced = (code: string) => code.match(/.{4}/g)!.join("-");
/** Accepts small letters, spaces, and the usual slips such as O for 0. Null when it cannot be a code. */
export function cleanCode(given: string): string | null {
  const s = given.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return s.length === 16 && [...s].every((c) => LETTERS.includes(c)) ? s : null;
}
