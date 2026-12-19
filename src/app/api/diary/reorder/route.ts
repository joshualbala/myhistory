import { guard, jsonError } from "@/lib/auth";
import { listDiary, reorderDiary } from "@/lib/data";
import { reorderSchema } from "@/lib/validation";

/** Body: { ids: string[] } in the new book order. */
export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = reorderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid order");
  await reorderDiary(parsed.data.ids);
  return Response.json({ entries: await listDiary() });
}
