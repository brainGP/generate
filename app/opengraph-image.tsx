import { ImageResponse } from "next/og";

// The picture shown when a link to Contour is shared in a chat or on social media. Drawn once, at build time.
export const alt = "Contour: learn to draw any image, step by step";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#e9fe79", color: "#1d1717", padding: 80 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <svg width="120" height="120" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#1d1717" /><path d="M44 21A17 17 0 1 0 44 43" fill="none" stroke="#e9fe79" strokeWidth="9" strokeLinecap="round" /></svg>
          <div style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>Contour</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 92, fontWeight: 700, lineHeight: 1, letterSpacing: -4 }}>Insert any image.</div>
          <div style={{ fontSize: 92, fontWeight: 700, lineHeight: 1, letterSpacing: -4 }}>Learn to draw exactly that.</div>
          <div style={{ fontSize: 34, opacity: 0.7, marginTop: 10 }}>Step by step, from the first frame to the last shadow.</div>
        </div>
      </div>
    ),
    size,
  );
}
