import { getOwner } from "@/lib/guard";
import { typeOf } from "@/lib/create";
import { reviewer } from "@/lib/admin";
import { findImage, findReviewImage } from "@/lib/lessons";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  // Reviewers must be able to see a picture that is waiting for approval.
  const image = (await findImage(id, await getOwner())) ?? ((await reviewer()) ? await findReviewImage(id) : null);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": typeOf(image), "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
