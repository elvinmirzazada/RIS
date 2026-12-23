import { MAX_PHOTO_BYTES, savePhoto } from "@/lib/photos/photos";
import { getSession } from "@/lib/session";

const MULTIPART_OVERHEAD = 64 * 1024;

function fail(error: string, status: number) {
  return Response.json({ ok: false, error }, { status });
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request, ctx: RouteContext<"/scan/items/[id]/photos/upload">) {
  if (!sameOrigin(request)) return fail("Request refused.", 403);

  const user = await getSession();
  if (!user) return fail("Please sign in again.", 401);
  if (user.role !== "OPERATOR" && user.role !== "MERCHANT_ADMIN" && user.role !== "ADMIN") return fail("Not allowed.", 403);

  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_PHOTO_BYTES + MULTIPART_OVERHEAD) {
    return fail("That photo is larger than 4 MB.", 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Could not read the upload.", 400);
  }
  const shotType = form.get("shotType");
  const file = form.get("file");
  if (typeof shotType !== "string" || !(file instanceof File) || file.size === 0) {
    return fail("Choose a photo to upload.", 400);
  }
  if (file.size > MAX_PHOTO_BYTES) return fail("That photo is larger than 4 MB.", 413);

  const { id } = await ctx.params;
  const result = await savePhoto({
    itemId: id,
    actor: user,
    shotType,
    data: Buffer.from(await file.arrayBuffer()),
  });
  if (result.ok) return Response.json(result);
  const status =
    result.error === "Item not found." ? 404
    : result.error === "This item is already saved." ? 409
    : result.error === "That photo is larger than 4 MB." ? 413
    : result.error === "That file is not a photo." ? 415
    : 400;
  return fail(result.error, status);
}
