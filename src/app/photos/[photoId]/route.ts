import { readPhoto } from "@/lib/photos/photos";
import { getSession } from "@/lib/session";

export async function GET(_request: Request, ctx: RouteContext<"/photos/[photoId]">) {
  const user = await getSession();
  if (!user) return new Response("Not found", { status: 404 });
  const { photoId } = await ctx.params;
  const photo = await readPhoto({ photoId, actor: user });
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
