/** A number from the environment, or the default when it is missing or not a number. */
export const limit = (name: string, fallback: number) => {
  const v = process.env[name]?.trim(), n = Number(v);
  return v && Number.isFinite(n) ? n : fallback;
};
