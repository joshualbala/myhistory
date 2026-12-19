import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { photos } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { readFileStream, removeFiles } from "@/lib/storage";

async function findPhoto(ctx: RouteContext<"/api/photos/[id]">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb().select().from(photos).where(eq(photos.id, id));
  return row ?? null;
}

/** Streams a photo to a signed-in user. The storage URL never reaches the browser. */
export async function GET(req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  const photo = await findPhoto(ctx);
  if (!photo) return jsonError(404, "Photo not found");
  const wantThumb = new URL(req.url).searchParams.get("size") === "thumb";
  const path = wantThumb && photo.thumbPath ? photo.thumbPath : photo.blobPath;
  const file = await readFileStream(path);
  if (!file) return jsonError(404, "Photo file missing");
  return new Response(file.body as BodyInit, {
    headers: {
      "Content-Type": file.contentType,
      // Private: browsers may keep it, shared caches may not. Photo ids never change content.
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Robots-Tag": "noindex",
    },
  });
}

const patchSchema = z.object({ alt: z.string().max(300).nullable() });

export async function PATCH(req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const photo = await findPhoto(ctx);
  if (!photo) return jsonError(404, "Photo not found");
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid caption");
  const alt = parsed.data.alt?.trim() || null;
  await getDb().update(photos).set({ alt }).where(eq(photos.id, photo.id));
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const photo = await findPhoto(ctx);
  if (!photo) return jsonError(404, "Photo not found");
  await getDb().delete(photos).where(eq(photos.id, photo.id));
  try {
    await removeFiles([photo.blobPath, photo.thumbPath ?? ""]);
  } catch (e) {
    console.error("Could not delete photo file", e);
  }
  return Response.json({ ok: true });
}
