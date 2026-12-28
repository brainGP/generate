import type { Metadata } from "next";
import { Practice } from "@/components/practice/practice";
import { STEP_IDS, type StepId } from "@/lib/engine/types";
import { getLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> { const { t } = await getLang(); return { title: t("Practice"), description: t("Seven short exercises for the skills behind every drawing."), alternates: { canonical: "/practice" } }; }
export default async function Page({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const on = (await searchParams).on;
  return <Practice wanted={STEP_IDS.includes(on as StepId) ? (on as StepId) : null} />;
}
