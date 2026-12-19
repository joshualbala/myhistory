"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { photoUrl, type PhotoDTO } from "@/lib/types";

export function PhotoCarousel({ photos, label }: { photos: PhotoDTO[]; label: string }) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  if (!photos.length) return null;
  const i = Math.min(index, photos.length - 1);
  const photo = photos[i];
  const go = (d: number) => {
    setDir(d);
    setIndex((i + d + photos.length) % photos.length);
  };

  return (
    <div
      className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-line/60"
      role="group"
      aria-roledescription="carousel"
      aria-label={`Photos of ${label}`}
    >
      <AnimatePresence initial={false} custom={dir} mode="popLayout">
        <motion.img
          key={photo.id}
          src={photoUrl(photo.id)}
          alt={photo.alt || `Photo ${i + 1} of ${photos.length}`}
          custom={dir}
          initial={{ x: `${dir * 100}%`, opacity: 0.4 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: `${-dir * 100}%`, opacity: 0.4 }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
      </AnimatePresence>
      {photos.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous photo"
            className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-lg font-black shadow-soft hover:bg-white"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next photo"
            className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-lg font-black shadow-soft hover:bg-white"
          >
            ›
          </button>
          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-ink/40 px-2 py-1">
            {photos.map((p, k) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Show photo ${k + 1}`}
                aria-current={k === i}
                onClick={() => {
                  setDir(k > i ? 1 : -1);
                  setIndex(k);
                }}
                className={`h-2 w-2 rounded-full ${k === i ? "bg-white" : "bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
