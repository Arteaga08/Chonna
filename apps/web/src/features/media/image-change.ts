/**
 * What the person did with an image field. The API only knows `{ mediaId, alt }`, so an existing
 * image (which carries no mediaId) is "unchanged" and simply left out of the update.
 */
type ImageChange =
  | { kind: "unchanged" }
  | { kind: "removed" }
  | {
      kind: "new";
      mediaId: string;
      alt: string;
      previewUrl: string;
      resourceType: "image" | "video";
    };

interface ImagePayload {
  mediaId: string;
  alt: string;
}

function imageChangeToPayload(change: ImageChange): ImagePayload | null | undefined {
  switch (change.kind) {
    case "unchanged":
      return undefined;
    case "removed":
      return null;
    case "new":
      return { mediaId: change.mediaId, alt: change.alt.trim() };
  }
}

const UNCHANGED: ImageChange = { kind: "unchanged" };

export { imageChangeToPayload, UNCHANGED };
export type { ImageChange, ImagePayload };
