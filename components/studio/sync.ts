import { METHOD_IDS, type MethodId } from "@/lib/engine/method";
import { isUuid } from "@/lib/ids";
import { dropProgress, loadProgress, slot, type Progress } from "./storage";

const url = (id: string, m: MethodId) => `/api/lessons/${id}/drawing?method=${m}`;

/** Returns null when stored, or a message to show. */
export async function push(id: string, m: MethodId, p: Progress, leaving = false): Promise<string | null> {
  const body = JSON.stringify({ ...p, at: p.at ?? 1 });
  try {
    // Browsers let only small requests finish after a page has closed.
    const r = await fetch(url(id, m), { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: leaving && body.length < 60_000 });
    return r.ok ? null : ((await r.json().catch(() => null))?.error ?? "That did not work. Try again.");
  } catch { return "No connection. Check your network and try again."; }
}
export async function pull(id: string, m: MethodId): Promise<Progress | null> {
  try { const r = await fetch(url(id, m)); return r.status === 200 ? ((await r.json()) as Progress) : null; } catch { return null; }
}

/** Sends every drawing of a saved lesson in this browser. Returns how many could not be stored; `forget` removes the stored ones here. */
export async function pushAll(forget = false): Promise<number> {
  let failed = 0, ids: string[] = [];
  try { ids = [...new Set(Object.keys(localStorage).filter((k) => k.startsWith("contour:progress:")).map((k) => k.slice(17, 53)))].filter(isUuid); } catch { return 0; }
  const done: string[] = [];
  for (const id of ids) for (const m of METHOD_IDS) {
    const p = loadProgress(slot(id, m));
    if (!p?.ink.length) { if (p) done.push(slot(id, m)); continue; }
    const r = await fetch(url(id, m), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...p, at: p.at ?? 1 }) }).catch(() => null);
    // 404: someone else's public lesson, which has no place on the server. Its drawing stays in this browser.
    if (r?.ok) done.push(slot(id, m)); else if (r?.status !== 404) failed++;
  }
  if (forget && !failed) done.forEach(dropProgress);
  return failed;
}
