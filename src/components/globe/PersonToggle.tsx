"use client";

import { motion } from "framer-motion";
import { PEOPLE, PERSON_INFO, type Person } from "@/lib/people";

/** Pill switch: Mom / Dad / Me. The active choice is filled with that person's color. */
export function PersonToggle({
  value,
  onChange,
  disabled,
}: {
  value: Person;
  onChange: (p: Person) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Whose story" className="flex gap-1 rounded-full bg-paper p-1.5 shadow-sticker">
      {PEOPLE.map((p) => {
        const active = p === value;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(p)}
            onKeyDown={(e) => {
              const i = PEOPLE.indexOf(value);
              if (e.key === "ArrowRight") onChange(PEOPLE[(i + 1) % PEOPLE.length]);
              if (e.key === "ArrowLeft") onChange(PEOPLE[(i + PEOPLE.length - 1) % PEOPLE.length]);
            }}
            tabIndex={active ? 0 : -1}
            className="relative rounded-full px-6 py-1.5 text-xl font-extrabold transition-colors disabled:opacity-60"
            style={{ color: active ? "#fff" : PERSON_INFO[p].ink }}
          >
            {active && (
              <motion.span
                layoutId="person-pill"
                className="absolute inset-0 rounded-full"
                style={{ background: PERSON_INFO[p].solid }}
                transition={{ type: "spring", stiffness: 500, damping: 36 }}
              />
            )}
            <span className="relative">{PERSON_INFO[p].label}</span>
          </button>
        );
      })}
    </div>
  );
}
