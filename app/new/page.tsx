import type { Metadata } from "next";
import { InsertPage } from "@/components/insert/insert-page";
import { getLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getLang()).t("New lesson") }; }
export default function Page() { return <InsertPage />; }
