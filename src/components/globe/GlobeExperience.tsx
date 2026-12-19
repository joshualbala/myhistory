"use client";

import { AnimatePresence, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Howl } from "howler";
import { api } from "@/lib/client/api";
import { comparePinDates } from "@/lib/dates";
import { DETAIL_ZOOM, detailForZoom, flightMs, GLOBE_ZOOM } from "@/lib/geo";
import { PERSON_INFO, personVars, type Person } from "@/lib/people";
import type { PinDTO } from "@/lib/types";
import { useToast } from "../providers/Toast";
import { ConfirmDialog } from "../ui/Confirm";
import { MinusIcon, MoveIcon, PlusIcon } from "../ui/Icons";
import type { ArcMode, MapHandle } from "./MapView";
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
      <div className="h-[60%] aspect-square animate-pulse rounded-full bg-me-tint" aria-label="Loading map" />
    </div>
  ),
});

const SWITCH_MS = 1200;
const CLICK_MS = 1800;
/** A pin's zoom (how close its detail level shows it). */
const zoomFor = (p: Pick<PinDTO, "detail">) => DETAIL_ZOOM[p.detail];

export function GlobeExperience({
  initialPins,
  initialPerson,
  isEditor,
}: {
  initialPins: PinDTO[];
  initialPerson: Person;
  isEditor: boolean;
}) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const ms = useCallback((n: number) => (reduced ? 0 : n), [reduced]);
  const globe = useRef<MapHandle | null>(null);

  const [allPins, setAllPins] = useState(initialPins);
  const [person, setPerson] = useState<Person>(initialPerson);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [formTarget, setFormTarget] = useState<PinFormTarget | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [phase, setPhase] = useState<StoryPhase>("off");
  const [step, setStep] = useState(0);
  const [arcAnimating, setArcAnimating] = useState(false);
  const [arcDrawMs, setArcDrawMs] = useState(2000);
  const [preview, setPreview] = useState<PinPreview | null>(null);

  const pins = useMemo(() => allPins.filter((p) => p.person === person).sort(comparePinDates), [allPins, person]);
  const activePin = pins.find((p) => p.id === activeId) ?? null;
  const storyOn = phase !== "off";
  const info = PERSON_INFO[person];

  // ---------- panel switching ----------
  const switchPerson = useCallback(
    (p: Person) => {
      if (p === person) return;
      setPerson(p);
      setActiveId(null);
      setPlacing(false);
      window.history.replaceState(null, "", `/globe?person=${p}`);
      const first = allPins.filter((x) => x.person === p).sort(comparePinDates)[0];
      if (first) globe.current?.flyTo(first.lat, first.lng, { zoom: GLOBE_ZOOM, ms: ms(SWITCH_MS) });
    },
    [person, allPins, ms],
  );

  const focusPin = useCallback(
    (id: string, flyMs = CLICK_MS) => {
      const p = allPins.find((x) => x.id === id);
      if (!p) return;
      setActiveId(id);
      globe.current?.flyTo(p.lat, p.lng, { zoom: zoomFor(p), ms: ms(flyMs) });
    },
    [allPins, ms],
  );

  // ---------- editor: add, edit, move, delete ----------
  const onGlobeClick = useCallback(
    (lat: number, lng: number) => {
      if (!isEditor || !placing || storyOn) return;
      setPlacing(false);
      setFormTarget({ mode: "create", person, lat, lng, detail: detailForZoom(globe.current?.getZoom() ?? GLOBE_ZOOM) });
    },
    [isEditor, placing, storyOn, person],
  );

  const onSaved = useCallback(
    (pin: PinDTO) => {
      setAllPins((ps) => [...ps.filter((p) => p.id !== pin.id), pin]);
      setFormTarget(null);
      setPreview(null);
      if (pin.person !== person) {
        setPerson(pin.person);
        window.history.replaceState(null, "", `/globe?person=${pin.person}`);
      }
      setActiveId(pin.id);
      globe.current?.flyTo(pin.lat, pin.lng, { zoom: zoomFor(pin), ms: ms(CLICK_MS) });
    },
    [person, ms],
  );

  const onPinMoved = useCallback(
    async (id: string, lat: number, lng: number) => {
      const before = allPins.find((p) => p.id === id);
      setAllPins((ps) => ps.map((p) => (p.id === id ? { ...p, lat, lng } : p)));
      try {
        await api(`/api/pins/${id}`, { method: "PATCH", json: { lat, lng } });
        toast.success("Saved");
      } catch (err) {
        if (before) setAllPins((ps) => ps.map((p) => (p.id === id ? before : p)));
        toast.error((err as Error).message);
      }
    },
    [allPins, toast],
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
    if (!music.current) music.current = new Howl({ src: ["/audio/story.mp3"], loop: true, volume: 0 });
    const h = music.current;
    if (musicStop.current) clearTimeout(musicStop.current);
    if (!h.playing()) h.play();
    h.fade(h.volume(), 0.3, 1500);
  }, []);

  const stopMusic = useCallback(() => {
    const h = music.current;
    if (!h) return;
    h.fade(h.volume(), 0, 800);
    if (musicStop.current) clearTimeout(musicStop.current);
    musicStop.current = setTimeout(() => h.stop(), 850);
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
      globe.current?.flyTo(p.lat, p.lng, { zoom: zoomFor(p), ms: ms(fly) });
      if (arcTimer.current) clearTimeout(arcTimer.current);
      const draw = animateArc && i > 0 && !reduced;
      setArcDrawMs(fly);
      setArcAnimating(draw);
      if (draw) arcTimer.current = setTimeout(() => setArcAnimating(false), fly);
    },
    [pins, ms, reduced],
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
    phase === "pin" ? { kind: "story", index: step, animate: arcAnimating } : phase === "end" ? { kind: "idle" } : { kind: "idle" };

  const draft = formTarget?.mode === "create" ? { lat: formTarget.lat, lng: formTarget.lng } : null;

  // While the form is open, show the zoom level being picked.
  const previewDetail = formTarget && preview ? preview.detail : null;
  const previewAt = formTarget && preview ? `${preview.lat},${preview.lng}` : null;
  useEffect(() => {
    if (!previewDetail || !previewAt) return;
    const [lat, lng] = previewAt.split(",").map(Number);
    globe.current?.flyTo(lat, lng, { zoom: DETAIL_ZOOM[previewDetail], ms: ms(CLICK_MS) });
  }, [previewDetail, previewAt, ms]);
  const closeForm = useCallback(() => {
    setFormTarget(null);
    setPreview(null);
  }, []);

  return (
    <main className="accent-transition flex h-full" style={personVars(person)}>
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
          autoRotate={!reduced && !storyOn && !activeId && !placing && !moving && !formTarget}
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
          <div className="pointer-events-auto">
            <PersonToggle value={person} onChange={switchPerson} disabled={storyOn} />
          </div>
          {isEditor && !storyOn && (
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
                {placing ? "Click the map… (Esc to cancel)" : <><PlusIcon size={18} /> Add pin</>}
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
                {moving ? "Done moving" : <><MoveIcon size={18} /> Move pins</>}
              </button>
              <PlaceSearch
                onPick={(pl) => {
                  setPlacing(false);
                  setFormTarget({
                    mode: "create",
                    person,
                    lat: pl.lat,
                    lng: pl.lng,
                    placeName: pl.label,
                    detail: pl.detail,
                    outline: pl.outline,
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
        <div className={`pointer-events-none absolute left-6 top-36 z-10 flex items-end ${storyOn ? "bottom-24" : "bottom-6"}`}>
          <AnimatePresence mode="wait">
            {activePin && phase !== "end" && (
              <PinCard
                key={activePin.id}
                pin={activePin}
                onClose={storyOn ? undefined : () => setActiveId(null)}
                onEdit={isEditor && !storyOn ? () => setFormTarget({ mode: "edit", pin: activePin }) : undefined}
                onDelete={isEditor && !storyOn ? () => setConfirmId(activePin.id) : undefined}
              />
            )}
          </AnimatePresence>
        </div>

        <StoryOverlay
          phase={phase}
          person={person}
          pins={pins}
          index={step}
          onBegin={begin}
          onNext={next}
          onBack={back}
          onReplay={() => goToStep(0, false)}
          onExit={exitStory}
        />
      </section>

      {/* timeline column (about 30%) */}
      <div className="min-w-[300px] flex-[3] py-3">
        <Timeline
          person={person}
          pins={pins}
          activeId={activeId}
          isEditor={isEditor}
          onSelect={(id) => (storyOn ? goToStep(pins.findIndex((p) => p.id === id), false) : focusPin(id))}
          onPlay={playStory}
          storyActive={storyOn}
        />
      </div>

      {isEditor && (
        <>
          <PinForm target={formTarget} onClose={closeForm} onSaved={onSaved} onPreview={setPreview} />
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
