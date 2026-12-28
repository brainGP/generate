import { ENTRIES, TOPICS, type TopicId } from "@/lib/help/data";
import { siteUrl } from "@/lib/site";

// A plain-text guide for AI assistants and answer engines (the llms.txt convention): what Contour is, its main pages,
// and every help answer. Made once per deployment from the same entries as the help page.
export const dynamic = "force-static";

export function GET() {
  const at = (path: string) => new URL(path, siteUrl()).href;
  const topics = Object.keys(TOPICS) as TopicId[];
  const text = [
    "# Contour",
    "",
    "> Contour is a free website that teaches anyone to draw any picture they insert, step by step. It finds the lines, shapes and shadows in the picture itself, with no outside AI service, and teaches them in one of three ways: big to small, square by square (the grid method), or light and dark. It works in English and Mongolian, needs no account, and keeps pictures private unless they are shared.",
    "",
    "## Main pages",
    "",
    `- [Home and gallery](${at("/")}): insert a picture, or open an example lesson`,
    `- [Insert a picture](${at("/new")}): start a new lesson from your own image`,
    `- [Practice](${at("/practice")}): seven short exercises for measuring, blocking in, contours, ellipses, small marks, even tone and five greys`,
    `- [Help](${at("/help")}): every question below, on one page`,
    `- [Privacy](${at("/privacy")}): what is kept, for how long, and how to remove it`,
    "",
    ...topics.flatMap((id) => [`## ${TOPICS[id][0]}`, "", ...ENTRIES.filter((e) => e.topic === id).flatMap((e) => [`### ${e.en[0]}`, "", e.en[1], `Source: ${at(`/help#${e.id}`)}`, ""])]),
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
