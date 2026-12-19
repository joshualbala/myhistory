import { readFile } from "node:fs/promises";
import path from "node:path";
import { getSession } from "@/lib/auth";

/**
 * The map library's background worker. It is bundled by MapLibre as a separate
 * self-contained file, so it is served from node_modules (signed-in users only,
 * like everything else). next.config.ts makes sure Vercel ships the file.
 */
const WORKER = path.join(process.cwd(), "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
let cached: string | null = null;

export async function GET() {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  cached ??= await readFile(WORKER, "utf8");
  return new Response(cached, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
