import type { AreaKind, Detail, Polygonal } from "./geo";
import type { Person } from "./people";

/** Client-safe shapes. Photos carry ids only: images load through /api/photos/[id]. */
export type PhotoDTO = { id: string; alt: string | null; position: number; hasThumb: boolean };

export type PinDTO = {
  id: string;
  person: Person;
  year: number;
  month: number | null;
  day: number | null;
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  ongoing: boolean;
  /** Place in the person's timeline (date order, adjusted by hand for overlaps). */
  position: number;
  lat: number;
  lng: number;
  placeName: string | null;
  title: string | null;
  description: string | null;
  detail: Detail;
  areaKind: AreaKind;
  areaRadiusM: number | null;
  areaGeojson: Polygonal | null;
  createdAt: string;
  photos: PhotoDTO[];
};

export type DiaryEntryDTO = {
  id: string;
  title: string | null;
  entryDate: string | null;
  body: string;
  position: number;
};

export type SiteSettingsDTO = { siteTitle: string; introText: string; diaryVisible: boolean };

export function photoUrl(id: string, size: "full" | "thumb" = "full") {
  return size === "thumb" ? `/api/photos/${id}?size=thumb` : `/api/photos/${id}`;
}

export function pinHeading(p: Pick<PinDTO, "title" | "placeName">) {
  return p.title?.trim() || p.placeName?.trim() || "Untitled";
}
