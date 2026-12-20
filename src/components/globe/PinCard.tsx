"use client";

import { motion } from "framer-motion";
import { formatDuration, formatPinRange } from "@/lib/dates";
import { pinHeading, type PinDTO } from "@/lib/types";
import { Button } from "../ui/Button";
import { PencilIcon, PinIcon } from "../ui/Icons";
import { PhotoCarousel } from "./PhotoCarousel";

/** Photos, title, place, date and description. Empty parts are hidden. */
export function PinCard({
  pin,
  onClose,
  onEdit,
  onDelete,
  footer,
}: {
  pin: PinDTO;
  onClose?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  footer?: React.ReactNode;
}) {
  const heading = pinHeading(pin);
  return (
    <motion.article
      key={pin.id}
      initial={{ opacity: 0, x: -40, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -30, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 340, damping: 30 }}
      className="paper pointer-events-auto flex max-h-full w-[380px] flex-col overflow-hidden rounded-sticker shadow-sticker"
      aria-label={heading}
    >
      <div className="h-2 shrink-0 bg-accent" />
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {pin.photos.length > 0 && (
          <div className="mb-4">
            <PhotoCarousel key={pin.id} photos={pin.photos} label={heading} />
          </div>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-extrabold uppercase tracking-wide text-accent-ink">
              {formatPinRange(pin)}
              {formatDuration(pin) && <span className="font-bold normal-case tracking-normal text-ink-soft"> · {formatDuration(pin)}</span>}
            </p>
            {(pin.title || !pin.placeName) && <h2 className="mt-0.5 font-hand text-4xl leading-tight">{heading}</h2>}
            {pin.placeName && (
              <p className={`${pin.title ? "mt-1 text-ink-soft" : "mt-0.5 font-hand text-4xl leading-tight"}`}>
                <PinIcon size={15} className="mr-1 inline-block -translate-y-px" />
                {pin.placeName}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close card"
              className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl font-bold text-ink-soft hover:bg-ink/5"
            >
              ×
            </button>
          )}
        </div>
        {pin.description && <p className="mt-3 whitespace-pre-line leading-relaxed">{pin.description}</p>}
        {(onEdit || onDelete) && (
          <div className="mt-4 flex gap-2">
            {onEdit && (
              <Button size="sm" onClick={onEdit}>
                <PencilIcon size={15} /> Edit
              </Button>
            )}
            {onDelete && (
              <Button size="sm" variant="ghost" className="text-mom-ink" onClick={onDelete}>
                Delete
              </Button>
            )}
          </div>
        )}
      </div>
      {footer}
    </motion.article>
  );
}
