"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useRef } from "react";

/** A side sheet (or centered dialog) that springs in. Esc closes it; focus moves inside. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  side = "right",
  width = 440,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  side?: "right" | "center";
  width?: number;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    const t = setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus();
    }, 60);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      clearTimeout(t);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-ink/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            style={{ width }}
            className={
              side === "right"
                ? "paper absolute right-3 top-3 bottom-3 flex flex-col overflow-hidden rounded-sticker shadow-sticker"
                : "paper absolute left-1/2 top-1/2 flex max-h-[90vh] flex-col overflow-hidden rounded-sticker shadow-sticker"
            }
            initial={side === "right" ? { x: width + 40 } : { opacity: 0, scale: 0.92, x: "-50%", y: "-50%" }}
            animate={side === "right" ? { x: 0 } : { opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
            exit={side === "right" ? { x: width + 40 } : { opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
              <h2 id={titleId} className="text-xl font-extrabold">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full text-xl font-bold text-ink-soft hover:bg-ink/5"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
