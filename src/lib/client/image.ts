/**
 * Prepares a photo in the browser before upload:
 * HEIC → JPEG, kept upright using its EXIF orientation, resized to at most 2000 px
 * on the long edge, plus a 480 px thumbnail for pins and the timeline.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export function isHeicFile(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

/** Returns an error message, or null if the file can be used. */
export function checkPhotoFile(file: File): string | null {
  const typeOk = OK_TYPES.includes(file.type.toLowerCase()) || isHeicFile(file);
  if (!typeOk) return `${file.name}: only JPEG, PNG, WebP or HEIC photos`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: larger than 10 MB`;
  return null;
}

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // "from-image" applies the EXIF orientation.
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    // Fallback: <img> also honours EXIF orientation in current browsers.
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function render(src: ImageBitmap | HTMLImageElement, maxEdge: number, quality: number): Promise<Blob> {
  const w0 = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h0 = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxEdge / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; // transparent PNGs become white, not black
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process photo"))), "image/jpeg", quality),
  );
}

export async function preparePhoto(file: File): Promise<{ full: Blob; thumb: Blob }> {
  let source: Blob = file;
  if (isHeicFile(file)) {
    const { heicTo } = await import("heic-to");
    source = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
  }
  const img = await decode(source);
  try {
    const full = await render(img, 2000, 0.86);
    const thumb = await render(img, 480, 0.8);
    return { full, thumb };
  } finally {
    if ("close" in img) img.close();
  }
}

/** Preview URL for the form (HEIC is converted first, since most browsers cannot show it). */
export async function previewUrl(file: File): Promise<string> {
  if (!isHeicFile(file)) return URL.createObjectURL(file);
  const { thumb } = await preparePhoto(file);
  return URL.createObjectURL(thumb);
}
