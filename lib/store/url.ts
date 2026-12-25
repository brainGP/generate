/** Reads the MongoDB address from either common name and ignores anything that is not MongoDB. */
export function mongoUrl(env: Record<string, string | undefined> = process.env): string | null {
  for (const name of ["MONGODB_URI", "DATABASE_URL", "MONGODB_URL"]) {
    const v = env[name]?.trim().replace(/^["']|["']$/g, "");
    if (v && /^mongodb(\+srv)?:\/\//.test(v)) return v;
  }
  return null;
}
