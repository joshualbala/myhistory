"use client";

import { motion } from "framer-motion";
import { personInfo, type PersonDTO } from "@/lib/people";

/** Pill switch between the panels. The active choice is filled with that panel's color. */
export function PersonToggle({
  people,
  value,
  onChange,
  disabled,
}: {
  people: PersonDTO[];
  value: string | null;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const many = people.length > 4;
  return (
    <div role="radiogroup" aria-label="Whose story" className="flex max-w-[min(90vw,760px)] flex-wrap justify-center gap-1 rounded-[28px] bg-paper p-1.5 shadow-sticker">
      {people.map((p, i) => {
        const active = p.id === value;
        const info = personInfo(p);
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(p.id)}
            onKeyDown={(e) => {
              const n = people.length;
              if (e.key === "ArrowRight") onChange(people[(i + 1) % n].id);
              if (e.key === "ArrowLeft") onChange(people[(i + n - 1) % n].id);
            }}
            tabIndex={active || (!value && i === 0) ? 0 : -1}
            className={`relative rounded-full font-extrabold transition-colors disabled:opacity-60 ${many ? "px-4 py-1 text-lg" : "px-6 py-1.5 text-xl"}`}
            style={{ color: active ? "#fff" : info.ink }}
          >
            {active && (
              <motion.span
                layoutId="person-pill"
                className="absolute inset-0 rounded-full"
                style={{ background: info.solid }}
                transition={{ type: "spring", stiffness: 500, damping: 36 }}
              />
            )}
            <span className="relative">{info.label}</span>
          </button>
        );
      })}
    </div>
  );
}
