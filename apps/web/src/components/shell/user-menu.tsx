"use client";

import type { PublicUser } from "@chonna/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ChevronDownIcon, LogOutIcon } from "@/components/ui/icons";
import { apiRequest } from "@/lib/client/api";
import { cn } from "@/lib/cn";

/** Account menu: sign out here, or everywhere (confirmed, because it ends every other session). */
function UserMenu({ user }: { user: PublicUser }) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function signOut(path: "/auth/logout" | "/auth/logout-all") {
    setBusy(true);
    setError(undefined);
    const result = await apiRequest<null>(path, { method: "POST" });
    // A 401 on logout-all means the session was already gone: leaving is the right outcome anyway.
    if (result.ok || result.status === 401) {
      router.replace("/admin/login");
      router.refresh();
      return;
    }
    setBusy(false);
    setError("No pudimos cerrar tu sesión, intenta de nuevo.");
  }

  const name = `${user.firstName} ${user.paternalLastName}`;
  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 items-center gap-2 rounded-lg px-3 text-lg hover:bg-surface-raised"
      >
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-brand text-base font-medium text-cream"
        >
          {user.firstName.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{name}</span>
        <ChevronDownIcon
          width={16}
          height={16}
          className={cn("transition-transform duration-150", open && "rotate-180")}
        />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Cuenta"
          className="animate-enter absolute right-0 top-full z-30 mt-1 w-64 rounded-xl border border-line-strong bg-surface p-1 shadow-lg"
        >
          <p className="truncate px-3 py-2 text-base text-ink-muted">{user.email}</p>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void signOut("/auth/logout")}
            className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-lg hover:bg-surface-raised"
          >
            <LogOutIcon width={18} height={18} />
            Cerrar sesión
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              setConfirmAll(true);
            }}
            className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-lg text-danger hover:bg-danger-soft"
          >
            <LogOutIcon width={18} height={18} />
            Cerrar todas mis sesiones
          </button>
          {error && (
            <p role="alert" className="px-3 py-2 text-base text-danger">
              {error}
            </p>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmAll}
        title="¿Cerrar todas tus sesiones?"
        description="Saldrás del panel en este y en cualquier otro dispositivo donde hayas entrado. Tendrás que iniciar sesión de nuevo."
        confirmLabel="Cerrar todas"
        loading={busy}
        error={error}
        onConfirm={() => void signOut("/auth/logout-all")}
        onCancel={() => setConfirmAll(false)}
      />
    </div>
  );
}

export { UserMenu };
