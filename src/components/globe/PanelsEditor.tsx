"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { COLOR_KEYS, MAX_PEOPLE, nextFreeColor, PALETTE, type ColorKey, type PersonDTO } from "@/lib/people";
import { useToast } from "../providers/Toast";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/Confirm";
import { PlusIcon } from "../ui/Icons";
import { Sheet } from "../ui/Sheet";

const input = "h-11 w-full min-w-0 rounded-2xl border-2 border-line bg-white px-3.5 py-2 font-bold outline-none focus:border-accent";

/**
 * Editor only: add, rename, recolor, reorder and remove the globe's panels.
 * Every change is saved straight away.
 */
export function PanelsEditor({
  open,
  onClose,
  people,
  pinCounts,
  onPeopleChange,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  people: PersonDTO[];
  pinCounts: Record<string, number>;
  onPeopleChange: (people: PersonDTO[]) => void;
  onDeleted: (id: string) => void;
}) {
  const toast = useToast();
  const [newName, setNewName] = useState("");
  const [newError, setNewError] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<PersonDTO | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function save(id: string, changes: Partial<Pick<PersonDTO, "name" | "color">>) {
    const before = people;
    onPeopleChange(people.map((p) => (p.id === id ? { ...p, ...changes } : p)));
    try {
      await api(`/api/people/${id}`, { method: "PATCH", json: changes });
      toast.success("Saved");
      return true;
    } catch (err) {
      onPeopleChange(before);
      toast.error((err as Error).message);
      return false;
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setNewError("Name is required");
    setAdding(true);
    try {
      const { person } = await api<{ person: PersonDTO }>("/api/people", {
        method: "POST",
        json: { name, color: nextFreeColor(people) },
      });
      onPeopleChange([...people, person]);
      setNewName("");
      setNewError("");
      toast.success(`Added ${person.name}`);
    } catch (err) {
      setNewError((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = people.findIndex((p) => p.id === e.active.id);
    const to = people.findIndex((p) => p.id === e.over!.id);
    const before = people;
    const next = arrayMove(people, from, to).map((p, i) => ({ ...p, position: i }));
    onPeopleChange(next);
    try {
      await api("/api/people/reorder", { method: "POST", json: { ids: next.map((p) => p.id) } });
      toast.success("Order saved");
    } catch (err) {
      onPeopleChange(before);
      toast.error((err as Error).message);
    }
  }

  async function remove(p: PersonDTO) {
    try {
      await api(`/api/people/${p.id}`, { method: "DELETE" });
      onDeleted(p.id);
      toast.success(`Removed ${p.name}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setConfirm(null);
    }
  }

  const count = confirm ? (pinCounts[confirm.id] ?? 0) : 0;

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Edit panels" width={500}>
        <p className="mb-4 text-sm text-ink-soft">
          Each panel is one person’s story on the globe. Drag the handles to change the order of the switch.
        </p>
        {people.length === 0 && <p className="mb-4 font-bold">No panels yet. Add one below.</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={people.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ul className="flex flex-col gap-3" aria-label="Panels">
              {people.map((p) => (
                <PanelRow
                  key={p.id}
                  person={p}
                  pinCount={pinCounts[p.id] ?? 0}
                  onRename={(name) => save(p.id, { name })}
                  onColor={(color) => save(p.id, { color })}
                  onDelete={() => setConfirm(p)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>

        <form onSubmit={add} className="mt-6 rounded-2xl border-2 border-dashed border-line bg-white/60 p-4" noValidate>
          <label htmlFor="new-panel" className="mb-1.5 block font-bold">
            Add a panel
          </label>
          <div className="flex gap-2">
            <input
              id="new-panel"
              className={input}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setNewError("");
              }}
              placeholder="Grandma, Uncle Ben…"
              maxLength={40}
              disabled={people.length >= MAX_PEOPLE}
              aria-invalid={Boolean(newError)}
              aria-describedby={newError ? "new-panel-error" : undefined}
            />
            <Button type="submit" variant="primary" disabled={adding || people.length >= MAX_PEOPLE} className="shrink-0">
              <PlusIcon size={16} /> Add
            </Button>
          </div>
          {newError && (
            <p id="new-panel-error" role="alert" className="mt-1.5 text-sm font-bold text-mom-ink">
              {newError}
            </p>
          )}
          {people.length >= MAX_PEOPLE && (
            <p className="mt-1.5 text-xs font-semibold text-ink-soft">That’s the most panels ({MAX_PEOPLE}). Remove one to add another.</p>
          )}
        </form>
      </Sheet>
      <ConfirmDialog
        open={Boolean(confirm)}
        message={
          confirm
            ? count
              ? `Remove “${confirm.name}” and its ${count} ${count === 1 ? "pin" : "pins"} with their photos? This can’t be undone.`
              : `Remove “${confirm.name}”? It has no pins.`
            : ""
        }
        confirmLabel="Remove"
        onCancel={() => setConfirm(null)}
        onConfirm={() => (confirm ? remove(confirm) : undefined)}
      />
    </>
  );
}

function PanelRow({
  person,
  pinCount,
  onRename,
  onColor,
  onDelete,
}: {
  person: PersonDTO;
  pinCount: number;
  onRename: (name: string) => Promise<boolean>;
  onColor: (color: ColorKey) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: person.id });
  const [name, setName] = useState(person.name);
  const [error, setError] = useState("");
  const c = PALETTE[person.color];

  async function commit() {
    const n = name.trim();
    if (n === person.name) return setName(n);
    if (!n) {
      setError("Name is required");
      return;
    }
    setError("");
    if (!(await onRename(n))) setName(person.name);
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, borderColor: c.main }}
      className={`rounded-2xl border-2 bg-white p-3 ${isDragging ? "shadow-sticker" : "shadow-soft"}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Move ${person.name}. Press space, then the up and down arrows`}
          className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-xl text-ink-soft hover:bg-ink/5 active:cursor-grabbing"
        >
          <svg aria-hidden width="14" height="20" viewBox="0 0 14 20" fill="currentColor">
            {[3, 10, 17].flatMap((y) => [<circle key={`a${y}`} cx="4" cy={y} r="1.8" />, <circle key={`b${y}`} cx="10" cy={y} r="1.8" />])}
          </svg>
        </button>
        <input
          className={input}
          style={{ color: c.ink }}
          value={name}
          maxLength={40}
          aria-label={`Name of the ${person.name} panel`}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
            if (e.key === "Escape") {
              e.stopPropagation();
              setName(person.name);
            }
          }}
        />
        <Button size="sm" variant="ghost" onClick={onDelete} className="shrink-0 text-mom-ink">
          Remove
        </Button>
      </div>
      {error && (
        <p role="alert" className="ml-10 mt-1 text-sm font-bold text-mom-ink">
          {error}
        </p>
      )}
      <div className="ml-10 mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`Color of the ${person.name} panel`}>
        {COLOR_KEYS.map((k) => {
          const on = k === person.color;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={PALETTE[k].colorName}
              title={PALETTE[k].colorName}
              onClick={() => !on && onColor(k)}
              className={`h-7 w-7 rounded-full border-[3px] transition ${on ? "scale-110 border-ink" : "border-white hover:scale-110"}`}
              style={{ background: PALETTE[k].main, boxShadow: "0 1px 3px rgb(59 47 47 / 0.3)" }}
            />
          );
        })}
        <span className="ml-auto text-xs font-semibold text-ink-soft">
          {pinCount} {pinCount === 1 ? "pin" : "pins"}
        </span>
      </div>
    </li>
  );
}
