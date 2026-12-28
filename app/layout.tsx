import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Helper } from "@/components/help/helper";
import { InsertProvider } from "@/components/insert/provider";
import { LangProvider } from "@/components/site/lang";
import { Nav } from "@/components/site/nav";
import { getLang } from "@/lib/i18n/server";
import { isLive, siteUrl } from "@/lib/site";
import "./globals.css";

// Served from this site, so it needs no outside request and fits the content policy. Cyrillic is for Mongolian.
const sans = Geist({ subsets: ["latin", "cyrillic"], variable: "--font-sans", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getLang();
  const title = `Contour: ${t("learn to draw any image")}`, description = t("Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow.");
  return {
    metadataBase: siteUrl(), applicationName: "Contour",
    title: { default: title, template: "%s, Contour" }, description,
    // Shared links show this title, text and the picture in app/opengraph-image.tsx.
    openGraph: { type: "website", siteName: "Contour", title, description, locale: lang === "mn" ? "mn_MN" : "en_US" },
    twitter: { card: "summary_large_image", title, description },
    formatDetection: { telephone: false, email: false, address: false },
    // Previews and local runs stay out of search results.
    ...(!isLive() && { robots: { index: false, follow: false } }),
  };
}
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f5f1" }, { media: "(prefers-color-scheme: dark)", color: "#131211" }],
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, words } = await getLang();
  return <html lang={lang} className={sans.variable}><body><LangProvider lang={lang} words={words}><InsertProvider><Nav />{children}<Helper /></InsertProvider></LangProvider></body></html>;
}
