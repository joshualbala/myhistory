"use client";

import { AnimatePresence, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Howl } from "howler";
import { api } from "@/lib/client/api";
import { comparePinDates, findOrderProblem, formatPinRange } from "@/lib/dates";
import {
  areaBounds,
  DETAIL_ZOOM,
  detailForZoom,
  flightMs,
  GLOBE_ZOOM,
} from "@/lib/geo";
import { colorVars, personInfo, type PersonDTO } from "@/lib/people";
import { pinHeading, type PinDTO } from "@/lib/types";
import { useToast } from "../providers/Toast";
import { ConfirmDialog } from "../ui/Confirm";
import { MinusIcon, MoveIcon, PencilIcon, PlusIcon } from "../ui/Icons";
import type { ArcMode, MapHandle } from "./MapView";
import { PanelsEditor } from "./PanelsEditor";
import { PersonToggle } from "./PersonToggle";
import { PinCard } from "./PinCard";
import { PinForm, type PinFormTarget, type PinPreview } from "./PinForm";
import { PlaceSearch } from "./PlaceSearch";
import { StoryOverlay, type StoryPhase } from "./StoryOverlay";
import { Timeline } from "./Timeline";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center">
      <div
        className="h-[60%] aspect-square animate-pulse rounded-full bg-me-tint"
        aria-label="Loading map"
      />
    </div>
  ),
});

const SWITCH_MS = 1200;
const CLICK_MS = 1800;
/** A pin's zoom (how close its detail level shows it). */
const zoomFor = (p: Pick<PinDTO, "detail">) => DETAIL_ZOOM[p.detail];

/** Timeline order: the saved position, then the date. */
const byTimeline = (a: PinDTO, b: PinDTO) =>
  a.position - b.position || comparePinDates(a, b);

export function GlobeExperience({
  initialPins,
  initialPeople,
  initialPersonId,
  isEditor,
}: {
  initialPins: PinDTO[];
  initialPeople: PersonDTO[];
  initialPersonId: string | null;
  isEditor: boolean;
}) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const ms = useCallback((n: number) => (reduced ? 0 : n), [reduced]);
  const globe = useRef<MapHandle | null>(null);

  const [allPins, setAllPins] = useState(initialPins);
  const [people, setPeople] = useState(initialPeople);
  const [personPick, setPerson] = useState<string | null>(initialPersonId);
  const [panelsOpen, setPanelsOpen] = useState(false);
  // The selected panel's id (falls back to the first panel if it was removed).
  const personDTO =
    people.find((p) => p.id === personPick) ?? people[0] ?? null;
  const person = personDTO?.id ?? null;
  const [activeId, setActiveId] = useState<string | null>(null);
  // Counts clicks on events; the pin card returns to normal size on each one.
  const [openCount, setOpenCount] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [formTarget, setFormTarget] = useState<PinFormTarget | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [phase, setPhase] = useState<StoryPhase>("off");
  const [step, setStep] = useState(0);
  const [arcAnimating, setArcAnimating] = useState(false);
  const [arcDrawMs, setArcDrawMs] = useState(2000);
  const [preview, setPreview] = useState<PinPreview | null>(null);

  const pins = useMemo(
    () => allPins.filter((p) => p.personId === person).sort(byTimeline),
    [allPins, person],
  );

  /** Fly to a pin: frame its highlighted area, or zoom to its detail level. */
  const flyToPin = useCallback(
    (p: PinDTO, duration: number) => {
      const b = areaBounds(p);
      if (b)
        globe.current?.fitBounds(b, {
          ms: ms(duration),
          maxZoom: Math.max(zoomFor(p), 15),
        });
      else
        globe.current?.flyTo(p.lat, p.lng, {
          zoom: zoomFor(p),
          ms: ms(duration),
        });
    },
    [ms],
  );
  const activePin = pins.find((p) => p.id === activeId) ?? null;
  const storyOn = phase !== "off";
  const info = personInfo(personDTO ?? { name: "", color: "blue" });
  const pinCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of allPins) c[p.personId] = (c[p.personId] ?? 0) + 1;
    return c;
  }, [allPins]);

  // ---------- panel switching ----------
  const switchPerson = useCallback(
    (p: string) => {
      if (p === person) return;
      setPerson(p);
      setActiveId(null);
      setPlacing(false);
      window.history.replaceState(null, "", `/globe?person=${p}`);
      const first = allPins.filter((x) => x.personId === p).sort(byTimeline)[0];
      if (first)
        globe.current?.flyTo(first.lat, first.lng, {
          zoom: GLOBE_ZOOM,
          ms: ms(SWITCH_MS),
        });
    },
    [person, allPins, ms],
  );

  const focusPin = useCallback(
    (id: string, flyMs = CLICK_MS) => {
      const p = allPins.find((x) => x.id === id);
      if (!p) return;
      setActiveId(id);
      setOpenCount((n) => n + 1);
      flyToPin(p, flyMs);
    },
    [allPins, flyToPin],
  );

  // ---------- editor: add, edit, move, delete ----------
  const onGlobeClick = useCallback(
    (lat: number, lng: number) => {
      if (!isEditor || !placing || storyOn || !person) return;
      setPlacing(false);
      setFormTarget({
        mode: "create",
        personId: person,
        lat,
        lng,
        detail: detailForZoom(globe.current?.getZoom() ?? GLOBE_ZOOM),
      });
    },
    [isEditor, placing, storyOn, person],
  );

  const onSaved = useCallback(
    (pin: PinDTO) => {
      setAllPins((ps) => [...ps.filter((p) => p.id !== pin.id), pin]);
      // Saving can shift other pins' places in the timeline: refresh the list.
      api<{ pins: PinDTO[] }>("/api/pins")
        .then((r) => setAllPins(r.pins))
        .catch(() => {});
      setFormTarget(null);
      setPreview(null);
      if (pin.personId !== person) {
        setPerson(pin.personId);
        window.history.replaceState(null, "", `/globe?person=${pin.personId}`);
      }
      setActiveId(pin.id);
      setOpenCount((n) => n + 1);
      flyToPin(pin, CLICK_MS);
    },
    [person, flyToPin],
  );

  const onPinMoved = useCallback(
    async (id: string, lat: number, lng: number) => {
      const before = allPins.find((p) => p.id === id);
      setAllPins((ps) => ps.map((p) => (p.id === id ? { ...p, lat, lng } : p)));
      try {
        await api(`/api/pins/${id}`, { method: "PATCH", json: { lat, lng } });
        toast.success("Saved");
      } catch (err) {
        if (before)
          setAllPins((ps) => ps.map((p) => (p.id === id ? before : p)));
        toast.error((err as Error).message);
      }
    },
    [allPins, toast],
  );

  // Hand-made order for overlapping events (the server checks the same rule).
  const reorder = useCallback(
    async (ids: string[]) => {
      const byId = new Map(pins.map((p) => [p.id, p]));
      const ordered = ids.map((id) => byId.get(id)!);
      const problem = findOrderProblem(ordered);
      if (problem) {
        toast.error(
          `“${pinHeading(problem.earlier)}” (${formatPinRange(problem.earlier)}) happened before “${pinHeading(problem.later)}” (${formatPinRange(problem.later)}), so it can’t go after it`,
        );
        return;
      }
      const before = allPins;
      const pos = new Map(ids.map((id, i) => [id, i]));
      setAllPins((ps) =>
        ps.map((p) => (pos.has(p.id) ? { ...p, position: pos.get(p.id)! } : p)),
      );
      try {
        const r = await api<{ pins: PinDTO[] }>("/api/pins/reorder", {
          method: "POST",
          json: { personId: person, ids },
        });
        setAllPins((ps) => [
          ...ps.filter((p) => p.personId !== person),
          ...r.pins,
        ]);
        toast.success("Order saved");
      } catch (err) {
        setAllPins(before);
        toast.error((err as Error).message);
      }
    },
    [pins, allPins, person, toast],
  );

  async function deletePin(id: string) {
    try {
      await api(`/api/pins/${id}`, { method: "DELETE" });
      setAllPins((ps) => ps.filter((p) => p.id !== id));
      if (activeId === id) setActiveId(null);
      toast.success("Pin deleted");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setConfirmId(null);
    }
  }

  // ---------- Play story ----------
  const music = useRef<Howl | null>(null);
  const musicStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startMusic = useCallback(async () => {
    const { Howl } = await import("howler");
    if (!music.current)
      music.current = new Howl({
        src: ["/audio/story.mp3"],
        loop: true,
        volume: 0,
      });
    const h = music.current;
    if (musicStop.current) clearTimeout(musicStop.current);
    if (!h.playing()) h.play();
    h.fade(h.volume(), 0.3, 3000);
  }, []);

  const stopMusic = useCallback(() => {
    const h = music.current;
    if (!h) return;
    h.fade(h.volume(), 0, 1500);
    if (musicStop.current) clearTimeout(musicStop.current);
    musicStop.current = setTimeout(() => h.stop(), 1600);
  }, []);

  useEffect(
    () => () => {
      music.current?.unload();
      if (musicStop.current) clearTimeout(musicStop.current);
    },
    [],
  );

  const arcTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goToStep = useCallback(
    (i: number, animateArc: boolean) => {
      const p = pins[i];
      if (!p) return;
      // Short hops are quick; flights across the world take a little longer.
      const prev = animateArc && i > 0 ? pins[i - 1] : null;
      const fly = flightMs(prev, p);
      setStep(i);
      setPhase("pin");
      setActiveId(p.id);
      setOpenCount((n) => n + 1);
      flyToPin(p, fly);
      if (arcTimer.current) clearTimeout(arcTimer.current);
      const draw = animateArc && i > 0 && !reduced;
      setArcDrawMs(fly);
      setArcAnimating(draw);
      if (draw)
        arcTimer.current = setTimeout(() => setArcAnimating(false), fly);
    },
    [pins, flyToPin, reduced],
  );

  const playStory = () => {
    setPlacing(false);
    setMoving(false);
    setActiveId(null);
    setPhase("title");
  };
  const begin = () => {
    startMusic();
    goToStep(0, false);
  };
  const next = useCallback(() => {
    if (step >= pins.length - 1) {
      setPhase("end");
      setActiveId(null);
    } else goToStep(step + 1, true);
  }, [step, pins.length, goToStep]);
  const back = useCallback(() => {
    if (step > 0) goToStep(step - 1, false);
  }, [step, goToStep]);
  const exitStory = useCallback(() => {
    stopMusic();
    setPhase("off");
    setArcAnimating(false);
  }, [stopMusic]);

  useEffect(() => {
    if (!storyOn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exitStory();
      else if (phase === "pin" && e.key === "ArrowRight") next();
      else if (phase === "pin" && e.key === "ArrowLeft") back();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [storyOn, phase, next, back, exitStory]);

  // Esc also closes the card or cancels placing when not in a story.
  useEffect(() => {
    if (storyOn || formTarget || confirmId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPlacing(false);
      setActiveId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [storyOn, formTarget, confirmId]);

  const arcMode: ArcMode =
    phase === "pin"
      ? { kind: "story", index: step, animate: arcAnimating }
      : phase === "end"
        ? { kind: "idle" }
        : { kind: "idle" };

  // A new pin's marker follows the form (a place looked up there moves it).
  const draft =
    formTarget?.mode === "create"
      ? preview && !preview.pinId
        ? { lat: preview.lat, lng: preview.lng }
        : { lat: formTarget.lat, lng: formTarget.lng }
      : null;

  // While the form is open, show the zoom level or area being picked.
  const livePreview = formTarget ? preview : null;
  const previewRef = useRef(livePreview);
  useEffect(() => {
    previewRef.current = livePreview;
  });
  const previewKey = livePreview
    ? [
        livePreview.detail,
        livePreview.lat,
        livePreview.lng,
        livePreview.areaKind,
        livePreview.areaRadiusM,
        livePreview.areaGeojson
          ? JSON.stringify(livePreview.areaGeojson).length
          : 0,
      ].join("|")
    : null;
  useEffect(() => {
    const p = previewRef.current;
    if (!previewKey || !p) return;
    const b = areaBounds(p);
    if (b)
      globe.current?.fitBounds(b, {
        ms: ms(CLICK_MS),
        maxZoom: Math.max(DETAIL_ZOOM[p.detail], 15),
      });
    else
      globe.current?.flyTo(p.lat, p.lng, {
        zoom: DETAIL_ZOOM[p.detail],
        ms: ms(CLICK_MS),
      });
  }, [previewKey, ms]);
  const closeForm = useCallback(() => {
    setFormTarget(null);
    setPreview(null);
  }, []);

  return (
    <main
      className="accent-transition flex h-full"
      style={colorVars(personDTO?.color ?? "blue")}
    >
      {/* globe column (about 70%) */}
      <section className="relative min-w-0 flex-[7]" aria-label="Globe">
        <MapView
          pins={pins}
          color={info.main}
          activeId={activeId}
          draft={draft}
          preview={formTarget ? preview : null}
          arcMode={arcMode}
          interactive={!storyOn}
          autoRotate={
            !reduced &&
            !storyOn &&
            !activeId &&
            !placing &&
            !moving &&
            !formTarget
          }
          placing={placing}
          dragEnabled={isEditor && moving && !storyOn}
          arcDrawMs={arcDrawMs}
          handleRef={globe}
          onPinClick={(id) => !storyOn && focusPin(id)}
          onMapClick={onGlobeClick}
          onPinMoved={onPinMoved}
        />

        {/* top bar: toggle (center) and editor tools (left) */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center gap-3 px-4">
          <div className="pointer-events-auto flex items-center gap-2">
            {people.length > 0 && (
              <PersonToggle
                people={people}
                value={person}
                onChange={switchPerson}
                disabled={storyOn}
              />
            )}
            {isEditor && !storyOn && (
              <button
                type="button"
                onClick={() => setPanelsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-paper px-4 py-2 font-extrabold shadow-sticker transition active:scale-95"
              >
                <PencilIcon size={16} />{" "}
                {people.length ? "Edit panels" : "Add a panel"}
              </button>
            )}
          </div>
          {isEditor && !storyOn && person && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                aria-pressed={placing}
                onClick={() => {
                  setPlacing((v) => !v);
                  setMoving(false);
                  setActiveId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-extrabold shadow-sticker transition active:scale-95 ${
                  placing ? "bg-accent-ink text-white" : "bg-paper"
                }`}
              >
                {placing ? (
                  "Click the map… (Esc to cancel)"
                ) : (
                  <>
                    <PlusIcon size={18} /> Add pin
                  </>
                )}
              </button>
              <button
                type="button"
                aria-pressed={moving}
                onClick={() => {
                  setMoving((v) => !v);
                  setPlacing(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-extrabold shadow-sticker transition active:scale-95 ${
                  moving ? "bg-accent-ink text-white" : "bg-paper"
                }`}
              >
                {moving ? (
                  "Done moving"
                ) : (
                  <>
                    <MoveIcon size={18} /> Move pins
                  </>
                )}
              </button>
              <PlaceSearch
                onPick={(pl) => {
                  setPlacing(false);
                  if (!person) return;
                  setFormTarget({
                    mode: "create",
                    personId: person,
                    lat: pl.lat,
                    lng: pl.lng,
                    placeName: pl.label,
                    detail: pl.detail,
                    place: pl,
                  });
                }}
              />
            </div>
          )}
        </div>

        {/* zoom (scroll wheel and trackpad pinch also work) */}
        {!storyOn && (
          <div className="absolute bottom-12 right-4 z-10 flex flex-col overflow-hidden rounded-full bg-paper shadow-sticker">
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => globe.current?.zoomBy(1, ms(350))}
              className="grid h-11 w-11 place-items-center hover:bg-ink/5 active:scale-95"
            >
              <PlusIcon size={20} />
            </button>
            <span aria-hidden className="mx-2 h-px bg-line" />
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => globe.current?.zoomBy(-1, ms(350))}
              className="grid h-11 w-11 place-items-center hover:bg-ink/5 active:scale-95"
            >
              <MinusIcon size={20} />
            </button>
          </div>
        )}

        {moving && !storyOn && (
          <p className="pointer-events-none absolute left-1/2 top-40 z-10 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-bold text-cream shadow-sticker">
            Drag a pin to move it. It saves when you let go.
          </p>
        )}

        {/* pin card */}
        <div
          className={`pointer-events-none absolute left-6 top-36 z-10 flex items-end ${storyOn ? "bottom-24" : "bottom-6"}`}
        >
          <AnimatePresence mode="wait">
            {activePin && phase !== "end" && (
              <PinCard
                key={activePin.id}
                pin={activePin}
                openCount={openCount}
                onClose={storyOn ? undefined : () => setActiveId(null)}
                onEdit={
                  isEditor && !storyOn
                    ? () => setFormTarget({ mode: "edit", pin: activePin })
                    : undefined
                }
                onDelete={
                  isEditor && !storyOn
                    ? () => setConfirmId(activePin.id)
                    : undefined
                }
              />
            )}
          </AnimatePresence>
        </div>

        {people.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 text-center">
            <p className="paper pointer-events-auto mx-auto inline-block rounded-sticker px-8 py-5 shadow-sticker">
              <span className="block font-hand text-4xl">No panels yet</span>
              <span className="mt-1 block text-ink-soft">
                {isEditor
                  ? "Use Add a panel to start someone’s story."
                  : "Check back soon."}
              </span>
            </p>
          </div>
        )}

        {personDTO && (
          <StoryOverlay
            phase={phase}
            person={personDTO}
            pins={pins}
            index={step}
            onBegin={begin}
            onNext={next}
            onBack={back}
            onReplay={() => goToStep(0, false)}
            onExit={exitStory}
          />
        )}
      </section>

      {/* timeline column (about 30%) */}
      <div className="min-w-[300px] flex-[3] py-3">
        {personDTO && (
          <Timeline
            person={personDTO}
            pins={pins}
            activeId={activeId}
            isEditor={isEditor}
            onSelect={(id) =>
              storyOn
                ? goToStep(
                    pins.findIndex((p) => p.id === id),
                    false,
                  )
                : focusPin(id)
            }
            onPlay={playStory}
            onReorder={isEditor ? reorder : undefined}
            storyActive={storyOn}
          />
        )}
      </div>

      {isEditor && (
        <>
          <PanelsEditor
            open={panelsOpen}
            onClose={() => setPanelsOpen(false)}
            people={people}
            pinCounts={pinCounts}
            onPeopleChange={setPeople}
            onDeleted={(id) => {
              setPeople((ps) => ps.filter((p) => p.id !== id));
              setAllPins((ps) => ps.filter((p) => p.personId !== id));
              if (id === person) {
                setActiveId(null);
                const rest = people.filter((p) => p.id !== id);
                setPerson(rest[0]?.id ?? null);
                window.history.replaceState(
                  null,
                  "",
                  rest[0] ? `/globe?person=${rest[0].id}` : "/globe",
                );
              }
            }}
          />
          <PinForm
            people={people}
            target={formTarget}
            onClose={closeForm}
            onSaved={onSaved}
            onPreview={setPreview}
          />
          <ConfirmDialog
            open={Boolean(confirmId)}
            message="Delete this pin and its photos?"
            onCancel={() => setConfirmId(null)}
            onConfirm={() => (confirmId ? deletePin(confirmId) : undefined)}
          />
        </>
      )}
    </main>
  );
}
