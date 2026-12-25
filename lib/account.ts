import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { clearOwner, ensureOwner, getOwner, setOwner } from "./guard";
import { lastDay } from "./lessons";
import { getStore } from "./store";
import { cleanCode, LETTERS, spaced } from "./code";

/** A code has 80 random bits, so a plain hash is enough: it cannot be guessed or looked up. */
const hash = (code: string) => createHash("sha256").update(`contour-code-v1:${code}`).digest("hex");
const fresh = () => Array.from(randomBytes(16), (b) => LETTERS[b % 32]).join("");

export async function accountState(): Promise<{ code: boolean } | null> {
  const store = await getStore(), owner = await getOwner();
  return store ? { code: owner !== null && (await store.hasCode(owner)) } : null;
}

/** Makes a code for this browser's lessons. A new code replaces the old one and signs out every other device. */
export async function makeCode(): Promise<string | null> {
  const store = await getStore();
  if (!store) return null;
  const code = fresh(), old = await ensureOwner(), again = await store.hasCode(old), owner = again ? crypto.randomUUID() : old;
  await store.saveCode(hash(code), owner);
  if (again) { await store.adopt(old, owner); await store.dropCodes(old); await setOwner(owner); }
  await store.expireOwn(owner, await lastDay(store, owner));
  return spaced(code);
}

/** Opens the lessons behind a code here. Lessons already made in this browser come along, unless they have a code of their own. */
export async function useCode(given: string): Promise<boolean> {
  const store = await getStore(), code = cleanCode(given), owner = code && store ? await store.codeOwner(hash(code)) : null;
  if (!store || !owner) return false;
  const here = await getOwner();
  if (here && here !== owner && !(await store.hasCode(here))) await store.adopt(here, owner);
  await store.expireOwn(owner, await lastDay(store, owner));
  await setOwner(owner);
  return true;
}

/** Only possible with a code. Without one the lessons could never be opened again. */
export async function leave(): Promise<boolean> {
  const store = await getStore(), owner = await getOwner();
  if (!store || !owner || !(await store.hasCode(owner))) return false;
  await clearOwner();
  return true;
}
