import { getOwner } from "@/lib/guard";
import { isAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/ids";
import { findImage } from "@/lib/lessons";
import { getStore } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  // The operator must be able to see a picture that is waiting for approval.
  const image = (await findImage(id, await getOwner())) ?? (isUuid(id) && (await isAdmin()) ? await (await getStore())?.image(id) : null);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
