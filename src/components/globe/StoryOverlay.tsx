"use client";

import { AnimatePresence, motion } from "framer-motion";
import { formatPinDate } from "@/lib/dates";
import { PERSON_INFO, type Person } from "@/lib/people";
import type { PinDTO } from "@/lib/types";
import { MuteButton } from "../providers/Sound";

export type StoryPhase = "off" | "title" | "pin" | "end";

/** Title card, step controls and end card for Play story. */
export function StoryOverlay({
  phase,
  person,
  pins,
  index,
  onBegin,
  onNext,
  onBack,
  onReplay,
  onExit,
}: {
  phase: StoryPhase;
  person: Person;
  pins: PinDTO[];
  index: number;
  onBegin: () => void;
  onNext: () => void;
  onBack: () => void;
  onReplay: () => void;
  onExit: () => void;
}) {
  const info = PERSON_INFO[person];
  const first = pins[0];
  const last = pins[pins.length - 1];
  const range =
    first && last
      ? first === last
        ? formatPinDate(first.year, first.month, first.day)
        : `${formatPinDate(first.year, first.month, first.day)} – ${formatPinDate(last.year, last.month, last.day)}`
      : "";

  return (
    <>
      <AnimatePresence>
        {(phase === "title" || phase === "end") && (
          <motion.div
            key={phase}
            role="dialog"
            aria-modal="true"
            aria-label={phase === "title" ? info.storyTitle : "The End"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="fixed inset-0 z-40 grid place-items-center"
            style={{ background: `radial-gradient(circle at 50% 40%, ${info.tint} 0%, ${info.main} 75%)` }}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 20, delay: 0.1 }}
              className="paper w-[min(560px,90vw)] rounded-[32px] px-10 py-12 text-center shadow-sticker"
            >
              {phase === "title" ? (
                <>
                  <p className="text-sm font-extrabold uppercase tracking-[0.2em]" style={{ color: info.ink }}>
                    A story in {pins.length} {pins.length === 1 ? "stop" : "stops"}
                  </p>
                  <h2 className="mt-2 font-hand text-7xl leading-none">{info.storyTitle}</h2>
                  <p className="mt-4 text-lg font-bold text-ink-soft">{range}</p>
                  <div className="mt-8 flex justify-center gap-3">
                    <button
                      type="button"
                      autoFocus
                      onClick={onBegin}
                      className="rounded-full px-8 py-3 text-xl font-extrabold text-white shadow-soft transition hover:brightness-105 active:scale-95"
                      style={{ background: info.ink }}
                    >
                      Begin
                    </button>
                    <button type="button" onClick={onExit} className="rounded-full px-5 py-3 font-bold hover:bg-ink/5">
                      Not now
                    </button>
                  </div>
                  <p className="mt-6 text-sm text-ink-soft">Tip: use ← → to move, Esc to leave. Music plays softly.</p>
                </>
              ) : (
                <>
                  <h2 className="font-hand text-8xl leading-none">The End</h2>
                  <p className="mt-4 text-lg text-ink-soft">
                    {info.closing}
                  </p>
                  <div className="mt-8 flex justify-center gap-3">
                    <button
                      type="button"
                      autoFocus
                      onClick={onReplay}
                      className="rounded-full px-7 py-3 text-xl font-extrabold text-white shadow-soft transition hover:brightness-105 active:scale-95"
                      style={{ background: info.ink }}
                    >
                      Replay
                    </button>
                    <button type="button" onClick={onExit} className="rounded-full bg-paper px-7 py-3 text-xl font-extrabold shadow-soft hover:bg-white">
                      Exit
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {phase === "pin" && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-paper p-2 shadow-sticker"
            role="toolbar"
            aria-label="Story controls"
          >
            <button
              type="button"
              onClick={onBack}
              disabled={index === 0}
              className="rounded-full px-5 py-2.5 font-extrabold hover:bg-ink/5 disabled:opacity-40"
            >
              ← Back
            </button>
            <span className="min-w-16 text-center font-extrabold tabular-nums" aria-live="polite">
              {index + 1} / {pins.length}
            </span>
            <button
              type="button"
              onClick={onNext}
              className="rounded-full px-6 py-2.5 text-xl font-extrabold text-white shadow-soft hover:brightness-105"
              style={{ background: info.ink }}
            >
              {index === pins.length - 1 ? "Finish →" : "Next →"}
            </button>
            <MuteButton className="ml-1" />
            <button type="button" onClick={onExit} className="rounded-full px-4 py-2.5 font-bold text-ink-soft hover:bg-ink/5">
              Exit
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
