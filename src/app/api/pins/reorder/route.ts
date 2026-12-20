import { guard, jsonError } from "@/lib/auth";
import { listPins, reorderPins } from "@/lib/data";
import { findOrderProblem, formatPinRange } from "@/lib/dates";
import { pinHeading } from "@/lib/types";
import { pinReorderSchema } from "@/lib/validation";

/**
 * Body: { personId, ids } with all of that person's pins in the new timeline order.
 * Pins may only trade places when their dates could overlap.
 */
export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = pinReorderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid order");
  const { personId: person, ids } = parsed.data;

  const current = await listPins(person);
  const byId = new Map(current.map((p) => [p.id, p]));
  if (ids.length !== current.length || new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) {
    return jsonError(409, "The timeline changed. Reload and try again.");
  }
  const ordered = ids.map((id) => byId.get(id)!);
  const problem = findOrderProblem(ordered);
  if (problem) {
    return jsonError(
      400,
      `“${pinHeading(problem.earlier)}” (${formatPinRange(problem.earlier)}) comes before “${pinHeading(problem.later)}” (${formatPinRange(problem.later)}), so it can’t go after it`,
    );
  }
  await reorderPins(ids);
  return Response.json({ pins: await listPins(person) });
}
