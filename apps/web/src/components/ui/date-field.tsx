"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  addDays,
  buildMonthGrid,
  formatDisplayDate,
  formatIsoDate,
  parseIsoDate,
} from "@/lib/date-utils";
import { cn } from "@/lib/cn";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";
import { controlClass, Field } from "./field";
import { usePopoverPosition } from "./popover";

/**
 * Custom date picker (never `type="date"`). Value is `YYYY-MM-DD` or "". The calendar is a dialog
 * with a day grid: arrows move by day/week, PageUp/PageDown by month, Enter picks, Escape closes.
 */

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | undefined;
  fieldClassName?: string;
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const WEEKDAYS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];
const POPOVER_HEIGHT = 340;

function DateField({
  label,
  value,
  onChange,
  placeholder = "15/03/2026",
  error,
  fieldClassName,
}: DateFieldProps) {
  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [focusIso, setFocusIso] = useState("");
  const position = usePopoverPosition(triggerRef, open, POPOVER_HEIGHT);

  const focusDate = parseIsoDate(focusIso) ?? new Date();
  const grid = buildMonthGrid(focusDate.getFullYear(), focusDate.getMonth());
  const todayIso = formatIsoDate(new Date());

  function openCalendar() {
    setFocusIso(parseIsoDate(value) ? value : formatIsoDate(new Date()));
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function pick(iso: string) {
    onChange(iso);
    close();
  }

  function moveFocus(next: Date) {
    setFocusIso(formatIsoDate(next));
  }

  function onGridKeyDown(event: React.KeyboardEvent) {
    const current = parseIsoDate(focusIso);
    if (!current) return;
    const monthShift = (months: number) =>
      new Date(current.getFullYear(), current.getMonth() + months, Math.min(current.getDate(), 28));
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        moveFocus(addDays(current, -1));
        break;
      case "ArrowRight":
        event.preventDefault();
        moveFocus(addDays(current, 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        moveFocus(addDays(current, -7));
        break;
      case "ArrowDown":
        event.preventDefault();
        moveFocus(addDays(current, 7));
        break;
      case "PageUp":
        event.preventDefault();
        moveFocus(monthShift(-1));
        break;
      case "PageDown":
        event.preventDefault();
        moveFocus(monthShift(1));
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      default:
    }
  }

  const positioned = position !== null;
  useEffect(() => {
    // The dialog only mounts once the popover has a position, so wait for it before focusing.
    if (open && positioned)
      dialogRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${focusIso}"]`)?.focus();
  }, [open, positioned, focusIso]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !dialogRef.current?.contains(target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const display = formatDisplayDate(value);
  const title = `${MONTHS[focusDate.getMonth()]} de ${focusDate.getFullYear()}`;

  return (
    <Field label={label} error={error} className={fieldClassName}>
      {(aria) => (
        <>
          <div className="relative">
            <button
              {...aria}
              ref={triggerRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-controls={dialogId}
              onClick={() => (open ? close(false) : openCalendar())}
              className={cn(
                controlClass(Boolean(error)),
                "flex h-11 items-center justify-between gap-2 pr-10 text-left",
              )}
            >
              <span className={cn(!display && "text-ink-muted/70")}>{display || placeholder}</span>
              <CalendarIcon width={18} height={18} className="shrink-0 text-ink-muted" />
            </button>
            {display && (
              <button
                type="button"
                aria-label={`Quitar ${label.toLowerCase()}`}
                onClick={() => onChange("")}
                className="absolute right-9 top-1/2 -translate-y-1/2 rounded p-1 text-danger hover:bg-danger-soft"
              >
                <CloseIcon width={16} height={16} />
              </button>
            )}
          </div>
          {open &&
            position &&
            createPortal(
              <div
                ref={dialogRef}
                id={dialogId}
                role="dialog"
                aria-label={`Elegir ${label.toLowerCase()}`}
                style={{ top: position.top, left: position.left }}
                className="animate-enter fixed z-[70] w-72 rounded-xl border border-line-strong bg-surface p-3 shadow-lg"
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Mes anterior"
                    onClick={() =>
                      moveFocus(new Date(focusDate.getFullYear(), focusDate.getMonth() - 1, 1))
                    }
                    className="rounded-lg p-2 hover:bg-surface-raised"
                  >
                    <ChevronLeftIcon width={18} height={18} />
                  </button>
                  <p aria-live="polite" className="text-lg font-medium capitalize">
                    {title}
                  </p>
                  <button
                    type="button"
                    aria-label="Mes siguiente"
                    onClick={() =>
                      moveFocus(new Date(focusDate.getFullYear(), focusDate.getMonth() + 1, 1))
                    }
                    className="rounded-lg p-2 hover:bg-surface-raised"
                  >
                    <ChevronRightIcon width={18} height={18} />
                  </button>
                </div>
                <div
                  role="grid"
                  aria-label={title}
                  onKeyDown={onGridKeyDown}
                  className="grid grid-cols-7 gap-0.5 text-center"
                >
                  {WEEKDAYS.map((day) => (
                    <span key={day} role="columnheader" className="py-1 text-base text-ink-muted">
                      {day}
                    </span>
                  ))}
                  {grid.map((cell) => {
                    const isSelected = cell.iso === value;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        role="gridcell"
                        data-iso={cell.iso}
                        aria-selected={isSelected}
                        aria-current={cell.iso === todayIso ? "date" : undefined}
                        tabIndex={cell.iso === focusIso ? 0 : -1}
                        onClick={() => pick(cell.iso)}
                        className={cn(
                          "size-9 rounded-lg text-lg hover:bg-brand-soft",
                          !cell.inMonth && "text-ink-muted/60",
                          cell.iso === todayIso && "border border-brand",
                          isSelected && "bg-brand text-cream hover:bg-brand",
                        )}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>,
              document.body,
            )}
        </>
      )}
    </Field>
  );
}

export { DateField };
