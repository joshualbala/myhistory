import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { diaryEntries } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { diaryHiddenFor, getDiary, toDiaryDTO } from "@/lib/data";
import { diaryUpdateSchema, firstIssue } from "@/lib/validation";

async function entryId(ctx: RouteContext<"/api/diary/[id]">) {
  const { id } = await ctx.params;
  return z.uuid().safeParse(id).success ? id : null;
}

export async function GET(req: Request, ctx: RouteContext<"/api/diary/[id]">) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  if (await diaryHiddenFor(auth.role)) return jsonError(404, "Not found");
  const id = await entryId(ctx);
  const entry = id && (await getDiary(id));
  if (!entry) return jsonError(404, "Entry not found");
  return Response.json({ entry });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/diary/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await entryId(ctx);
  if (!id) return jsonError(404, "Entry not found");
  const parsed = diaryUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  const updates = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  if (!Object.keys(updates).length) return jsonError(400, "Nothing to change");
  const [row] = await getDb().update(diaryEntries).set(updates).where(eq(diaryEntries.id, id)).returning();
  if (!row) return jsonError(404, "Entry not found");
  return Response.json({ entry: toDiaryDTO(row) });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/diary/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await entryId(ctx);
  if (!id) return jsonError(404, "Entry not found");
  const deleted = await getDb().delete(diaryEntries).where(eq(diaryEntries.id, id)).returning({ id: diaryEntries.id });
  if (!deleted.length) return jsonError(404, "Entry not found");
  return Response.json({ ok: true });
}
