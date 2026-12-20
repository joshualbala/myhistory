"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { checkPhotoFile, preparePhoto, previewUrl } from "@/lib/client/image";
import { MONTH_NAMES, validatePinDates } from "@/lib/dates";
import {
  DEFAULT_RADIUS,
  DETAILS,
  DETAIL_LABEL,
  RADIUS_CHOICES,
  type AreaKind,
  type Detail,
  type Polygonal,
} from "@/lib/geo";
import { personInfo, type PersonDTO } from "@/lib/people";
import { photoUrl, type PhotoDTO, type PinDTO } from "@/lib/types";
import { useToast } from "../providers/Toast";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { PlaceSearch, loadOutline, type Place } from "./PlaceSearch";

export type PinFormTarget =
  | {
      mode: "create";
      personId: string;
      lat: number;
      lng: number;
      placeName?: string;
      detail?: Detail;
      /** set when the pin was started from a place search (its outline loads in the form) */
      place?: Place;
    }
  | { mode: "edit"; pin: PinDTO };

/** What the map should show while the form is open (zoom level and highlighted area). */
export type PinPreview = {
  pinId: string | null;
  lat: number;
  lng: number;
  detail: Detail;
  areaKind: AreaKind;
  areaRadiusM: number | null;
  areaGeojson: Polygonal | null;
};

type DateMode = "single" | "range" | "ongoing";

function radiusLabel(m: number) {
  return m >= 1000 ? `${m / 1000} km` : `${m} m`;
}

type FormPhoto =
  | {
      key: string;
      kind: "existing";
      id: string;
      alt: string;
      originalAlt: string;
      hasThumb: boolean;
    }
  | {
      key: string;
      kind: "new";
      file: File;
      preview: string | null;
      alt: string;
    };

const input =
  "h-11 w-full rounded-2xl border-2 border-line bg-white px-3.5 py-2 font-normal outline-none focus:border-accent";

export function PinForm({
  people,
  target,
  onClose,
  onSaved,
  onPreview,
}: {
  people: PersonDTO[];
  target: PinFormTarget | null;
  onClose: () => void;
  onSaved: (pin: PinDTO, created: boolean) => void;
  onPreview: (p: PinPreview) => void;
}) {
  return (
    <Sheet
      open={Boolean(target)}
      onClose={onClose}
      title={target?.mode === "edit" ? "Edit pin" : "New pin"}
      width={480}
    >
      {target && (
        <PinFormBody
          key={
            target.mode === "edit"
              ? target.pin.id
              : `${target.lat},${target.lng}`
          }
          people={people}
          target={target}
          onClose={onClose}
          onSaved={onSaved}
          onPreview={onPreview}
        />
      )}
    </Sheet>
  );
}

function PinFormBody({
  people,
  target,
  onClose,
  onSaved,
  onPreview,
}: {
  people: PersonDTO[];
  target: PinFormTarget;
  onClose: () => void;
  onSaved: (pin: PinDTO, created: boolean) => void;
  onPreview: (p: PinPreview) => void;
}) {
  const toast = useToast();
  const editing = target.mode === "edit" ? target.pin : null;
  const [person, setPerson] = useState<string>(
    editing?.personId ?? (target.mode === "create" ? target.personId : (people[0]?.id ?? "")),
  );
  const [year, setYear] = useState(editing ? String(editing.year) : "");
  const [month, setMonth] = useState(
    editing?.month ? String(editing.month) : "",
  );
  const [day, setDay] = useState(editing?.day ? String(editing.day) : "");
  const [dateMode, setDateMode] = useState<DateMode>(
    editing?.ongoing ? "ongoing" : editing?.endYear ? "range" : "single",
  );
  const [endYear, setEndYear] = useState(editing?.endYear ? String(editing.endYear) : "");
  const [endMonth, setEndMonth] = useState(editing?.endMonth ? String(editing.endMonth) : "");
  const [endDay, setEndDay] = useState(editing?.endDay ? String(editing.endDay) : "");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [placeName, setPlaceName] = useState(
    editing?.placeName ??
      (target.mode === "create" ? (target.placeName ?? "") : ""),
  );
  const [description, setDescription] = useState(editing?.description ?? "");
  const [photos, setPhotos] = useState<FormPhoto[]>(
    () =>
      editing?.photos.map((p: PhotoDTO) => ({
        key: p.id,
        kind: "existing" as const,
        id: p.id,
        alt: p.alt ?? "",
        originalAlt: p.alt ?? "",
        hasThumb: p.hasThumb,
      })) ?? [],
  );
  const [detail, setDetail] = useState<Detail>(
    editing?.detail ??
      (target.mode === "create" ? (target.detail ?? "city") : "city"),
  );
  // An outline comes from place search, or is already saved (editing).
  const [outline, setOutline] = useState<Polygonal | null>(editing?.areaGeojson ?? null);
  const [outlineState, setOutlineState] = useState<"idle" | "loading" | "none">(
    target.mode === "create" && target.place?.osm ? "loading" : "idle",
  );
  const [areaKind, setAreaKind] = useState<AreaKind>(
    editing?.areaKind ?? "none",
  );
  const [areaTouched, setAreaTouched] = useState(Boolean(editing));
  const [radius, setRadius] = useState<number>(
    editing?.areaRadiusM ?? DEFAULT_RADIUS[detail],
  );
  // until a size is picked by hand, the circle follows the zoom level
  const [radiusTouched, setRadiusTouched] = useState(
    Boolean(editing?.areaRadiusM),
  );
  const [errors, setErrors] = useState<{ date?: string; photos?: string }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [lat, setLat] = useState(editing?.lat ?? (target.mode === "create" ? target.lat : 0));
  const [lng, setLng] = useState(editing?.lng ?? (target.mode === "create" ? target.lng : 0));
  const [searchedPlace, setSearchedPlace] = useState<Place | null>(
    target.mode === "create" ? (target.place ?? null) : null,
  );

  const areaTouchedRef = useRef(areaTouched);
  useEffect(() => {
    areaTouchedRef.current = areaTouched;
  }, [areaTouched]);

  // Load the outline of a searched place (a country, state, city, neighborhood or park).
  // Broad places get highlighted by default; exact addresses keep just the pin.
  useEffect(() => {
    if (!searchedPlace?.osm) return;
    let cancelled = false;
    loadOutline(searchedPlace)
      .then((o) => {
        if (cancelled) return;
        setOutline(o);
        setOutlineState(o ? "idle" : "none");
        if (o && !areaTouchedRef.current && searchedPlace.detail !== "address") setAreaKind("shape");
      })
      .catch(() => !cancelled && setOutlineState("none"));
    return () => {
      cancelled = true;
    };
  }, [searchedPlace]);

  function pickPlace(pl: Place) {
    setLat(pl.lat);
    setLng(pl.lng);
    setPlaceName(pl.label);
    setDetail(pl.detail);
    if (!radiusTouched) setRadius(DEFAULT_RADIUS[pl.detail]);
    setOutline(null);
    if (areaKind === "shape") setAreaKind("none");
    setAreaTouched(false);
    setOutlineState(pl.osm ? "loading" : "none");
    setSearchedPlace(pl);
  }

  // Let the map show the zoom level and area as they are picked.
  useEffect(() => {
    onPreview({
      pinId: editing?.id ?? null,
      lat,
      lng,
      detail,
      areaKind,
      areaRadiusM: areaKind === "circle" ? radius : null,
      areaGeojson: areaKind === "shape" ? outline : null,
    });
  }, [onPreview, editing?.id, lat, lng, detail, areaKind, radius, outline]);

  // Free preview URLs when the form closes.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(
    () => () => {
      photosRef.current.forEach(
        (p) => p.kind === "new" && p.preview && URL.revokeObjectURL(p.preview),
      );
    },
    [],
  );

  function addFiles(list: FileList | File[]) {
    const problems: string[] = [];
    const added: FormPhoto[] = [];
    for (const file of Array.from(list)) {
      const err = checkPhotoFile(file);
      if (err) {
        problems.push(err);
        continue;
      }
      const key = crypto.randomUUID();
      added.push({ key, kind: "new", file, preview: null, alt: "" });
      previewUrl(file)
        .then((url) =>
          setPhotos((ps) =>
            ps.map((p) =>
              p.key === key && p.kind === "new" ? { ...p, preview: url } : p,
            ),
          ),
        )
        .catch(() => {});
    }
    setPhotos((ps) => [...ps, ...added]);
    setErrors((e) => ({
      ...e,
      photos: problems.length ? problems.join(". ") : undefined,
    }));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    setPhotos((ps) => {
      const from = ps.findIndex((p) => p.key === e.active.id);
      const to = ps.findIndex((p) => p.key === e.over!.id);
      return arrayMove(ps, from, to);
    });
  }

  const num = (v: string) => (v === "" ? null : Number(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const range = dateMode === "range";
    const dates = {
      year: year === "" ? "" : Number(year),
      month: num(month),
      day: num(day),
      endYear: range ? num(endYear) : null,
      endMonth: range ? num(endMonth) : null,
      endDay: range ? num(endDay) : null,
      ongoing: dateMode === "ongoing",
    };
    const dateErr =
      range && !endYear ? "Add the end year, or choose One date" : validatePinDates(dates);
    if (dateErr) {
      setErrors((x) => ({ ...x, date: dateErr }));
      return;
    }
    const fields = {
      personId: person,
      ...dates,
      year: Number(year),
      title,
      placeName,
      description,
      lat,
      lng,
      detail,
      areaKind,
      areaRadiusM: areaKind === "circle" ? radius : null,
      areaGeojson: areaKind === "shape" ? outline : null,
    };

    setBusy("Saving…");
    let pin: PinDTO;
    try {
      // 1. the pin itself
      pin = editing
        ? (
            await api<{ pin: PinDTO }>(`/api/pins/${editing.id}`, {
              method: "PATCH",
              json: fields,
            })
          ).pin
        : (
            await api<{ pin: PinDTO }>("/api/pins", {
              method: "POST",
              json: fields,
            })
          ).pin;
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(null);
      return;
    }

    try {
      // 2. removed photos
      if (editing) {
        const kept = new Set(
          photos.flatMap((p) => (p.kind === "existing" ? [p.id] : [])),
        );
        for (const old of editing.photos) {
          if (!kept.has(old.id))
            await api(`/api/photos/${old.id}`, { method: "DELETE" });
        }
      }

      // 3. new photos (resized in the browser) and changed descriptions
      const finalIds: string[] = [];
      const newCount = photos.filter((p) => p.kind === "new").length;
      let uploaded = 0;
      for (const p of photos) {
        if (p.kind === "existing") {
          finalIds.push(p.id);
          if (p.alt.trim() !== p.originalAlt.trim()) {
            await api(`/api/photos/${p.id}`, {
              method: "PATCH",
              json: { alt: p.alt },
            });
          }
          continue;
        }
        uploaded += 1;
        setBusy(`Uploading photo ${uploaded} of ${newCount}…`);
        const { full, thumb } = await preparePhoto(p.file);
        const form = new FormData();
        form.set("pinId", pin.id);
        form.set("file", full, "photo.jpg");
        form.set("thumb", thumb, "thumb.jpg");
        if (p.alt.trim()) form.set("alt", p.alt.trim());
        const { photo } = await api<{ photo: PhotoDTO }>("/api/photos", {
          method: "POST",
          body: form,
        });
        finalIds.push(photo.id);
      }

      // 4. carousel order
      if (finalIds.length) {
        pin = (
          await api<{ pin: PinDTO }>(`/api/pins/${pin.id}`, {
            method: "PATCH",
            json: { photoOrder: finalIds },
          })
        ).pin;
      } else if (editing) {
        pin = (await api<{ pin: PinDTO }>(`/api/pins/${pin.id}`)).pin;
      }
      toast.success(editing ? "Pin saved" : "Pin added");
    } catch (err) {
      // The pin is saved; only part of the photo work failed. Show what is there now.
      toast.error(
        `Pin saved, but photos had a problem: ${(err as Error).message}`,
      );
      pin = await api<{ pin: PinDTO }>(`/api/pins/${pin.id}`)
        .then((r) => r.pin)
        .catch(() => pin);
    }
    setBusy(null);
    onSaved(pin, !editing);
  }


  return (
    <form onSubmit={save} className="flex flex-col gap-5" noValidate>
      <fieldset>
        <legend className="mb-2 font-bold">Whose pin?</legend>
        <div className="flex flex-wrap gap-2">
          {people.map((pp) => {
            const info = personInfo(pp);
            const p = pp.id;
            return (
            <label
              key={p}
              className="cursor-pointer rounded-full border-2 px-4 py-1.5 font-extrabold transition has-[:checked]:text-white has-[:focus-visible]:ring-2"
              style={{
                borderColor: info.main,
                background: person === p ? info.ink : "transparent",
                color: person === p ? "#fff" : info.ink,
              }}
            >
              <input
                type="radio"
                name="person"
                value={p}
                checked={person === p}
                onChange={() => setPerson(p)}
                className="sr-only"
              />
              {info.label}
            </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-bold">
          When?{" "}
          <span className="font-semibold text-ink-soft">(year required)</span>
        </legend>
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["single", "One date"],
              ["range", "Date range"],
              ["ongoing", "Still going"],
            ] as [DateMode, string][]
          ).map(([m, label]) => (
            <label
              key={m}
              className="cursor-pointer rounded-full border-2 border-line bg-white px-3.5 py-1.5 text-sm font-bold transition has-[:checked]:border-accent-ink has-[:checked]:bg-accent-tint has-[:focus-visible]:ring-2"
            >
              <input
                type="radio"
                name="dateMode"
                value={m}
                checked={dateMode === m}
                onChange={() => {
                  setDateMode(m);
                  setErrors((x) => ({ ...x, date: undefined }));
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        <DateFields
          label={dateMode === "single" ? null : "From"}
          year={year}
          month={month}
          day={day}
          onYear={setYear}
          onMonth={setMonth}
          onDay={setDay}
          invalid={Boolean(errors.date)}
          clearError={() => setErrors((x) => ({ ...x, date: undefined }))}
          yearPlaceholder="1998"
        />
        {dateMode === "range" && (
          <div className="mt-3">
            <DateFields
              label="To"
              year={endYear}
              month={endMonth}
              day={endDay}
              onYear={setEndYear}
              onMonth={setEndMonth}
              onDay={setEndDay}
              invalid={Boolean(errors.date)}
              clearError={() => setErrors((x) => ({ ...x, date: undefined }))}
              yearPlaceholder="2004"
            />
          </div>
        )}
        {dateMode === "ongoing" && (
          <p className="mt-2 text-xs font-semibold text-ink-soft">Shown as “{year || "2015"} – present”.</p>
        )}
        {errors.date && (
          <p id="date-error" role="alert" className="mt-1.5 text-sm font-bold text-mom-ink">
            {errors.date}
          </p>
        )}
      </fieldset>

      <label className="flex flex-col gap-1 font-bold">
        Title
        <input
          className={input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Where it all began"
          maxLength={200}
        />
      </label>

      <label className="flex flex-col gap-1 font-bold">
        Place name
        <input
          className={input}
          value={placeName}
          onChange={(e) => setPlaceName(e.target.value)}
          placeholder="Manila, Philippines"
          maxLength={300}
        />
        <span className="text-xs font-semibold text-ink-soft">
          Location: {lat.toFixed(3)}, {lng.toFixed(3)}
        </span>
      </label>
      <div>
        <p className="mb-1.5 text-sm font-bold">
          {editing || searchedPlace ? "Find a different place" : "Look up an address or place"}{" "}
          <span className="font-semibold text-ink-soft">(a street address, city, state or country)</span>
        </p>
        <PlaceSearch onPick={pickPlace} className="w-full" label="Look up an address or place for this pin" />
        {editing && (
          <p className="mt-1.5 text-xs font-semibold text-ink-soft">You can also drag the pin on the map with Move pins.</p>
        )}
      </div>

      <fieldset>
        <legend className="mb-2 font-bold">
          How close should the map zoom?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {DETAILS.map((d) => (
            <label
              key={d}
              className="cursor-pointer rounded-2xl border-2 border-line bg-white px-3 py-2 text-sm font-bold transition has-[:checked]:border-accent-ink has-[:checked]:bg-accent-tint has-[:focus-visible]:ring-2"
            >
              <input
                type="radio"
                name="detail"
                value={d}
                checked={detail === d}
                onChange={() => {
                  setDetail(d);
                  if (!radiusTouched) setRadius(DEFAULT_RADIUS[d]);
                }}
                className="sr-only"
              />
              {DETAIL_LABEL[d]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-bold">
          Highlight an area{" "}
          <span className="font-semibold text-ink-soft">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["none", "Just the pin"],
              ["circle", "Circle"],
              ["shape", "Outline of the place"],
            ] as [AreaKind, string][]
          ).map(([k, label]) => {
            const unavailable = k === "shape" && !outline;
            return (
              <label
                key={k}
                className={`rounded-full border-2 border-line bg-white px-3.5 py-1.5 text-sm font-bold transition has-[:checked]:border-accent-ink has-[:checked]:bg-accent-tint has-[:focus-visible]:ring-2 ${
                  unavailable
                    ? "cursor-not-allowed opacity-50"
                    : "cursor-pointer"
                }`}
              >
                <input
                  type="radio"
                  name="area"
                  value={k}
                  checked={areaKind === k}
                  disabled={unavailable}
                  onChange={() => {
                    setAreaKind(k);
                    setAreaTouched(true);
                  }}
                  className="sr-only"
                />
                {label}
              </label>
            );
          })}
        </div>
        {areaKind === "circle" && (
          <label className="mt-2 flex items-center gap-2 text-sm font-bold">
            Radius
            <select
              className={`${input} h-10 w-auto`}
              value={radius}
              onChange={(e) => {
                setRadius(Number(e.target.value));
                setRadiusTouched(true);
              }}
            >
              {RADIUS_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {radiusLabel(m)} around the pin
                </option>
              ))}
            </select>
          </label>
        )}
        {!outline && (
          <p className="mt-1.5 text-xs font-semibold text-ink-soft" role="status">
            {outlineState === "loading"
              ? "Loading the place’s outline…"
              : outlineState === "none"
                ? "OpenStreetMap has no outline for this place (it is a single point). A circle works instead."
                : "Outlines of a country, state, city, neighborhood or park come from looking up the place above."}
          </p>
        )}
      </fieldset>

      <label className="flex flex-col gap-1 font-bold">
        Story
        <textarea
          className={`${input} h-auto min-h-36 leading-relaxed`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What happened here?"
        />
      </label>

      <div>
        <p className="mb-2 font-bold">Photos</p>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${
            dragOver
              ? "border-accent bg-accent-tint"
              : "border-line bg-white/60"
          }`}
        >
          <p className="text-sm text-ink-soft">Drop photos here, or</p>
          <Button
            size="sm"
            className="mt-2"
            onClick={() => fileRef.current?.click()}
          >
            Choose photos
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose photos"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="mt-2 text-xs text-ink-soft">
            JPEG, PNG, WebP or HEIC, up to 10 MB each
          </p>
        </div>
        {errors.photos && (
          <p role="alert" className="mt-1.5 text-sm font-bold text-mom-ink">
            {errors.photos}
          </p>
        )}
        {photos.length > 0 && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={photos.map((p) => p.key)}
              strategy={rectSortingStrategy}
            >
              <ul
                className="mt-3 grid grid-cols-3 gap-3"
                aria-label="Photos (drag to reorder)"
              >
                {photos.map((p, i) => (
                  <SortablePhoto
                    key={p.key}
                    photo={p}
                    index={i}
                    onRemove={() => {
                      if (p.kind === "new" && p.preview)
                        URL.revokeObjectURL(p.preview);
                      setPhotos((ps) => ps.filter((x) => x.key !== p.key));
                    }}
                    onAlt={(alt) =>
                      setPhotos((ps) =>
                        ps.map((x) => (x.key === p.key ? { ...x, alt } : x)),
                      )
                    }
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="sticky -bottom-5 -mx-6 -mb-5 flex items-center justify-end gap-3 border-t border-line bg-paper px-6 py-4">
        {busy && (
          <span
            className="mr-auto text-sm font-bold text-ink-soft"
            role="status"
          >
            {busy}
          </span>
        )}
        <Button onClick={onClose} disabled={Boolean(busy)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={Boolean(busy)}>
          {editing ? "Save" : "Add pin"}
        </Button>
      </div>
    </form>
  );
}

function SortablePhoto({
  photo,
  index,
  onRemove,
  onAlt,
}: {
  photo: FormPhoto;
  index: number;
  onRemove: () => void;
  onAlt: (alt: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.key });
  const src =
    photo.kind === "existing"
      ? photoUrl(photo.id, photo.hasThumb ? "thumb" : "full")
      : photo.preview;
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className="flex flex-col gap-1"
    >
      <div className="relative">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Photo ${index + 1}. Drag, or press space and use arrow keys, to reorder`}
          className={`block aspect-square w-full cursor-grab overflow-hidden rounded-xl bg-line shadow-soft ${isDragging ? "opacity-80 ring-2 ring-accent" : ""}`}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview or login-checked photo
            <img
              src={src}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <span className="grid h-full place-items-center text-xs text-ink-soft">
              Loading…
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove photo ${index + 1}`}
          className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-ink text-sm font-black text-cream shadow-soft"
        >
          ×
        </button>
        {index === 0 && (
          <span className="absolute bottom-1 left-1 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-bold text-white">
            Cover
          </span>
        )}
      </div>
      <input
        value={photo.alt}
        onChange={(e) => onAlt(e.target.value)}
        placeholder="Describe it"
        aria-label={`Description of photo ${index + 1}`}
        maxLength={300}
        className="w-full rounded-lg border border-line bg-white px-2 py-1 text-xs"
      />
    </li>
  );
}

/** Year (required), month and day (optional) for one end of a date. */
function DateFields({
  label,
  year,
  month,
  day,
  onYear,
  onMonth,
  onDay,
  invalid,
  clearError,
  yearPlaceholder,
}: {
  label: string | null;
  year: string;
  month: string;
  day: string;
  onYear: (v: string) => void;
  onMonth: (v: string) => void;
  onDay: (v: string) => void;
  invalid: boolean;
  clearError: () => void;
  yearPlaceholder: string;
}) {
  const daysInMonth = month && year ? new Date(Date.UTC(Number(year) || 2000, Number(month), 0)).getUTCDate() : 31;
  const prefix = label ? `${label} ` : "";
  return (
    <div className="flex items-end gap-2">
      {label && <span className="w-10 shrink-0 pb-3 text-sm font-extrabold text-ink-soft">{label}</span>}
      <div className="grid flex-1 grid-cols-[1fr_1.4fr_1fr] gap-2">
        <label className="flex flex-col gap-1 text-sm font-bold">
          Year
          <input
            className={input}
            inputMode="numeric"
            value={year}
            onChange={(e) => {
              onYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4));
              clearError();
            }}
            placeholder={yearPlaceholder}
            aria-label={`${prefix}year`}
            aria-invalid={invalid}
            aria-describedby={invalid ? "date-error" : undefined}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Month
          <select
            className={input}
            value={month}
            aria-label={`${prefix}month`}
            onChange={(e) => {
              onMonth(e.target.value);
              if (!e.target.value) onDay("");
              clearError();
            }}
          >
            <option value="">—</option>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Day
          <select
            className={input}
            value={day}
            disabled={!month}
            aria-label={`${prefix}day`}
            onChange={(e) => {
              onDay(e.target.value);
              clearError();
            }}
          >
            <option value="">—</option>
            {Array.from({ length: daysInMonth }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
