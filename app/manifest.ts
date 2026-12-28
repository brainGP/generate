import type { MetadataRoute } from "next";

const NAME = "Contour", ABOUT = "Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow.";

/** Lets phones add Contour to the home screen with its own icon and colours. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NAME, short_name: NAME, description: ABOUT,
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#f6f5f1", theme_color: "#f6f5f1",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
