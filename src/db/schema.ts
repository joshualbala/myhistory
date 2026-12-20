import { sql } from "drizzle-orm";
import {
  check,
  date,
  doublePrecision,
  index,
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** How far the map zooms in for a pin. */
export const detailEnum = pgEnum("pin_detail", ["country", "region", "city", "neighborhood", "address"]);
/** Optional highlighted area around a pin. */
export const areaKindEnum = pgEnum("pin_area_kind", ["none", "circle", "shape"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** The globe's panels (Mom, Dad, Me, or anyone the editor adds). */
export const people = pgTable("people", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** a key of the color palette in src/lib/palette.ts */
  color: text("color").notNull(),
  /** order of the panel switch */
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
});

export const pins = pgTable(
  "pins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    month: integer("month"),
    day: integer("day"),
    /** Optional end of a time range, at any precision (year, month, day). */
    endYear: integer("end_year"),
    endMonth: integer("end_month"),
    endDay: integer("end_day"),
    /** A range that is still going ("2015 – present"). */
    ongoing: boolean("ongoing").notNull().default(false),
    /** Place in the person's timeline. New and re-dated pins are slotted in by date; overlapping ones can be reordered by hand. */
    position: integer("position").notNull().default(0),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    placeName: text("place_name"),
    title: text("title"),
    description: text("description"),
    detail: detailEnum("detail").notNull().default("city"),
    areaKind: areaKindEnum("area_kind").notNull().default("none"),
    areaRadiusM: integer("area_radius_m"),
    /** GeoJSON Polygon or MultiPolygon (an outline from place search). */
    areaGeojson: jsonb("area_geojson"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("pins_person_idx").on(t.personId, t.position),
    check("pins_month_range", sql`${t.month} is null or (${t.month} between 1 and 12)`),
    check("pins_day_range", sql`${t.day} is null or (${t.day} between 1 and 31)`),
    check("pins_day_needs_month", sql`${t.day} is null or ${t.month} is not null`),
    check("pins_end_month_range", sql`${t.endMonth} is null or (${t.endMonth} between 1 and 12)`),
    check("pins_end_day_range", sql`${t.endDay} is null or (${t.endDay} between 1 and 31)`),
    check("pins_end_day_needs_month", sql`${t.endDay} is null or ${t.endMonth} is not null`),
    check("pins_end_month_needs_year", sql`${t.endMonth} is null or ${t.endYear} is not null`),
    check("pins_ongoing_no_end", sql`not ${t.ongoing} or ${t.endYear} is null`),
    check("pins_lat_range", sql`${t.lat} between -90 and 90`),
    check("pins_lng_range", sql`${t.lng} between -180 and 180`),
    check("pins_area_radius_range", sql`${t.areaRadiusM} is null or (${t.areaRadiusM} between 50 and 1000000)`),
  ],
);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pinId: uuid("pin_id")
      .notNull()
      .references(() => pins.id, { onDelete: "cascade" }),
    blobPath: text("blob_path").notNull(),
    thumbPath: text("thumb_path"),
    alt: text("alt"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("photos_pin_idx").on(t.pinId)],
);

export const diaryEntries = pgTable("diary_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title"),
  entryDate: date("entry_date", { mode: "string" }),
  body: text("body").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const siteSettings = pgTable(
  "site_settings",
  {
    id: integer("id").primaryKey().default(1),
    siteTitle: text("site_title").notNull(),
    introText: text("intro_text").notNull(),
    /** Off: the teacher (viewer) cannot see or open the diary. The editor always can. */
    diaryVisible: boolean("diary_visible").notNull().default(true),
  },
  (t) => [check("site_settings_single_row", sql`${t.id} = 1`)],
);

export type PinRow = typeof pins.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;
export type DiaryRow = typeof diaryEntries.$inferSelect;
