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
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration, formatPinRange, pinsOverlap } from "@/lib/dates";
import { personInfo, type PersonDTO } from "@/lib/people";
import { photoUrl, pinHeading, type PinDTO } from "@/lib/types";
import { PlayIcon } from "../ui/Icons";

export function Timeline({
  person,
  pins,
  activeId,
  isEditor,
  onSelect,
  onPlay,
  onReorder,
  storyActive,
}: {
  person: PersonDTO;
  pins: PinDTO[];
  activeId: string | null;
  isEditor: boolean;
  onSelect: (id: string) => void;
  onPlay: () => void;
  /** Editor only: save a new order (the parent checks it and shows any problem). */
  onReorder?: (ids: string[]) => void;
  storyActive: boolean;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();
  const [reorderingFor, setReorderingFor] = useState<string | null>(null);
  const reordering = reorderingFor === person.id && Boolean(onReorder) && !storyActive;

  // Only pins whose dates could overlap another pin's can change places.
  const movable = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < pins.length; i++)
      for (let j = i + 1; j < pins.length; j++)
        if (pinsOverlap(pins[i], pins[j])) {
          ids.add(pins[i].id);
          ids.add(pins[j].id);
        }
    return ids;
  }, [pins]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = pins.findIndex((p) => p.id === e.active.id);
    const to = pins.findIndex((p) => p.id === e.over!.id);
    onReorder?.(arrayMove(pins, from, to).map((p) => p.id));
  }

  // Keep the active row in view.
  useEffect(() => {
    if (!activeId) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-pin="${activeId}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [activeId, reduced]);

  const info = personInfo(person);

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
        {onReorder && pins.length > 1 && !storyActive && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink-soft" id="reorder-hint">
              {reordering
                ? movable.size
                  ? "Drag the handles to reorder events whose dates overlap."
                  : "No dates overlap, so the order is set by date."
                : "Order follows the dates."}
            </p>
            <button
              type="button"
              aria-pressed={reordering}
              onClick={() => setReorderingFor(reordering ? null : person.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-extrabold shadow-soft transition active:scale-95 ${
                reordering ? "bg-accent-ink text-white" : "bg-paper"
              }`}
            >
              {reordering ? "Done" : "Reorder"}
            </button>
          </div>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={person.id}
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
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={pins.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                <ol ref={listRef} className="relative flex flex-col gap-1">
                  {pins.map((p, i) => (
                    <TimelineRow
                      key={p.id}
                      pin={p}
                      index={i}
                      last={i === pins.length - 1}
                      active={p.id === activeId}
                      reordering={reordering}
                      movable={movable.has(p.id)}
                      onSelect={onSelect}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}

function TimelineRow({
  pin: p,
  index: i,
  last,
  active,
  reordering,
  movable,
  onSelect,
}: {
  pin: PinDTO;
  index: number;
  last: boolean;
  active: boolean;
  reordering: boolean;
  movable: boolean;
  onSelect: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: p.id,
    disabled: !reordering || !movable,
  });
  const thumb = p.photos[0];
  const duration = formatDuration(p);
  const heading = pinHeading(p);
  return (
    <li
      ref={setNodeRef}
      data-pin={p.id}
      className="relative"
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
    >
      {/* dotted line joining the rows */}
      {!last && !reordering && (
        <span aria-hidden className="absolute left-[29px] top-12 h-[calc(100%-24px)] border-l-2 border-dotted border-accent/40" />
      )}
      <div className={`flex items-center rounded-2xl ${isDragging ? "bg-paper shadow-sticker ring-2 ring-accent" : ""}`}>
        <button
          type="button"
          onClick={() => onSelect(p.id)}
          aria-current={active ? "true" : undefined}
          className={`relative flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
            active ? "bg-accent-tint ring-2 ring-accent" : "hover:bg-ink/5"
          }`}
        >
          <span
            className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-white bg-accent-ink text-sm font-black text-white shadow-soft"
            aria-hidden
          >
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element -- login-checked photo route
              <img src={photoUrl(thumb.id, thumb.hasThumb ? "thumb" : "full")} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              i + 1
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold uppercase tracking-wide text-accent-ink">{formatPinRange(p)}</span>
            <span className="block truncate font-bold">{heading}</span>
            {duration && (
              <span className="mt-0.5 inline-block rounded-full bg-accent-tint px-2 py-px text-[11px] font-extrabold text-accent-ink">
                {duration}
              </span>
            )}
          </span>
        </button>
        {reordering &&
          (movable ? (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Move ${heading}. Press space, then the up and down arrows`}
              aria-describedby="reorder-hint"
              className="ml-1 grid h-10 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-xl text-ink-soft hover:bg-ink/5 active:cursor-grabbing"
            >
              <svg aria-hidden width="14" height="20" viewBox="0 0 14 20" fill="currentColor">
                {[3, 10, 17].flatMap((y) => [<circle key={`a${y}`} cx="4" cy={y} r="1.8" />, <circle key={`b${y}`} cx="10" cy={y} r="1.8" />])}
              </svg>
            </button>
          ) : (
            <span className="ml-1 w-9 shrink-0 text-center text-[10px] font-bold leading-tight text-ink-soft" title="No other event overlaps this date">
              by date
            </span>
          ))}
      </div>
    </li>
  );
}
