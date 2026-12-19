"use client";

import { useState } from "react";
import { api } from "@/lib/client/api";
import { formatEntryDate } from "@/lib/dates";
import type { DiaryEntryDTO } from "@/lib/types";
import { useToast } from "../providers/Toast";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { splitParagraphs } from "./paginate";

export type EntryTarget = { mode: "create" } | { mode: "edit"; entry: DiaryEntryDTO };

export function EntryForm({
  target,
  onClose,
  onSaved,
}: {
  target: EntryTarget | null;
  onClose: () => void;
  onSaved: (e: DiaryEntryDTO) => void;
}) {
  return (
    <Sheet open={Boolean(target)} onClose={onClose} title={target?.mode === "edit" ? "Edit entry" : "New diary entry"} width={720}>
      {target && (
        <EntryFormBody
          key={target.mode === "edit" ? target.entry.id : "new"}
          entry={target.mode === "edit" ? target.entry : null}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Sheet>
  );
}

const field = "rounded-2xl border-2 border-line bg-white px-3.5 py-2.5 font-normal outline-none focus:border-mom";

function EntryFormBody({
  entry,
  onClose,
  onSaved,
}: {
  entry: DiaryEntryDTO | null;
  onClose: () => void;
  onSaved: (e: DiaryEntryDTO) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(entry?.title ?? "");
  const [date, setDate] = useState(entry?.entryDate ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError("Write or paste some text first");
      setTab("write");
      return;
    }
    setBusy(true);
    try {
      const json = { title, entryDate: date || null, body };
      const res = entry
        ? await api<{ entry: DiaryEntryDTO }>(`/api/diary/${entry.id}`, { method: "PATCH", json })
        : await api<{ entry: DiaryEntryDTO }>("/api/diary", { method: "POST", json });
      toast.success(entry ? "Entry saved" : "Entry added");
      onSaved(res.entry);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const paras = splitParagraphs(body);

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <div className="grid grid-cols-[1fr_200px] gap-3">
        <label className="flex flex-col gap-1 font-bold">
          Title
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Untitled" />
        </label>
        <label className="flex flex-col gap-1 font-bold">
          Date <span className="sr-only">(optional)</span>
          <input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      <div role="tablist" aria-label="Entry view" className="flex gap-1 self-start rounded-full bg-ink/5 p-1">
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm font-extrabold capitalize ${tab === t ? "bg-paper shadow-soft" : "text-ink-soft"}`}
          >
            {t === "write" ? "Write" : "Preview on paper"}
          </button>
        ))}
      </div>

      {tab === "write" ? (
        <label className="flex flex-col gap-1 font-bold">
          Text <span className="text-sm font-semibold text-ink-soft">Paste your writing. Blank lines start new paragraphs.</span>
          <textarea
            className={`${field} min-h-[46vh] font-serif leading-7`}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setError("");
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "entry-error" : undefined}
          />
        </label>
      ) : (
        <div className="diary-page diary-page--right max-h-[52vh] overflow-y-auto rounded-xl px-[60px] py-12" style={{ backgroundPosition: "0 0, 0 48px" }}>
          <div className="diary-text">
            <header className="diary-entry-head">
              <h3 className="diary-entry-title">{title.trim() || "Untitled"}</h3>
              {date && <p className="diary-entry-date">{formatEntryDate(date)}</p>}
            </header>
            {paras.length ? paras.map((p, i) => <p key={i}>{p}</p>) : <p className="text-ink-soft">Nothing written yet.</p>}
          </div>
        </div>
      )}
      {error && (
        <p id="entry-error" role="alert" className="text-sm font-bold text-mom-ink">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <span className="mr-auto text-sm text-ink-soft">
          {body.trim() ? `${body.trim().split(/\s+/).length} words · ${paras.length} paragraphs` : ""}
        </span>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : entry ? "Save" : "Add to diary"}
        </Button>
      </div>
    </form>
  );
}
