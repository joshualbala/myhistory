import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { pins } from "@/db/schema";
import { guard, jsonError } from "@/lib/auth";
import { compactPositions, getPerson, getPin, getPinRow, photoPathsForPin, placePinByDate, reorderPhotos } from "@/lib/data";
import { validatePinDates } from "@/lib/dates";
import { removeFiles } from "@/lib/storage";
import { firstIssue, normalizeArea, pinUpdateSchema } from "@/lib/validation";

const idSchema = z.uuid();

async function pinId(ctx: RouteContext<"/api/pins/[id]">) {
  const { id } = await ctx.params;
  return idSchema.safeParse(id).success ? id : null;
}

export async function GET(req: Request, ctx: RouteContext<"/api/pins/[id]">) {
  const auth = await guard(req, "read");
  if (auth instanceof Response) return auth;
  const id = await pinId(ctx);
  const pin = id && (await getPin(id));
  if (!pin) return jsonError(404, "Pin not found");
  return Response.json({ pin });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/pins/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await pinId(ctx);
  const existing = id && (await getPinRow(id));
  if (!id || !existing) return jsonError(404, "Pin not found");

  const parsed = pinUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  const { photoOrder, ...fields } = parsed.data;

  // A range that is still going has no end date.
  if (fields.ongoing) Object.assign(fields, { endYear: null, endMonth: null, endDay: null });

  // Check the dates as they will be after this change.
  const dateKeys = ["year", "month", "day", "endYear", "endMonth", "endDay", "ongoing"] as const;
  const touchesDate = dateKeys.some((k) => fields[k] !== undefined);
  const merged = Object.fromEntries(dateKeys.map((k) => [k, fields[k] !== undefined ? fields[k] : existing[k]]));
  if (touchesDate) {
    const err = validatePinDates({ ...merged, year: Number.isNaN(merged.year) ? "" : merged.year });
    if (err) return jsonError(400, err);
  }
  const startMoved = (["year", "month", "day"] as const).some((k) => fields[k] !== undefined && fields[k] !== existing[k]);
  const personMoved = fields.personId !== undefined && fields.personId !== existing.personId;
  if (personMoved && !(await getPerson(fields.personId!))) return jsonError(400, "That panel no longer exists");

  const updates: Record<string, unknown> = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
  if (["areaKind", "areaRadiusM", "areaGeojson"].some((k) => k in updates)) {
    Object.assign(
      updates,
      normalizeArea({
        areaKind: (updates.areaKind as string | undefined) ?? existing.areaKind,
        areaRadiusM: "areaRadiusM" in updates ? (updates.areaRadiusM as number | null) : existing.areaRadiusM,
        areaGeojson: "areaGeojson" in updates ? updates.areaGeojson : existing.areaGeojson,
      }),
    );
  }
  if (Object.keys(updates).length) {
    await getDb().update(pins).set(updates).where(eq(pins.id, id));
  }
  // A new start date (or a new person) puts the pin back in date order.
  if (startMoved || personMoved) await placePinByDate(id);
  if (personMoved) await compactPositions(existing.personId);
  if (photoOrder?.length) await reorderPhotos(id, photoOrder);
  return Response.json({ pin: await getPin(id) });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/pins/[id]">) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const id = await pinId(ctx);
  const existing = id && (await getPinRow(id));
  if (!id || !existing) return jsonError(404, "Pin not found");
  const files = await photoPathsForPin(id);
  // Photo rows go with the pin (ON DELETE CASCADE); then the stored files are removed.
  await getDb().delete(pins).where(eq(pins.id, id));
  await compactPositions(existing.personId);
  try {
    await removeFiles(files);
  } catch (e) {
    console.error("Could not delete some photo files", e);
  }
  return Response.json({ ok: true });
}
