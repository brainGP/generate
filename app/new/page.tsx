import type { Metadata } from "next";
import { InsertPage } from "@/components/insert/insert-page";

export const metadata: Metadata = { title: "New lesson" };
export default function Page() { return <InsertPage />; }
