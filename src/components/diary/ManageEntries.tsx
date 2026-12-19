"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatEntryDate } from "@/lib/dates";
import type { DiaryEntryDTO } from "@/lib/types";
import { Sheet } from "../ui/Sheet";

/** Drag entries up and down to set the book's order. */
export function ManageEntries({
  open,
  entries,
  onClose,
  onReorder,
  onEdit,
  onDelete,
}: {
  open: boolean;
  entries: DiaryEntryDTO[];
  onClose: () => void;
  onReorder: (ids: string[]) => void;
  onEdit: (e: DiaryEntryDTO) => void;
  onDelete: (e: DiaryEntryDTO) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = entries.findIndex((x) => x.id === e.active.id);
    const to = entries.findIndex((x) => x.id === e.over!.id);
    onReorder(arrayMove(entries, from, to).map((x) => x.id));
  }

  return (
    <Sheet open={open} onClose={onClose} title="Manage entries" width={480}>
      {entries.length === 0 ? (
        <p className="text-ink-soft">No entries yet.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-soft">Drag the handle (or focus it and use space + arrow keys) to change the order in the book.</p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={entries.map((e) => e.id)} strategy={verticalListSortingStrategy}>
              <ol className="flex flex-col gap-2">
                {entries.map((e, i) => (
                  <Row key={e.id} entry={e} index={i} onEdit={() => onEdit(e)} onDelete={() => onDelete(e)} />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        </>
      )}
    </Sheet>
  );
}

function Row({ entry, index, onEdit, onDelete }: { entry: DiaryEntryDTO; index: number; onEdit: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-soft ${isDragging ? "ring-2 ring-mom" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${entry.title || "Untitled"} (position ${index + 1})`}
        className="cursor-grab rounded-lg px-1.5 py-1 text-xl leading-none text-ink-soft hover:bg-ink/5"
      >
        ⠿
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{entry.title?.trim() || "Untitled"}</p>
        <p className="text-xs text-ink-soft">{entry.entryDate ? formatEntryDate(entry.entryDate) : "No date"}</p>
      </div>
      <button type="button" onClick={onEdit} className="rounded-full px-3 py-1 text-sm font-bold hover:bg-ink/5">
        Edit
      </button>
      <button type="button" onClick={onDelete} className="rounded-full px-3 py-1 text-sm font-bold text-mom-ink hover:bg-mom-tint">
        Delete
      </button>
    </li>
  );
}
