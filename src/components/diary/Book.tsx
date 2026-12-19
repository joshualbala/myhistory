"use client";

import HTMLFlipBook from "react-pageflip";
import { formatEntryDate } from "@/lib/dates";
import type { DiaryEntryDTO } from "@/lib/types";
import type { BookLayout, BookPage } from "./paginate";

export type FlipApi = {
  flipNext: (corner?: "top" | "bottom") => void;
  flipPrev: (corner?: "top" | "bottom") => void;
  flip: (page: number) => void;
  turnToPage: (page: number) => void;
  getCurrentPageIndex: () => number;
};

type Props = {
  pages: BookPage[];
  layout: BookLayout;
  entryStart: Record<string, number>;
  entries: DiaryEntryDTO[];
  coverTitle: string;
  startPage: number;
  reducedMotion: boolean;
  isEditor: boolean;
  bookRef: React.RefObject<{ pageFlip: () => FlipApi } | null>;
  onFlip: (page: number) => void;
  onEdit: (e: DiaryEntryDTO) => void;
  onDelete: (e: DiaryEntryDTO) => void;
};

export default function Book(props: Props) {
  const { pages, layout, entryStart, entries, coverTitle, startPage, reducedMotion, isEditor, bookRef } = props;
  const pageNumber = (i: number) => i - 1; // page 2 (first right-hand page) is page 1

  return (
    <HTMLFlipBook
      ref={bookRef}
      className="diary-book"
      style={{}}
      width={layout.pageW}
      height={layout.pageH}
      size="fixed"
      minWidth={layout.pageW}
      maxWidth={layout.pageW}
      minHeight={layout.pageH}
      maxHeight={layout.pageH}
      startPage={startPage}
      drawShadow
      flippingTime={reducedMotion ? 250 : 800}
      usePortrait={false}
      startZIndex={0}
      autoSize={false}
      maxShadowOpacity={0.35}
      showCover
      mobileScrollSupport={false}
      clickEventForward
      useMouseEvents={false}
      swipeDistance={30}
      showPageCorners={false}
      disableFlipByClick
      onFlip={(e: { data: number }) => props.onFlip(e.data)}
    >
      {pages.map((page, i) => {
        const side = i % 2 === 1 ? "left" : "right";
        if (page.kind === "cover" || page.kind === "back") {
          return (
            <div key={`p${i}`} data-density="hard" className="diary-cover">
              <div className="diary-cover__inner">
                {page.kind === "cover" ? (
                  <>
                    <span className="diary-cover__label">
                      <span className="font-hand text-5xl leading-tight">{coverTitle}</span>
                    </span>
                    <span className="mt-6 text-sm font-extrabold uppercase tracking-[0.25em] text-white/85">Click the corner to open</span>
                  </>
                ) : (
                  <span className="font-hand text-3xl text-white/90">The end</span>
                )}
              </div>
            </div>
          );
        }
        return (
          <div key={`p${i}`} className={`diary-page diary-page--${side}`} style={{ backgroundPosition: `0 0, 0 ${layout.padTop}px` }}>
            <div
              style={{
                position: "absolute",
                top: layout.padTop,
                left: layout.padLeft,
                width: layout.contentW,
                height: layout.contentH,
                overflow: "hidden",
              }}
            >
              {page.kind === "toc" && (
                <nav aria-label="Contents" className="diary-text">
                  <h3 className="diary-entry-title" style={{ marginBottom: 28 }}>
                    Contents
                  </h3>
                  {entries.length === 0 ? (
                    <p>No entries yet.</p>
                  ) : (
                    <ol className="m-0 list-none p-0">
                      {entries.map((e) => (
                        <li key={e.id}>
                          <button
                            type="button"
                            onClick={() => bookRef.current?.pageFlip().flip(entryStart[e.id])}
                            className="flex w-full items-baseline gap-2 text-left hover:text-mom-ink"
                          >
                            <span className="truncate">{e.title?.trim() || "Untitled"}</span>
                            <span aria-hidden className="flex-1 border-b-2 border-dotted border-ink/25" />
                            <span className="tabular-nums">{pageNumber(entryStart[e.id])}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </nav>
              )}
              {page.kind === "entry" && (
                <div className="diary-text">
                  {page.first && (
                    <header className="diary-entry-head">
                      <h3 className="diary-entry-title">{page.entry.title?.trim() || "Untitled"}</h3>
                      {page.entry.entryDate && <p className="diary-entry-date">{formatEntryDate(page.entry.entryDate)}</p>}
                    </header>
                  )}
                  {page.paras.map((t, k) => (
                    <p key={k}>{t}</p>
                  ))}
                </div>
              )}
            </div>
            {page.kind === "entry" && page.first && isEditor && (
              <div className="absolute right-3 top-3 flex gap-1">
                <button type="button" onClick={() => props.onEdit(page.entry)} className="diary-tool">
                  Edit
                </button>
                <button type="button" onClick={() => props.onDelete(page.entry)} className="diary-tool text-mom-ink">
                  Delete
                </button>
              </div>
            )}
            {i >= 2 && (
              <span className={`diary-page-number diary-page-number--${side}`} aria-label={`Page ${pageNumber(i)}`}>
                {pageNumber(i)}
              </span>
            )}
          </div>
        );
      })}
    </HTMLFlipBook>
  );
}
