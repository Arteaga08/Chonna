"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { CloseIcon } from "./icons";

type ToastVariant = "success" | "info" | "error";
interface ToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
}
interface ToastItem extends ToastInput {
  id: number;
  variant: ToastVariant;
}

const AUTO_DISMISS_MS: Record<ToastVariant, number | null> = {
  success: 4000,
  info: 5000,
  error: null,
};
const MAX_VISIBLE = 3;

const ToastContext = createContext<((input: ToastInput) => void) | null>(null);

/** Toasts say THAT something failed; the concrete error stays inline next to its field. */
function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback(
    (id: number) => setItems((current) => current.filter((item) => item.id !== id)),
    [],
  );
  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      const variant = input.variant ?? "success";
      setItems((current) => [...current, { ...input, id, variant }].slice(-MAX_VISIBLE));
      const delay = AUTO_DISMISS_MS[variant];
      if (delay) window.setTimeout(() => dismiss(id), delay);
    },
    [dismiss],
  );
  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-3 top-3 z-[60] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.variant === "error" ? "alert" : "status"}
            className={cn(
              "animate-enter pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3 shadow-lg",
              item.variant === "error"
                ? "border-danger"
                : item.variant === "success"
                  ? "border-success"
                  : "border-brand",
            )}
          >
            <div className="flex-1">
              <p className="text-lg font-medium text-ink">{item.title}</p>
              {item.description && <p className="text-base text-ink-muted">{item.description}</p>}
            </div>
            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => dismiss(item.id)}
              className="rounded p-1 text-danger hover:bg-danger-soft"
            >
              <CloseIcon width={18} height={18} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function useToast(): (input: ToastInput) => void {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("useToast debe usarse dentro de <ToastProvider>");
  return toast;
}

export { ToastProvider, useToast };
