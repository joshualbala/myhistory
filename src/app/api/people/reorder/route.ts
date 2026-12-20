import { guard, jsonError } from "@/lib/auth";
import { listPeople, reorderPeople } from "@/lib/data";
import { reorderSchema } from "@/lib/validation";

/** Body: { ids } with every panel, in the new order of the panel switch. */
export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = reorderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid order");
  const current = await listPeople();
  const known = new Set(current.map((p) => p.id));
  const { ids } = parsed.data;
  if (ids.length !== current.length || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
    return jsonError(409, "The panels changed. Reload and try again.");
  }
  await reorderPeople(ids);
  return Response.json({ people: await listPeople() });
}
