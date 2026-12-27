import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { InsertProvider } from "@/components/insert/provider";
import { LangProvider } from "@/components/site/lang";
import { Nav } from "@/components/site/nav";
import { getLang } from "@/lib/i18n/server";
import "./globals.css";

// Served from this site, so it needs no outside request and fits the content policy. Cyrillic is for Mongolian.
const sans = Geist({ subsets: ["latin", "cyrillic"], variable: "--font-sans", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return {
    title: { default: `Contour: ${t("learn to draw any image")}`, template: "%s, Contour" },
    description: t("Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow."),
  };
}
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f5f1" }, { media: "(prefers-color-scheme: dark)", color: "#131211" }],
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, words } = await getLang();
  return <html lang={lang} className={sans.variable}><body><LangProvider lang={lang} words={words}><InsertProvider><Nav />{children}</InsertProvider></LangProvider></body></html>;
}
