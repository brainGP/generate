import type { Metadata, Viewport } from "next";
import { InsertProvider } from "@/components/insert/provider";
import { LangProvider } from "@/components/site/lang";
import { Nav } from "@/components/site/nav";
import { getLang } from "@/lib/i18n/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return {
    title: { default: `Contour: ${t("learn to draw any image")}`, template: "%s, Contour" },
    description: t("Insert any image and learn to draw exactly that, step by step, from the first frame to the last shadow."),
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f9f9f9" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, words } = await getLang();
  return <html lang={lang}><body><LangProvider lang={lang} words={words}><InsertProvider><Nav />{children}</InsertProvider></LangProvider></body></html>;
}
