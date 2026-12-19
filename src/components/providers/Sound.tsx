"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

/** One mute switch for every sound on the site, remembered in localStorage. */
const KEY = "mh-muted";

type SoundApi = { muted: boolean; toggleMuted: () => void };
const SoundContext = createContext<SoundApi>({ muted: false, toggleMuted: () => {} });

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const readMuted = () => window.localStorage.getItem(KEY) === "1";

export function SoundProvider({ children }: { children: React.ReactNode }) {
  const muted = useSyncExternalStore(subscribe, readMuted, () => false);
  useEffect(() => {
    let cancelled = false;
    import("howler").then(({ Howler }) => {
      if (!cancelled) Howler.mute(muted);
    });
    return () => {
      cancelled = true;
    };
  }, [muted]);

  const toggleMuted = useCallback(() => {
    window.localStorage.setItem(KEY, readMuted() ? "0" : "1");
    listeners.forEach((l) => l());
  }, []);

  const api = useMemo(() => ({ muted, toggleMuted }), [muted, toggleMuted]);
  return <SoundContext.Provider value={api}>{children}</SoundContext.Provider>;
}

export const useSound = () => useContext(SoundContext);

export function MuteButton({ className = "" }: { className?: string }) {
  const { muted, toggleMuted } = useSound();
  return (
    <button
      type="button"
      onClick={toggleMuted}
      aria-pressed={muted}
      aria-label={muted ? "Turn sound on" : "Mute all sound"}
      title={muted ? "Sound is off" : "Sound is on"}
      className={`grid h-10 w-10 place-items-center rounded-full bg-paper text-ink shadow-soft transition hover:scale-105 active:scale-95 ${className}`}
    >
      {muted ? (
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5 6 9H3v6h3l5 4V5z" />
          <path d="m22 9-6 6M16 9l6 6" />
        </svg>
      ) : (
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5 6 9H3v6h3l5 4V5z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
      )}
    </button>
  );
}
