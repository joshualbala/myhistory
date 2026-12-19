import { z } from "zod";
import { getDb } from "@/db";
import { photos } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { getPin, getPinRow, nextPhotoPosition } from "@/lib/data";
import { detectImageType } from "@/lib/image-type";
import { removeFiles, storeFile } from "@/lib/storage";

// Photos are resized in the browser (max 2000 px) before upload, so they are small.
// Vercel limits request bodies to 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

async function readImage(v: FormDataEntryValue | null) {
  if (!v || typeof v === "string") return null;
  if (v.size > MAX_BYTES) throw new Error("Photo is too large after resizing");
  const bytes = new Uint8Array(await v.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) throw new Error("Only JPEG, PNG, WebP or HEIC photos are allowed");
  return { bytes, type };
}

/** Lists one pin's photos in carousel order: GET /api/photos?pinId=... */
export async function GET(req: Request) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  const pinId = new URL(req.url).searchParams.get("pinId") ?? "";
  const pin = z.uuid().safeParse(pinId).success ? await getPin(pinId) : null;
  if (!pin) return jsonError(404, "Pin not found");
  return Response.json({ photos: pin.photos });
}

/** Upload one photo (multipart: pinId, file, optional thumb and alt). Editor only. */
export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "Could not read the upload");
  }
  const pinId = String(form.get("pinId") ?? "");
  if (!z.uuid().safeParse(pinId).success || !(await getPinRow(pinId))) return jsonError(404, "Pin not found");

  let file, thumb;
  try {
    file = await readImage(form.get("file"));
    thumb = await readImage(form.get("thumb"));
  } catch (e) {
    return jsonError(400, (e as Error).message);
  }
  if (!file) return jsonError(400, "No photo was sent");
  const altRaw = form.get("alt");
  const alt = typeof altRaw === "string" && altRaw.trim() ? altRaw.trim().slice(0, 300) : null;

  const base = `pins/${pinId}/${crypto.randomUUID()}`;
  const blobPath = await storeFile(`${base}.${EXT[file.type]}`, Buffer.from(file.bytes), file.type);
  let thumbPath: string | null = null;
  try {
    if (thumb) thumbPath = await storeFile(`${base}-thumb.${EXT[thumb.type]}`, Buffer.from(thumb.bytes), thumb.type);
    const [row] = await getDb()
      .insert(photos)
      .values({ pinId, blobPath, thumbPath, alt, position: await nextPhotoPosition(pinId) })
      .returning();
    return Response.json(
      { photo: { id: row.id, alt: row.alt, position: row.position, hasThumb: Boolean(row.thumbPath) } },
      { status: 201 },
    );
  } catch (e) {
    await removeFiles([blobPath, thumbPath ?? ""]).catch(() => {});
    throw e;
  }
}
