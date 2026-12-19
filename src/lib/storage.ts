import { del, get, put } from "@vercel/blob";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { detectImageType } from "./image-type";

/**
 * Photo storage. In production this is a *private* Vercel Blob store: files are read
 * with the server token and streamed to signed-in users by /api/photos/[id].
 * Without BLOB_READ_WRITE_TOKEN (local development only), files go to ./.data/uploads.
 */
const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const LOCAL_DIR = path.join(process.cwd(), ".data", "uploads");

function assertLocalAllowed() {
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_UPLOADS) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not set");
  }
}

function localPath(p: string) {
  const full = path.join(LOCAL_DIR, p);
  if (!full.startsWith(LOCAL_DIR + path.sep)) throw new Error("Bad path");
  return full;
}

export async function storeFile(pathname: string, data: Buffer, contentType: string): Promise<string> {
  if (blobEnabled()) {
    const res = await put(pathname, data, {
      access: "private",
      contentType,
      addRandomSuffix: true,
    });
    return res.pathname;
  }
  assertLocalAllowed();
  const full = localPath(pathname);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return pathname;
}

export async function readFileStream(
  pathname: string,
): Promise<{ body: ReadableStream<Uint8Array> | Uint8Array; contentType: string } | null> {
  if (blobEnabled()) {
    const res = await get(pathname, { access: "private" });
    if (!res || res.statusCode !== 200) return null;
    return { body: res.stream, contentType: res.blob.contentType };
  }
  assertLocalAllowed();
  try {
    const buf = await readFile(localPath(pathname));
    const bytes = new Uint8Array(buf);
    return { body: bytes, contentType: detectImageType(bytes) ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

export async function removeFiles(pathnames: string[]) {
  const list = pathnames.filter(Boolean);
  if (!list.length) return;
  if (blobEnabled()) {
    await del(list);
    return;
  }
  await Promise.all(list.map((p) => rm(localPath(p), { force: true })));
}
