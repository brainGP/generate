import type { Metadata, Viewport } from "next";
import { InsertProvider } from "@/components/insert/provider";
import { Nav } from "@/components/site/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Contour: learn to draw any image", template: "%s, Contour" },
  description: "Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f9f9f9" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><InsertProvider><Nav />{children}</InsertProvider></body></html>;
}
