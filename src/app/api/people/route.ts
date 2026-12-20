import { guard, jsonError } from "@/lib/auth";
import { createPerson, listPeople } from "@/lib/data";
import { MAX_PEOPLE } from "@/lib/people";
import { firstIssue, personCreateSchema } from "@/lib/validation";

/** The globe's panels, in order. */
export async function GET(req: Request) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  return Response.json({ people: await listPeople() });
}

/** Body: { name, color }. Adds a panel at the end. */
export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = personCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  if ((await listPeople()).length >= MAX_PEOPLE) return jsonError(400, `There can be up to ${MAX_PEOPLE} panels`);
  return Response.json({ person: await createPerson(parsed.data) }, { status: 201 });
}
