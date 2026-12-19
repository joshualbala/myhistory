"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { formatPinDate } from "@/lib/dates";
import { PERSON_INFO, type Person } from "@/lib/people";
import { photoUrl, pinHeading, type PinDTO } from "@/lib/types";
import { PlayIcon } from "../ui/Icons";

export function Timeline({
  person,
  pins,
  activeId,
  isEditor,
  onSelect,
  onPlay,
  storyActive,
}: {
  person: Person;
  pins: PinDTO[];
  activeId: string | null;
  isEditor: boolean;
  onSelect: (id: string) => void;
  onPlay: () => void;
  storyActive: boolean;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();

  // Keep the active row in view.
  useEffect(() => {
    if (!activeId) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-pin="${activeId}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [activeId, reduced]);

  const info = PERSON_INFO[person];

  return (
    <aside aria-label={`${info.possessive} timeline`} className="paper flex h-full flex-col overflow-hidden rounded-l-sticker shadow-sticker">
      <div className="border-b border-line px-6 pb-4 pt-5">
        <h2 className="font-hand text-4xl leading-none text-accent-ink">{info.storyTitle}</h2>
        <p className="mt-1 text-sm font-semibold text-ink-soft">
          {pins.length === 0 ? "No pins yet" : `${pins.length} ${pins.length === 1 ? "place" : "places"}`}
        </p>
        <button
          type="button"
          onClick={onPlay}
          disabled={pins.length === 0 || storyActive}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-accent-solid px-5 py-3 text-xl font-extrabold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-50"
        >
          <PlayIcon size={18} /> Play story
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={person}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
        >
          {pins.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="font-hand text-3xl">No pins yet</p>
              {isEditor && <p className="mt-2 text-ink-soft">Click the map or search a place to add one.</p>}
            </div>
          ) : (
            <ol ref={listRef} className="relative flex flex-col gap-1">
              {pins.map((p, i) => {
                const active = p.id === activeId;
                const thumb = p.photos[0];
                return (
                  <li key={p.id} data-pin={p.id} className="relative">
                    {/* dotted line joining the rows */}
                    {i < pins.length - 1 && (
                      <span aria-hidden className="absolute left-[29px] top-12 h-[calc(100%-24px)] border-l-2 border-dotted border-accent/40" />
                    )}
                    <button
                      type="button"
                      onClick={() => onSelect(p.id)}
                      aria-current={active ? "true" : undefined}
                      className={`relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                        active ? "bg-accent-tint ring-2 ring-accent" : "hover:bg-ink/5"
                      }`}
                    >
                      <span
                        className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-white bg-accent-ink text-sm font-black text-white shadow-soft"
                        aria-hidden
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element -- login-checked photo route
                          <img
                            src={photoUrl(thumb.id, thumb.hasThumb ? "thumb" : "full")}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold uppercase tracking-wide text-accent-ink">
                          {formatPinDate(p.year, p.month, p.day)}
                        </span>
                        <span className="block truncate font-bold">{pinHeading(p)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}
