import { formatEntryDate } from "@/lib/dates";
import type { DiaryEntryDTO } from "@/lib/types";

/**
 * Splits diary entries into book pages by measuring rendered text height in a hidden
 * box with the same fonts and width as the real page. Paragraphs stay whole when they
 * fit; a paragraph that does not fit is split between words.
 */

export const LINE = 28; // px; the ruled-line spacing and the body line height

export type BookLayout = {
  pageW: number;
  pageH: number;
  padTop: number;
  padBottom: number;
  padLeft: number;
  padRight: number;
  contentW: number;
  contentH: number;
};

export type BookPage =
  | { kind: "cover" }
  | { kind: "toc" }
  | { kind: "blank" }
  | { kind: "back" }
  | { kind: "entry"; entry: DiaryEntryDTO; first: boolean; paras: string[] };

/** Page size from the window height (laptop screens), as a 0.72 aspect page. */
export function layoutFor(viewportH: number): BookLayout {
  const pageH = Math.round(Math.min(680, Math.max(460, viewportH - 64 - 100)));
  const pageW = Math.round(pageH * 0.72);
  const padTop = 48;
  const padLeft = 60;
  const padRight = 30;
  const minBottom = 44;
  const contentH = Math.floor((pageH - padTop - minBottom) / LINE) * LINE;
  return {
    pageW,
    pageH,
    padTop,
    padLeft,
    padRight,
    padBottom: pageH - padTop - contentH,
    contentW: pageW - padLeft - padRight,
    contentH,
  };
}

export function splitParagraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/^\n+|\n+$/g, ""))
    .filter((p) => p.trim().length > 0);
}

/** Builds the same DOM as <EntryPageContent> so measurements match. */
function buildBox(doc: Document, entry: DiaryEntryDTO | null, paras: string[]) {
  const box = doc.createElement("div");
  box.className = "diary-text";
  if (entry) box.appendChild(buildHead(doc, entry));
  for (const t of paras) {
    const p = doc.createElement("p");
    p.textContent = t;
    box.appendChild(p);
  }
  return box;
}

function buildHead(doc: Document, entry: DiaryEntryDTO) {
  const head = doc.createElement("header");
  head.className = "diary-entry-head";
  const h = doc.createElement("h3");
  h.className = "diary-entry-title";
  h.textContent = entry.title?.trim() || "Untitled";
  head.appendChild(h);
  if (entry.entryDate) {
    const d = doc.createElement("p");
    d.className = "diary-entry-date";
    d.textContent = formatEntryDate(entry.entryDate);
    head.appendChild(d);
  }
  return head;
}

export async function paginate(
  entries: DiaryEntryDTO[],
  layout: BookLayout,
  host: HTMLElement,
): Promise<{ pages: BookPage[]; entryStart: Record<string, number> }> {
  const doc = host.ownerDocument;
  const measure = doc.createElement("div");
  measure.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;width:${layout.contentW}px;`;
  host.appendChild(measure);

  // Make sure the fonts are loaded before measuring.
  try {
    const probe = buildBox(doc, { id: "x", title: "Probe", entryDate: "2000-01-01", body: "", position: 0 }, ["Probe"]);
    measure.appendChild(probe);
    const serif = getComputedStyle(probe).fontFamily;
    const hand = getComputedStyle(probe.querySelector(".diary-entry-title")!).fontFamily;
    await Promise.all([doc.fonts.load(`16px ${serif}`), doc.fonts.load(`40px ${hand}`)]);
    await doc.fonts.ready;
    measure.innerHTML = "";
  } catch {
    // measuring still works with fallback fonts
  }

  const fits = (entry: DiaryEntryDTO | null, paras: string[]) => {
    const box = buildBox(doc, entry, paras);
    measure.appendChild(box);
    const ok = box.scrollHeight <= layout.contentH + 1;
    measure.removeChild(box);
    return ok;
  };

  const pages: BookPage[] = [{ kind: "cover" }, { kind: "toc" }];
  const entryStart: Record<string, number> = {};

  for (const entry of entries) {
    // Each entry starts on a right-hand page (even index, since the cover is page 0).
    if (pages.length % 2 === 1) pages.push({ kind: "blank" });
    entryStart[entry.id] = pages.length;

    const queue = splitParagraphs(entry.body);
    let first = true;
    let current: string[] = [];

    const flush = () => {
      pages.push({ kind: "entry", entry, first, paras: current });
      first = false;
      current = [];
    };

    while (queue.length) {
      const para = queue[0];
      const head = first ? entry : null;
      if (fits(head, [...current, para])) {
        current.push(para);
        queue.shift();
        continue;
      }
      // Paragraph does not fit. Split it between words to fill the page, as long as
      // at least two lines' worth of it fit here; otherwise start a new page.
      const tokens = para.split(/(\s+)/);
      let lo = 0;
      let hi = tokens.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(head, [...current, tokens.slice(0, mid).join("").trimEnd()])) lo = mid;
        else hi = mid - 1;
      }
      const piece = tokens.slice(0, lo).join("").trimEnd();
      const minChars = current.length ? 80 : 1;
      if (piece.length >= minChars && lo > 0) {
        current.push(piece);
        queue[0] = tokens.slice(lo).join("").trimStart();
        if (!queue[0]) queue.shift();
        flush();
      } else if (current.length || first) {
        // Start a new page (if nothing fits under the title, the title gets a page alone).
        flush();
      } else {
        // A single unbreakable token longer than a page: place it anyway.
        current.push(para);
        queue.shift();
        flush();
      }
    }
    if (current.length || first) flush();
  }

  if (pages.length % 2 === 0) pages.push({ kind: "blank" });
  pages.push({ kind: "back" });

  host.removeChild(measure);
  return { pages, entryStart };
}
