"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { api } from "@/lib/client/api";
import type { Detail, Polygonal } from "@/lib/geo";
import { SearchIcon } from "../ui/Icons";

export type Place = { name: string; label: string; lat: number; lng: number; detail: Detail; outline: Polygonal | null };

/** Search a place (on submit only, per Nominatim's rules) and pick a result. */
export function PlaceSearch({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setError("");
    try {
      const { places } = await api<{ places: Place[] }>(`/api/geocode?q=${encodeURIComponent(q.trim())}`);
      setResults(places);
    } catch (err) {
      setError((err as Error).message);
      setResults(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative w-80">
      <form onSubmit={search} role="search" className="flex items-center gap-1 rounded-full bg-paper p-1 pl-4 shadow-sticker">
        <SearchIcon size={18} className="shrink-0 text-ink-soft" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setResults(null)}
          placeholder="Search a place…"
          aria-label="Search a place to add a pin"
          className="min-w-0 flex-1 bg-transparent px-1 py-1.5 outline-none"
        />
        <button type="submit" disabled={busy} className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-extrabold text-cream disabled:opacity-60">
          {busy ? "…" : "Find"}
        </button>
      </form>
      <AnimatePresence>
        {(results || error) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="paper absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-2xl shadow-sticker"
          >
            {error && <p className="px-4 py-3 text-sm font-bold text-mom-ink">{error}</p>}
            {results && results.length === 0 && <p className="px-4 py-3 text-sm text-ink-soft">No places found.</p>}
            {results && results.length > 0 && (
              <ul>
                {results.map((r) => (
                  <li key={`${r.lat},${r.lng},${r.name}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setResults(null);
                        setQ("");
                        onPick(r);
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm hover:bg-accent-tint"
                    >
                      {r.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => { setResults(null); setError(""); }} className="w-full border-t border-line px-4 py-2 text-xs font-bold text-ink-soft hover:bg-ink/5">
              Close
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
