"use client";

import { useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Howl } from "howler";
import { api } from "@/lib/client/api";
import { personVars } from "@/lib/people";
import type { DiaryEntryDTO } from "@/lib/types";
import { MuteButton } from "../providers/Sound";
import { useToast } from "../providers/Toast";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/Confirm";
import { PlusIcon } from "../ui/Icons";
import type { FlipApi } from "./Book";
import { EntryForm, type EntryTarget } from "./EntryForm";
import { ManageEntries } from "./ManageEntries";
import { layoutFor, paginate, type BookLayout, type BookPage } from "./paginate";

const Book = dynamic(() => import("./Book"), { ssr: false });

type Pagination = { pages: BookPage[]; entryStart: Record<string, number>; layout: BookLayout; version: number };

export function DiaryExperience({
  initialEntries,
  coverTitle,
  isEditor,
  initialVisible,
}: {
  initialEntries: DiaryEntryDTO[];
  coverTitle: string;
  isEditor: boolean;
  initialVisible: boolean;
}) {
  const toast = useToast();
  const router = useRouter();
  const [visible, setVisible] = useState(initialVisible);
  const [savingVisible, setSavingVisible] = useState(false);

  async function toggleVisible() {
    const next = !visible;
    setVisible(next);
    setSavingVisible(true);
    try {
      await api("/api/settings", { method: "PUT", json: { diaryVisible: next } });
      toast.success(next ? "Diary is visible to visitors" : "Diary is hidden from visitors");
      router.refresh(); // updates the header link
    } catch (err) {
      setVisible(!next);
      toast.error((err as Error).message);
    } finally {
      setSavingVisible(false);
    }
  }
  const reduced = useReducedMotion();
  const [entries, setEntries] = useState(initialEntries);
  const [viewportH, setViewportH] = useState<number | null>(null);
  const [book, setBook] = useState<Pagination | null>(null);
  const [startPage, setStartPage] = useState(0);
  const [page, setPage] = useState(0);
  const [target, setTarget] = useState<EntryTarget | null>(null);
  const [managing, setManaging] = useState(false);
  const [confirm, setConfirm] = useState<DiaryEntryDTO | null>(null);
  const measureHost = useRef<HTMLDivElement>(null);
  const bookRef = useRef<{ pageFlip: () => FlipApi } | null>(null);
  const focusEntry = useRef<string | null>(null);
  const pageRef = useRef(0);

  // ---- page size follows the window height ----
  useEffect(() => {
    const update = () => setViewportH(window.innerHeight);
    update();
    let t: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(update, 250);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(t);
    };
  }, []);

  // ---- paginate whenever the entries or page size change ----
  useEffect(() => {
    if (viewportH === null || !measureHost.current) return;
    let cancelled = false;
    const layout = layoutFor(viewportH);
    paginate(entries, layout, measureHost.current).then(({ pages, entryStart }) => {
      if (cancelled) return;
      const focus = focusEntry.current;
      focusEntry.current = null;
      const start = focus && entryStart[focus] !== undefined ? entryStart[focus] : Math.min(pageRef.current, pages.length - 1);
      setStartPage(start);
      setPage(start);
      pageRef.current = start;
      setBook((b) => ({ pages, entryStart, layout, version: (b?.version ?? 0) + 1 }));
    });
    return () => {
      cancelled = true;
    };
  }, [entries, viewportH]);

  // ---- page-flip sounds ----
  const sounds = useRef<Howl[]>([]);
  useEffect(() => {
    let alive = true;
    import("howler").then(({ Howl }) => {
      if (!alive) return;
      sounds.current = [1, 2, 3].map((n) => new Howl({ src: [`/audio/page-${n}.mp3`], volume: 0.6, preload: true }));
    });
    return () => {
      alive = false;
      sounds.current.forEach((s) => s.unload());
      sounds.current = [];
    };
  }, []);

  const onFlip = useCallback((p: number) => {
    setPage(p);
    pageRef.current = p;
    const list = sounds.current;
    if (list.length) list[Math.floor(Math.random() * list.length)].play();
  }, []);

  // ---- arrow keys ----
  const overlayOpen = Boolean(target || managing || confirm);
  useEffect(() => {
    if (overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const flip = bookRef.current?.pageFlip();
      if (!flip) return;
      if (e.key === "ArrowRight") flip.flipNext("bottom");
      else if (e.key === "ArrowLeft") flip.flipPrev("bottom");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlayOpen]);

  // ---- editor actions ----
  function onSaved(entry: DiaryEntryDTO) {
    focusEntry.current = entry.id;
    setEntries((es) => (es.some((e) => e.id === entry.id) ? es.map((e) => (e.id === entry.id ? entry : e)) : [...es, entry]));
    setTarget(null);
  }

  async function reorder(ids: string[]) {
    const before = entries;
    const byId = new Map(entries.map((e) => [e.id, e]));
    setEntries(ids.map((id, i) => ({ ...byId.get(id)!, position: i })));
    try {
      const res = await api<{ entries: DiaryEntryDTO[] }>("/api/diary/reorder", { method: "POST", json: { ids } });
      setEntries(res.entries);
      toast.success("Order saved");
    } catch (err) {
      setEntries(before);
      toast.error((err as Error).message);
    }
  }

  async function remove(entry: DiaryEntryDTO) {
    try {
      await api(`/api/diary/${entry.id}`, { method: "DELETE" });
      setEntries((es) => es.filter((e) => e.id !== entry.id));
      toast.success("Entry deleted");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setConfirm(null);
    }
  }

  const flip = () => bookRef.current?.pageFlip();
  const total = book?.pages.length ?? 0;

  return (
    <main className="flex h-full flex-col items-center px-6 pb-4" style={personVars("mom")}>
      <div ref={measureHost} aria-hidden className="pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden" />

      <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => flip()?.flipPrev("bottom")} disabled={page <= 0} aria-label="Previous page">
            ←
          </Button>
          <Button size="sm" onClick={() => flip()?.turnToPage(1)} disabled={total < 2}>
            Contents
          </Button>
          <Button size="sm" onClick={() => flip()?.flipNext("bottom")} disabled={page >= total - 1} aria-label="Next page">
            →
          </Button>
          <MuteButton className="ml-1" />
        </div>
        {isEditor && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={visible}
              onClick={toggleVisible}
              disabled={savingVisible}
              title={visible ? "Your teacher can see the diary" : "Only you can see the diary"}
              className="mr-1 inline-flex items-center gap-2 rounded-full bg-paper py-1.5 pl-2 pr-3.5 text-sm font-extrabold shadow-soft transition active:scale-95 disabled:opacity-60"
            >
              <span
                aria-hidden
                className={`relative h-6 w-10 rounded-full transition-colors ${visible ? "bg-accent-ink" : "bg-ink/25"}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-soft transition-all ${visible ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
              {visible ? "Visible to visitors" : "Hidden from visitors"}
            </button>
            <Button size="sm" onClick={() => setManaging(true)} disabled={!entries.length}>
              Manage entries
            </Button>
            <Button size="sm" variant="primary" onClick={() => setTarget({ mode: "create" })}>
              <PlusIcon size={16} /> New entry
            </Button>
          </div>
        )}
      </div>

      <div className="grid min-h-0 w-full flex-1 place-items-center">
        {book ? (
          <div style={{ width: book.layout.pageW * 2, height: book.layout.pageH }} className="relative">
            <Book
              key={book.version}
              pages={book.pages}
              layout={book.layout}
              entryStart={book.entryStart}
              entries={entries}
              coverTitle={coverTitle}
              startPage={startPage}
              reducedMotion={Boolean(reduced)}
              isEditor={isEditor}
              bookRef={bookRef}
              onFlip={onFlip}
              onEdit={(entry) => setTarget({ mode: "edit", entry })}
              onDelete={(entry) => setConfirm(entry)}
            />
            {/* Pages turn only from these corners (the animation plays; no dragging). */}
            {page > 0 && (
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => flip()?.flipPrev("bottom")}
                className="page-corner page-corner--left"
              />
            )}
            {page < total - 1 && (
              <button
                type="button"
                aria-label={page === 0 ? "Open the diary" : "Next page"}
                onClick={() => flip()?.flipNext("bottom")}
                className="page-corner page-corner--right"
              />
            )}
          </div>
        ) : (
          <p className="font-hand text-3xl text-ink-soft">Opening the diary…</p>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-soft">Click a bottom corner, or use the ← → keys, to turn pages.</p>

      {isEditor && (
        <>
          <EntryForm target={target} onClose={() => setTarget(null)} onSaved={onSaved} />
          <ManageEntries
            open={managing}
            entries={entries}
            onClose={() => setManaging(false)}
            onReorder={reorder}
            onEdit={(entry) => {
              setManaging(false);
              setTarget({ mode: "edit", entry });
            }}
            onDelete={(entry) => setConfirm(entry)}
          />
          <ConfirmDialog
            open={Boolean(confirm)}
            message={`Delete “${confirm?.title?.trim() || "Untitled"}”? This cannot be undone.`}
            onCancel={() => setConfirm(null)}
            onConfirm={() => (confirm ? remove(confirm) : undefined)}
          />
        </>
      )}
    </main>
  );
}
