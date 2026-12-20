import { z } from "zod";
import { guard, jsonError } from "@/lib/auth";
import { deletePerson, getPerson, photoPathsForPerson, updatePerson } from "@/lib/data";
import { removeFiles } from "@/lib/storage";
import { firstIssue, personUpdateSchema } from "@/lib/validation";

async function personId(ctx: RouteContext<"/api/people/[id]">) {
  const { id } = await ctx.params;
  return z.uuid().safeParse(id).success ? id : null;
}

/** Body: { name?, color? }. Renames or recolors a panel. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/people/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await personId(ctx);
  if (!id || !(await getPerson(id))) return jsonError(404, "Panel not found");
  const parsed = personUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  return Response.json({ person: await updatePerson(id, parsed.data) });
}

/** Removes a panel with all of its pins and their photos. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/people/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await personId(ctx);
  if (!id || !(await getPerson(id))) return jsonError(404, "Panel not found");
  const files = await photoPathsForPerson(id);
  await deletePerson(id);
  try {
    await removeFiles(files);
  } catch (e) {
    console.error("Could not delete some photo files", e);
  }
  return Response.json({ ok: true });
}
