import { guard, jsonError } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/data";
import { firstIssue, settingsSchema } from "@/lib/validation";

export async function GET(req: Request) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  return Response.json({ settings: await getSettings() });
}

export async function PUT(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const parsed = settingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  await saveSettings(parsed.data);
  return Response.json({ settings: parsed.data });
}
