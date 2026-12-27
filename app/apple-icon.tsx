import { ImageResponse } from "next/og";

// The home-screen icon on iPhone and iPad, which cannot use the SVG icon.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#e9fe79" }}>
        <svg width="180" height="180" viewBox="0 0 64 64"><path d="M44 21A17 17 0 1 0 44 43" fill="none" stroke="#1d1717" strokeWidth="9" strokeLinecap="round" /></svg>
      </div>
    ),
    size,
  );
}
