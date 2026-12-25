import type { Recognition } from "@/lib/vision/recognise";

/** Decides whether a picture may appear in the public gallery. Anything unchecked stays private. */
export function sharingCheck(r: Pick<Recognition, "unsafe" | "faces">): { shareable: boolean; note: string | null } {
  const no = (note: string) => ({ shareable: false, note });
  if (r.unsafe === null || r.faces === null) return no("This picture could not be checked, so it stays private.");
  if (!(r.unsafe <= 0.3)) return no("This picture may contain nudity, so it stays private.");
  if (r.faces.length) return no("This picture shows someone's face, so it stays private. That protects people who did not agree to be shown.");
  return { shareable: true, note: null };
}
