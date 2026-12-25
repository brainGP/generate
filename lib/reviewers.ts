export type Reviewer = { name: string; key: string };

/** `ADMIN_KEY` is one reviewer. `REVIEWERS` adds more as `Name:key, Name:key`. Keys under 16 characters could be guessed, so they do not count. */
export function reviewersFrom(env: Record<string, string | undefined>): Reviewer[] {
  const more = (env.REVIEWERS ?? "").split(",").map((s) => { const i = s.indexOf(":"); return { name: s.slice(0, Math.max(0, i)).trim().slice(0, 40), key: s.slice(i + 1).trim() }; });
  return [{ name: "Owner", key: env.ADMIN_KEY?.trim() ?? "" }, ...more].filter((r, i, l) => r.name && r.key.length >= 16 && l.findIndex((o) => o.key === r.key) === i);
}
