import type { MediaItemType, MediaResourceType } from "../enums/media.js";

/** File stored at the media provider, as embedded in a service or project. */
interface MediaAsset {
  publicId: string;
  resourceType: MediaResourceType;
  url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  /** Seconds; videos only. */
  duration: number | null;
  /** Alternative text. Required for images (a11y); may be empty for videos. */
  alt: string;
}

/** Gallery entry: an uploaded image/video (`asset`) or an external link (`url` + `label`). */
interface MediaItem {
  id: string;
  type: MediaItemType;
  asset: MediaAsset | null;
  url: string | null;
  label: string | null;
}

/** Registry entry of an uploaded or verified asset (admin only). */
interface MediaRecord {
  id: string;
  publicId: string;
  resourceType: MediaResourceType;
  url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  duration: number | null;
  createdAt: string;
}

/** Parameters for a signed direct upload of a video from the browser to the provider. */
interface VideoUploadSignature {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  /** Signed: the browser must send `overwrite=false` too, or the signature does not match. */
  overwrite: false;
  allowedFormats: string;
  maxBytes: number;
  maxDurationSeconds: number;
}

export type { MediaAsset, MediaItem, MediaRecord, VideoUploadSignature };
