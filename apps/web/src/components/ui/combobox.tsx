"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { CheckIcon, ChevronDownIcon } from "./icons";
import { controlClass, Field } from "./field";
import { usePopoverPosition } from "./popover";

/**
 * Custom dropdown (never a native <select>): ARIA combobox on a button, listbox in a portal that
 * repositions, arrows/Home/End/Enter/Escape and type-ahead. `multiple` keeps the list open and
 * toggles each option.
 */

interface ComboboxOption {
  value: string;
  label: string;
}

interface BaseProps {
  label: string;
  options: readonly ComboboxOption[];
  placeholder?: string;
  error?: string | undefined;
  helper?: string | undefined;
  disabled?: boolean;
  fieldClassName?: string;
  /** Hides the visible label (the filter bars label it for screen readers only). */
  hideLabel?: boolean;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string;
  onChange: (value: string) => void;
}

interface MultiProps extends BaseProps {
  multiple: true;
  value: readonly string[];
  onChange: (value: string[]) => void;
}

type ComboboxProps = SingleProps | MultiProps;

const LIST_MAX_HEIGHT = 288;

function Combobox(props: ComboboxProps) {
  const {
    label,
    options,
    placeholder = "Elige una opción",
    error,
    helper,
    disabled,
    fieldClassName,
    hideLabel,
  } = props;
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: "", timer: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const position = usePopoverPosition(
    triggerRef,
    open,
    Math.min(LIST_MAX_HEIGHT, options.length * 44 + 8),
  );

  const selected = useMemo(
    () => (props.multiple ? new Set(props.value) : new Set([props.value])),
    [props],
  );
  const summary = options
    .filter((option) => selected.has(option.value))
    .map((option) => option.label)
    .join(", ");

  function openList() {
    if (disabled) return;
    const first = options.findIndex((option) => selected.has(option.value));
    setActive(first >= 0 ? first : 0);
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    if (props.multiple) {
      const next = selected.has(option.value)
        ? props.value.filter((value) => value !== option.value)
        : [...props.value, option.value];
      props.onChange(next);
    } else {
      props.onChange(option.value);
      close();
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    const last = options.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((index) => Math.min(index + 1, last));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((index) => Math.max(index - 1, 0));
        break;
      case "Home":
        event.preventDefault();
        setActive(0);
        break;
      case "End":
        event.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(active);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
          window.clearTimeout(typeahead.current.timer);
          typeahead.current.text += event.key.toLowerCase();
          typeahead.current.timer = window.setTimeout(() => (typeahead.current.text = ""), 600);
          const match = options.findIndex((option) =>
            option.label.toLowerCase().startsWith(typeahead.current.text),
          );
          if (match >= 0) setActive(match);
        }
    }
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !listRef.current?.contains(target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open)
      listRef.current
        ?.querySelector(`[data-index="${active}"]`)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const optionId = (index: number) => `${listboxId}-option-${index}`;

  return (
    <Field
      label={label}
      error={error}
      helper={helper}
      className={cn(fieldClassName, hideLabel && "[&>label]:sr-only")}
    >
      {(aria) => (
        <>
          <button
            {...aria}
            ref={triggerRef}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={open ? optionId(active) : undefined}
            disabled={disabled}
            onClick={() => (open ? close(false) : openList())}
            onKeyDown={onKeyDown}
            className={cn(
              controlClass(Boolean(error)),
              "flex h-11 items-center justify-between gap-2 text-left",
            )}
          >
            <span className={cn("truncate", !summary && "text-ink-muted/70")}>
              {summary || placeholder}
            </span>
            <ChevronDownIcon
              width={18}
              height={18}
              className={cn("shrink-0 transition-transform duration-150", open && "rotate-180")}
            />
          </button>
          {open &&
            position &&
            createPortal(
              <ul
                ref={listRef}
                id={listboxId}
                role="listbox"
                aria-label={label}
                aria-multiselectable={props.multiple || undefined}
                style={{
                  top: position.top,
                  left: position.left,
                  minWidth: position.width,
                  maxHeight: LIST_MAX_HEIGHT,
                }}
                className="animate-enter fixed z-[70] overflow-y-auto rounded-xl border border-line-strong bg-surface p-1 shadow-lg"
              >
                {options.length === 0 && (
                  <li className="px-3 py-2 text-base text-ink-muted">Sin opciones</li>
                )}
                {options.map((option, index) => {
                  const isSelected = selected.has(option.value);
                  return (
                    <li
                      key={option.value}
                      id={optionId(index)}
                      role="option"
                      data-index={index}
                      aria-selected={isSelected}
                      onPointerMove={() => setActive(index)}
                      onClick={() => choose(index)}
                      className={cn(
                        "flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2 text-lg",
                        index === active && "bg-brand-soft",
                      )}
                    >
                      <span>{option.label}</span>
                      {isSelected && <CheckIcon width={18} height={18} className="text-brand" />}
                    </li>
                  );
                })}
              </ul>,
              document.body,
            )}
        </>
      )}
    </Field>
  );
}

export { Combobox };
export type { ComboboxOption };
