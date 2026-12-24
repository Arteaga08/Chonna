import type { MediaItem } from "@chonna/shared";
import { decodeXssEntities } from "@/lib/decode-xss-entities";

type GalleryDraft =
  | { kind: "image" | "video"; mediaId: string; previewUrl: string; alt: string }
  | { kind: "link"; url: string; label: string };

type GalleryItemPayload =
  | { type: "image" | "video"; mediaId: string; alt: string }
  | { type: "link"; url: string; label: string };

function buildGalleryItemPayload(draft: GalleryDraft): GalleryItemPayload {
  if (draft.kind === "link")
    return { type: "link", url: draft.url.trim(), label: draft.label.trim() };
  return { type: draft.kind, mediaId: draft.mediaId, alt: draft.alt.trim() };
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Field errors the person can fix before sending; the API checks the same rules again. */
function validateGalleryDraft(draft: GalleryDraft): Record<string, string> {
  if (draft.kind === "link") {
    return isHttpsUrl(draft.url.trim())
      ? {}
      : { url: "Escribe una dirección completa que empiece con https://" };
  }
  if (draft.kind === "image" && draft.alt.trim() === "")
    return { alt: "Describe la imagen para quien no puede verla" };
  return {};
}

const KIND_LABELS = { image: "Imagen", video: "Video" } as const;

/** Short name of a gallery entry: used as the accessible name of its row and in drag announcements. */
function describeGalleryItem(item: MediaItem, index: number): string {
  if (item.type === "link")
    return decodeXssEntities(item.label) || (item.url ?? `Enlace ${index + 1}`);
  const alt = decodeXssEntities(item.asset?.alt);
  return alt || `${KIND_LABELS[item.type]} ${index + 1}`;
}

function hasOrderChanged(saved: readonly string[], current: readonly string[]): boolean {
  return saved.length !== current.length || saved.some((id, index) => id !== current[index]);
}

export { buildGalleryItemPayload, validateGalleryDraft, describeGalleryItem, hasOrderChanged };
export type { GalleryDraft, GalleryItemPayload };
