import { getDb } from "@/db";
import { pins } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { getPin, listPins, placePinByDate } from "@/lib/data";
import { isPerson } from "@/lib/people";
import { firstIssue, normalizeArea, pinCreateSchema } from "@/lib/validation";

export async function GET(req: Request) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  const person = new URL(req.url).searchParams.get("person");
  if (person && !isPerson(person)) return jsonError(400, "Unknown person");
  return Response.json({ pins: await listPins(person && isPerson(person) ? person : undefined) });
}

export async function POST(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = pinCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  const data = parsed.data.ongoing ? { ...parsed.data, endYear: null, endMonth: null, endDay: null } : parsed.data;
  const [row] = await getDb().insert(pins).values(normalizeArea(data)).returning({ id: pins.id });
  await placePinByDate(row.id);
  return Response.json({ pin: await getPin(row.id) }, { status: 201 });
}
