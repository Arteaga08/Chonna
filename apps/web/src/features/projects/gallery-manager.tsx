"use client";

import { MEDIA_LIMITS, type AdminProject, type MediaItem } from "@chonna/shared";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LinkIcon, TrashIcon, UploadIcon } from "@/components/ui/icons";
import { SortableList } from "@/components/ui/sortable-list";
import { useToast } from "@/components/ui/toast";
import { useFocusAfterRemove } from "@/hooks/use-focus-after-remove";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";
import { GalleryAdder } from "./gallery-adder";
import {
  buildGalleryItemPayload,
  describeGalleryItem,
  hasOrderChanged,
  type GalleryDraft,
} from "./gallery-payload";

interface GalleryManagerProps {
  projectId: string;
  items: readonly MediaItem[];
  /** Every gallery call answers with the whole project; the workspace keeps it as the truth. */
  onProject: (project: AdminProject) => void;
  /** The list changed under us (ORDER_MISMATCH / 404): reload the project. */
  onStale: () => void;
  /** Another call (saving the form, a status change) is in flight. */
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}

function Thumb({ item }: { item: MediaItem }) {
  return (
    <div className="hidden size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-raised text-ink-muted sm:grid">
      {item.type === "image" && item.asset ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.asset.url} alt="" className="size-full object-cover" />
      ) : item.type === "video" ? (
        <UploadIcon width={22} height={22} />
      ) : (
        <LinkIcon width={22} height={22} />
      )}
    </div>
  );
}

const TYPE_LABELS = { image: "Imagen", video: "Video", link: "Enlace" } as const;

function GalleryManager({
  projectId,
  items,
  onProject,
  onStale,
  disabled = false,
  onBusyChange,
}: GalleryManagerProps) {
  const toast = useToast();
  const [order, setOrder] = useState<MediaItem[]>([...items]);
  const [savingOrder, setSavingOrder] = useState(false);
  const [error, setError] = useState<string>();
  const [toRemove, setToRemove] = useState<{ item: MediaItem; index: number }>();
  const [removing, setRemoving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removeError, setRemoveError] = useState<string>();
  const sectionRef = useRef<HTMLElement>(null);
  const markRemoved = useFocusAfterRemove(
    sectionRef,
    "[data-remove-gallery]",
    "[data-add-gallery]",
    items.length,
  );

  // The server list is the truth: whenever it changes (add, remove, reload) the local order follows it.
  const serverIds = items.map((item) => item.id).join("|");
  const [seenIds, setSeenIds] = useState(serverIds);
  if (seenIds !== serverIds) {
    setSeenIds(serverIds);
    setOrder([...items]);
  }

  useEffect(
    () => onBusyChange?.(savingOrder || removing || adding),
    [savingOrder, removing, adding, onBusyChange],
  );

  const orderDirty = hasOrderChanged(
    items.map((item) => item.id),
    order.map((item) => item.id),
  );
  const full = items.length >= MEDIA_LIMITS.galleryMaxItems;
  const busy = savingOrder || removing || adding;
  const locked = orderDirty || busy || disabled;

  async function add(draft: GalleryDraft): Promise<string | undefined> {
    setAdding(true);
    const result = await apiRequest<AdminProject>(`/admin/projects/${projectId}/gallery`, {
      method: "POST",
      json: buildGalleryItemPayload(draft),
    });
    setAdding(false);
    if (!result.ok) {
      if (result.status === 404) onStale();
      return toFormErrors(result).formError;
    }
    onProject(result.data);
    toast({ title: "Agregado a la galería" });
    return undefined;
  }

  async function saveOrder() {
    setSavingOrder(true);
    setError(undefined);
    const result = await apiRequest<AdminProject>(`/admin/projects/${projectId}/gallery/order`, {
      method: "PATCH",
      json: { ids: order.map((item) => item.id) },
    });
    setSavingOrder(false);
    if (!result.ok) {
      setError(toFormErrors(result).formError);
      if (result.code === "ORDER_MISMATCH" || result.status === 404) onStale();
      return;
    }
    onProject(result.data);
    toast({ title: "Orden guardado" });
  }

  async function confirmRemove() {
    if (!toRemove) return;
    setRemoving(true);
    setRemoveError(undefined);
    const result = await apiRequest<AdminProject>(
      `/admin/projects/${projectId}/gallery/${toRemove.item.id}`,
      { method: "DELETE" },
    );
    setRemoving(false);
    if (!result.ok) {
      setRemoveError(toFormErrors(result).formError);
      if (result.status === 404) {
        setToRemove(undefined);
        onStale();
      }
      return;
    }
    markRemoved(toRemove.index);
    setToRemove(undefined);
    onProject(result.data);
    toast({ title: "Quitado de la galería" });
  }

  return (
    <section
      ref={sectionRef}
      id="galeria"
      aria-labelledby="galeria-titulo"
      className="mt-6 scroll-mt-24 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="galeria-titulo" className="font-display text-2xl text-ink">
        Galería
      </h2>
      <p className="mb-5 mt-1 text-lg text-ink-muted">
        Imágenes, videos y enlaces del proyecto, en el orden en que se muestran. Se guardan al
        momento, sin pasar por «Guardar cambios». {items.length} de {MEDIA_LIMITS.galleryMaxItems}.
      </p>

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
                setOrder([...items]);
                setError(undefined);
              }}
            >
              Descartar
            </Button>
            <Button size="sm" loading={savingOrder} onClick={() => void saveOrder()}>
              Guardar orden
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mb-4 text-base text-danger">
          {error}
        </p>
      )}

      {order.length === 0 ? (
        <p className="mb-5 text-lg text-ink-muted">Aún no hay nada en la galería.</p>
      ) : (
        <div className="mb-5">
          <SortableList
            items={order}
            getId={(item) => item.id}
            getLabel={(item) => describeGalleryItem(item, order.indexOf(item))}
            disabled={savingOrder}
            onReorder={setOrder}
            renderItem={(item, index) => (
              <div className="flex items-center gap-3">
                <Thumb item={item} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-medium">{describeGalleryItem(item, index)}</p>
                  <p className="text-base text-ink-muted">{TYPE_LABELS[item.type]}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Quitar ${describeGalleryItem(item, index)}`}
                  title="Quitar"
                  data-remove-gallery=""
                  disabled={locked}
                  onClick={() => {
                    setRemoveError(undefined);
                    setToRemove({ item, index });
                  }}
                  className="grid size-10 place-items-center rounded-lg text-danger hover:bg-danger-soft disabled:opacity-50"
                >
                  <TrashIcon width={18} height={18} />
                </button>
              </div>
            )}
          />
        </div>
      )}

      {full ? (
        <p role="status" className="rounded-xl bg-surface-raised p-4 text-lg">
          La galería está llena (máximo {MEDIA_LIMITS.galleryMaxItems} elementos). Quita alguno para
          agregar otro.
        </p>
      ) : (
        <>
          <GalleryAdder disabled={locked} onAdd={add} />
          {orderDirty && (
            <p className="mt-2 text-base text-ink-muted">
              Guarda o descarta el nuevo orden para agregar o quitar elementos.
            </p>
          )}
        </>
      )}

      <ConfirmDialog
        open={toRemove !== undefined}
        title="¿Quitar de la galería?"
        description={`«${toRemove ? describeGalleryItem(toRemove.item, toRemove.index) : ""}» se borra del proyecto. Esta acción no se puede deshacer.`}
        confirmLabel="Quitar"
        loading={removing}
        error={removeError}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setToRemove(undefined)}
      />
    </section>
  );
}

export { GalleryManager };
