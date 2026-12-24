"use client";

import type { AdminService } from "@chonna/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EditIcon, ImageIcon, TrashIcon } from "@/components/ui/icons";
import { SortableList } from "@/components/ui/sortable-list";
import { Toggle } from "@/components/ui/toggle";
import { useToast } from "@/components/ui/toast";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";

/** Remounted by the page (`key`) after each refresh, so local state never outlives the server's truth. */
function ServicesManager({ services: initial }: { services: AdminService[] }) {
  const router = useRouter();
  const toast = useToast();
  const [services, setServices] = useState(initial);
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string>();
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>();
  const [toDelete, setToDelete] = useState<AdminService>();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();

  function setRowError(id: string, message: string | undefined) {
    setRowErrors((current) => {
      const next = { ...current };
      if (message) next[id] = message;
      else delete next[id];
      return next;
    });
  }

  async function saveOrder() {
    setSavingOrder(true);
    setOrderError(undefined);
    const result = await apiRequest<AdminService[]>("/admin/services/order", {
      method: "PATCH",
      json: { ids: services.map((service) => service.id) },
    });
    setSavingOrder(false);
    if (!result.ok) {
      setOrderError(toFormErrors(result).formError);
      // The list changed under us (ORDER_MISMATCH): reload what is true now.
      if (result.code === "ORDER_MISMATCH") router.refresh();
      return;
    }
    setServices(result.data);
    setOrderDirty(false);
    toast({ title: "Orden guardado" });
    router.refresh();
  }

  async function toggleActive(service: AdminService, isActive: boolean) {
    setBusyId(service.id);
    setRowError(service.id, undefined);
    const result = await apiRequest<AdminService>(`/admin/services/${service.id}`, {
      method: "PATCH",
      json: { isActive },
    });
    setBusyId(undefined);
    if (!result.ok) {
      setRowError(service.id, toFormErrors(result).formError);
      return;
    }
    setServices((current) => current.map((item) => (item.id === service.id ? result.data : item)));
    toast({ title: isActive ? "Servicio visible en el sitio" : "Servicio oculto del sitio" });
    router.refresh();
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(undefined);
    const target = toDelete;
    const result = await apiRequest<null>(`/admin/services/${target.id}`, { method: "DELETE" });
    setDeleting(false);
    if (result.ok) {
      setToDelete(undefined);
      setServices((current) => current.filter((item) => item.id !== target.id));
      toast({ title: "Servicio eliminado" });
      router.refresh();
      return;
    }
    if (result.code === "SERVICE_IN_USE") {
      // Not an error dialog: explain next to the row and offer the safe alternative there.
      setToDelete(undefined);
      setRowError(target.id, toFormErrors(result).formError);
      return;
    }
    setDeleteError(toFormErrors(result).formError);
  }

  return (
    <>
      {orderDirty && (
        <div
          role="region"
          aria-label="Orden sin guardar"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-soft p-3"
        >
          <p className="text-lg">Cambiaste el orden. Guárdalo para verlo en el sitio.</p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              size="sm"
              disabled={savingOrder}
              onClick={() => {
                setServices(initial);
                setOrderDirty(false);
                setOrderError(undefined);
              }}
            >
              Descartar
            </Button>
            <Button size="sm" loading={savingOrder} onClick={() => void saveOrder()}>
              Guardar orden
            </Button>
          </div>
          {orderError && (
            <p role="alert" className="w-full text-base text-danger">
              {orderError}
            </p>
          )}
        </div>
      )}
      <SortableList
        items={services}
        getId={(service) => service.id}
        getLabel={(service) => service.name}
        disabled={savingOrder}
        onReorder={(next) => {
          setServices(next);
          setOrderDirty(true);
        }}
        renderItem={(service) => (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-raised text-ink-muted">
                {service.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={service.coverImage.url} alt="" className="size-full object-cover" />
                ) : (
                  <ImageIcon width={22} height={22} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-xl font-medium">
                  {service.name} {!service.isActive && <Badge>Oculto</Badge>}
                </p>
                <p className="line-clamp-2 text-base text-ink-muted">
                  {service.tagline || "Sin frase corta"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Toggle
                  label={`${service.name}: visible en el sitio`}
                  checked={service.isActive}
                  disabled={busyId === service.id}
                  onChange={(value) => void toggleActive(service, value)}
                />
                <Link
                  href={`/admin/services/${service.id}`}
                  aria-label={`Editar ${service.name}`}
                  title="Editar"
                  className="grid size-10 place-items-center rounded-lg hover:bg-surface-raised"
                >
                  <EditIcon width={18} height={18} />
                </Link>
                <button
                  type="button"
                  aria-label={`Eliminar ${service.name}`}
                  title="Eliminar"
                  onClick={() => {
                    setDeleteError(undefined);
                    setToDelete(service);
                  }}
                  className="grid size-10 place-items-center rounded-lg text-danger hover:bg-danger-soft"
                >
                  <TrashIcon width={18} height={18} />
                </button>
              </div>
            </div>
            {rowErrors[service.id] && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft px-3 py-2 text-base text-danger"
              >
                <span>{rowErrors[service.id]}</span>
                {service.isActive && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void toggleActive(service, false)}
                  >
                    Desactivar en su lugar
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      />
      <ConfirmDialog
        open={toDelete !== undefined}
        title={`¿Eliminar «${toDelete?.name ?? ""}»?`}
        description="Se borra el servicio y su portada. Esta acción no se puede deshacer. Si solo quieres ocultarlo del sitio, apaga el interruptor."
        confirmLabel="Eliminar"
        loading={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(undefined)}
      />
    </>
  );
}

export { ServicesManager };
