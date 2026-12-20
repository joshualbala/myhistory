import { getDb } from "@/db";
import { diaryEntries } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { diaryHiddenFor, listDiary, nextDiaryPosition, toDiaryDTO } from "@/lib/data";
import { diarySchema, firstIssue } from "@/lib/validation";

export async function GET(req: Request) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  if (await diaryHiddenFor(auth.role)) return jsonError(404, "Not found");
  return Response.json({ entries: await listDiary() });
}

export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = diarySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  const [row] = await getDb()
    .insert(diaryEntries)
    .values({ ...parsed.data, position: await nextDiaryPosition() })
    .returning();
  return Response.json({ entry: toDiaryDTO(row) }, { status: 201 });
}
