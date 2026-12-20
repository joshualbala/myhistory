import { z } from "zod";
import { COLOR_KEYS } from "./people";
import { validatePinDates } from "./dates";
import { AREA_KINDS, DETAILS, isPolygonal } from "./geo";

/** Trims text; empty becomes null. */
const optText = (max: number) =>
  z
    .string()
    .max(max, `Keep this under ${max} characters`)
    .nullish()
    .transform((v) => {
      const t = v?.replace(/\r\n/g, "\n").trim();
      return t ? t : null;
    });

const optInt = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

const pinFields = {
  personId: z.uuid("Pick whose pin this is"),
  year: z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v) => (v === "" || v === null || v === undefined ? NaN : Number(v))),
  month: optInt,
  day: optInt,
  endYear: optInt,
  endMonth: optInt,
  endDay: optInt,
  ongoing: z.boolean(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  placeName: optText(300),
  title: optText(200),
  description: optText(20000),
  detail: z.enum(DETAILS),
  areaKind: z.enum(AREA_KINDS),
  areaRadiusM: z.number().int().min(50).max(1_000_000).nullish().transform((v) => v ?? null),
  areaGeojson: z
    .unknown()
    .nullish()
    .refine((v) => v == null || (isPolygonal(v) && JSON.stringify(v).length <= 300_000), "That area outline is not valid or is too large")
    .transform((v) => (v == null ? null : v)),
};

function checkDate(
  v: {
    year?: number;
    month?: number | null;
    day?: number | null;
    endYear?: number | null;
    endMonth?: number | null;
    endDay?: number | null;
    ongoing?: boolean;
  },
  ctx: z.RefinementCtx,
) {
  const err = validatePinDates({ ...v, year: Number.isNaN(v.year) ? "" : v.year });
  if (err) ctx.addIssue({ code: "custom", message: err, path: ["year"] });
}

export const pinCreateSchema = z
  .object({
    ...pinFields,
    ongoing: pinFields.ongoing.default(false),
    detail: pinFields.detail.default("city"),
    areaKind: pinFields.areaKind.default("none"),
  })
  .superRefine(checkDate);

/** Partial update. Date fields are re-checked by the route against the merged row. */
export const pinUpdateSchema = z
  .object(pinFields)
  .partial()
  .extend({ photoOrder: z.array(z.uuid()).max(200).optional() });

export const diarySchema = z.object({
  title: optText(200),
  entryDate: z
    .string()
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Date is not valid"),
  body: z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").replace(/\s+$/, ""))
    .refine((v) => v.trim().length > 0, "Write or paste some text first")
    .refine((v) => v.length <= 200_000, "This entry is too long"),
});

export const diaryUpdateSchema = z.object({
  title: diarySchema.shape.title.optional(),
  entryDate: diarySchema.shape.entryDate.optional(),
  body: diarySchema.shape.body.optional(),
});

export const reorderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(1000) });

export const pinReorderSchema = z.object({ personId: z.uuid(), ids: z.array(z.uuid()).min(1).max(1000) });

const personName = z.string().trim().min(1, "Name is required").max(40, "Keep the name under 40 characters");
export const personCreateSchema = z.object({ name: personName, color: z.enum(COLOR_KEYS, "Pick one of the colors") });
export const personUpdateSchema = personCreateSchema.partial();

export const settingsSchema = z
  .object({
    siteTitle: z.string().trim().min(1, "Title is required").max(120),
    introText: z.string().trim().max(5000),
    diaryVisible: z.boolean(),
  })
  .partial();

export function firstIssue(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Invalid input";
}

/** A circle needs a radius and an outline needs a shape; otherwise fall back sensibly. */
export function normalizeArea<T extends { areaKind: string; areaRadiusM: number | null; areaGeojson: unknown }>(a: T): T {
  if (a.areaKind === "circle" && !a.areaRadiusM) return { ...a, areaRadiusM: 1000 };
  if (a.areaKind === "shape" && !a.areaGeojson) return { ...a, areaKind: "none" };
  return a;
}
