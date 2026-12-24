"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId, useState, type ReactNode } from "react";
import { describeMove, moveItem } from "@/lib/reorder";
import { cn } from "@/lib/cn";
import { IconButton } from "./button";
import { ArrowDownIcon, ArrowUpIcon, GripIcon } from "./icons";

/**
 * Reorderable list: drag with the pointer, or with the keyboard on the handle (Space lifts, arrows
 * move, Space drops), or with the explicit up/down buttons. All three end in `onReorder`, and every
 * move is announced in Spanish. Saving is the caller's job ("Guardar orden").
 */

interface SortableListProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  onReorder: (next: T[]) => void;
  renderItem: (item: T, index: number) => ReactNode;
  disabled?: boolean;
}

function Row<T>({
  item,
  index,
  total,
  id,
  label,
  disabled,
  onMove,
  children,
}: {
  item: T;
  index: number;
  total: number;
  id: string;
  label: string;
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  void item;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-xl border border-line bg-surface p-2",
        isDragging && "relative z-10 shadow-lg",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        disabled={disabled}
        aria-label={`Arrastrar ${label}`}
        className="grid size-10 shrink-0 touch-none place-items-center rounded-lg text-ink-muted hover:bg-surface-raised"
        {...attributes}
        {...listeners}
      >
        <GripIcon width={18} height={18} />
      </button>
      <div className="min-w-0 flex-1">{children}</div>
      <IconButton
        label={`Subir ${label}`}
        disabled={disabled || index === 0}
        onClick={() => onMove(index, index - 1)}
      >
        <ArrowUpIcon width={18} height={18} />
      </IconButton>
      <IconButton
        label={`Bajar ${label}`}
        disabled={disabled || index === total - 1}
        onClick={() => onMove(index, index + 1)}
      >
        <ArrowDownIcon width={18} height={18} />
      </IconButton>
    </li>
  );
}

function SortableList<T>({
  items,
  getId,
  getLabel,
  onReorder,
  renderItem,
  disabled = false,
}: SortableListProps<T>) {
  const [announcement, setAnnouncement] = useState("");
  // Without a stable id dnd-kit numbers its helper nodes with a global counter, which differs between server and client.
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(getId);
  const labelOf = (id: string | number) => {
    const item = items.find((candidate) => getId(candidate) === String(id));
    return item ? getLabel(item) : "Elemento";
  };

  function move(from: number, to: number) {
    const item = items[from];
    if (!item || to < 0 || to >= items.length) return;
    onReorder(moveItem(items, from, to));
    setAnnouncement(describeMove(getLabel(item), to, items.length));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Levantaste ${labelOf(active.id)}. Usa las flechas para moverlo y espacio para soltarlo.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${labelOf(active.id)} está sobre la posición ${ids.indexOf(String(over.id)) + 1}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${labelOf(active.id)} se soltó en la posición ${ids.indexOf(String(over.id)) + 1} de ${ids.length}.`
        : `${labelOf(active.id)} se soltó sin cambios.`,
    onDragCancel: ({ active }) => `Se canceló el movimiento de ${labelOf(active.id)}.`,
  };

  return (
    <>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "Para reordenar, presiona espacio, mueve con las flechas y presiona espacio otra vez para soltar. También puedes usar los botones de subir y bajar.",
          },
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-2">
            {items.map((item, index) => (
              <Row
                key={getId(item)}
                item={item}
                index={index}
                total={items.length}
                id={getId(item)}
                label={getLabel(item)}
                disabled={disabled}
                onMove={move}
              >
                {renderItem(item, index)}
              </Row>
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p aria-live="polite" role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

export { SortableList };
