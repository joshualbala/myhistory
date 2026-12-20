import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { diaryEntries, photos, pins, siteSettings, type PhotoRow, type PinRow } from "@/db/schema";
import { comparePinDates } from "./dates";
import { isPolygonal } from "./geo";
import type { Person } from "./people";
import type { Role } from "./session";
import type { DiaryEntryDTO, PhotoDTO, PinDTO, SiteSettingsDTO } from "./types";

export const DEFAULT_SETTINGS: SiteSettingsDTO = {
  siteTitle: "Our Family’s Migration Story",
  introText:
    "This is the story of how my family came to be where we are: the places Mom, Dad and I have lived, the journeys between them, and what I have written about it. Spin the globe to follow each of us, or open the diary to read my reflections.",
  diaryVisible: true,
};

/** Timeline order: the stored position, then date as a tie-breaker. */
const pinOrder = [
  asc(pins.person),
  asc(pins.position),
  asc(pins.year),
  sql`${pins.month} asc nulls first`,
  sql`${pins.day} asc nulls first`,
  asc(pins.createdAt),
];

function toPhotoDTO(p: PhotoRow): PhotoDTO {
  return { id: p.id, alt: p.alt, position: p.position, hasThumb: Boolean(p.thumbPath) };
}

function toPinDTO(p: PinRow, ph: PhotoRow[]): PinDTO {
  return {
    id: p.id,
    person: p.person,
    year: p.year,
    month: p.month,
    day: p.day,
    endYear: p.endYear,
    endMonth: p.endMonth,
    endDay: p.endDay,
    ongoing: p.ongoing,
    position: p.position,
    lat: p.lat,
    lng: p.lng,
    placeName: p.placeName,
    title: p.title,
    description: p.description,
    detail: p.detail,
    areaKind: p.areaKind,
    areaRadiusM: p.areaRadiusM,
    areaGeojson: isPolygonal(p.areaGeojson) ? p.areaGeojson : null,
    createdAt: p.createdAt.toISOString(),
    photos: ph
      .filter((x) => x.pinId === p.id)
      .sort((a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime())
      .map(toPhotoDTO),
  };
}

export async function listPins(person?: Person): Promise<PinDTO[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(pins)
    .where(person ? eq(pins.person, person) : undefined)
    .orderBy(...pinOrder);
  if (!rows.length) return [];
  const ph = await db
    .select()
    .from(photos)
    .where(inArray(photos.pinId, rows.map((r) => r.id)));
  return rows.map((r) => toPinDTO(r, ph));
}

async function setPinPositions(ids: string[]) {
  if (!ids.length) return;
  const cases = sql.join(
    ids.map((id, i) => sql`when ${id}::uuid then ${i}::int`),
    sql` `,
  );
  await getDb()
    .update(pins)
    .set({ position: sql`case ${pins.id} ${cases} else ${pins.position} end` })
    .where(inArray(pins.id, ids));
}

/**
 * Slots a new or re-dated pin into its person's timeline by start date: after every
 * pin that starts on or before it. Hand-made order among the others is kept.
 */
export async function placePinByDate(id: string) {
  const db = getDb();
  const [me] = await db.select().from(pins).where(eq(pins.id, id));
  if (!me) return;
  const others = (await db.select().from(pins).where(eq(pins.person, me.person)).orderBy(...pinOrder)).filter((p) => p.id !== id);
  let at = 0;
  others.forEach((p, i) => {
    if (comparePinDates(p, me) <= 0) at = i + 1;
  });
  const ids = others.map((p) => p.id);
  ids.splice(at, 0, id);
  await setPinPositions(ids);
}

/** Renumbers a person's timeline after a pin leaves it (deleted or moved to someone else). */
export async function compactPositions(person: Person) {
  const rows = await getDb().select({ id: pins.id }).from(pins).where(eq(pins.person, person)).orderBy(...pinOrder);
  await setPinPositions(rows.map((r) => r.id));
}

/** Saves a hand-made order (ids must be exactly the person's pins). */
export async function reorderPins(ids: string[]) {
  await setPinPositions(ids);
}

export async function getPin(id: string): Promise<PinDTO | null> {
  const db = getDb();
  const [row] = await db.select().from(pins).where(eq(pins.id, id));
  if (!row) return null;
  const ph = await db.select().from(photos).where(eq(photos.pinId, id));
  return toPinDTO(row, ph);
}

export async function getPinRow(id: string) {
  const [row] = await getDb().select().from(pins).where(eq(pins.id, id));
  return row ?? null;
}

export async function photoPathsForPin(pinId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ blobPath: photos.blobPath, thumbPath: photos.thumbPath })
    .from(photos)
    .where(eq(photos.pinId, pinId));
  return rows.flatMap((r) => [r.blobPath, r.thumbPath ?? ""]).filter(Boolean);
}

/** Sets photo positions to the order given (ids not on this pin are ignored). */
export async function reorderPhotos(pinId: string, ids: string[]) {
  if (!ids.length) return;
  const cases = sql.join(
    ids.map((id, i) => sql`when ${id}::uuid then ${i}::int`),
    sql` `,
  );
  await getDb()
    .update(photos)
    .set({ position: sql`case ${photos.id} ${cases} else ${photos.position} end` })
    .where(and(eq(photos.pinId, pinId), inArray(photos.id, ids)));
}

export async function nextPhotoPosition(pinId: string): Promise<number> {
  const [r] = await getDb()
    .select({ max: sql<number | null>`max(${photos.position})` })
    .from(photos)
    .where(eq(photos.pinId, pinId));
  return (r?.max ?? -1) + 1;
}

function toDiaryDTO(r: typeof diaryEntries.$inferSelect): DiaryEntryDTO {
  return { id: r.id, title: r.title, entryDate: r.entryDate, body: r.body, position: r.position };
}

export async function listDiary(): Promise<DiaryEntryDTO[]> {
  const rows = await getDb()
    .select()
    .from(diaryEntries)
    .orderBy(asc(diaryEntries.position), asc(diaryEntries.createdAt));
  return rows.map(toDiaryDTO);
}

export async function getDiary(id: string): Promise<DiaryEntryDTO | null> {
  const [r] = await getDb().select().from(diaryEntries).where(eq(diaryEntries.id, id));
  return r ? toDiaryDTO(r) : null;
}

export async function nextDiaryPosition(): Promise<number> {
  const [r] = await getDb().select({ max: sql<number | null>`max(${diaryEntries.position})` }).from(diaryEntries);
  return (r?.max ?? -1) + 1;
}

export async function reorderDiary(ids: string[]) {
  const cases = sql.join(
    ids.map((id, i) => sql`when ${id}::uuid then ${i}::int`),
    sql` `,
  );
  await getDb()
    .update(diaryEntries)
    .set({ position: sql`case ${diaryEntries.id} ${cases} else ${diaryEntries.position} end` })
    .where(inArray(diaryEntries.id, ids));
}

export { toDiaryDTO };

export async function getSettings(): Promise<SiteSettingsDTO> {
  const [r] = await getDb().select().from(siteSettings).where(eq(siteSettings.id, 1));
  return r ? { siteTitle: r.siteTitle, introText: r.introText, diaryVisible: r.diaryVisible } : DEFAULT_SETTINGS;
}

/** Saves the given settings; anything left out keeps its current value. */
export async function saveSettings(changes: Partial<SiteSettingsDTO>): Promise<SiteSettingsDTO> {
  const s = { ...(await getSettings()), ...changes };
  await getDb()
    .insert(siteSettings)
    .values({ id: 1, ...s })
    .onConflictDoUpdate({ target: siteSettings.id, set: s });
  return s;
}

/** True when the diary is switched off for this role (only the editor sees a hidden diary). */
export async function diaryHiddenFor(role: Role) {
  return role !== "editor" && !(await getSettings()).diaryVisible;
}
