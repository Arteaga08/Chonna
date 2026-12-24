import { env } from "../config/env.js";
import { isCloudinaryConfigured } from "../config/cloudinary.js";
import { createCloudinaryProvider } from "./cloudinary-provider.js";

/**
 * Narrow interface that isolates the rest of the code from the media vendor. `resolveMediaProvider`
 * is the only vendor conditional in the project: adding another one is a new adapter file plus a
 * branch here, without touching the services that consume it.
 */

type ProviderResourceType = "image" | "video";

interface ImageUploadInput {
  buffer: Buffer;
  /** Subfolder under the environment root, e.g. "projects". */
  folder: string;
}

interface ProviderAsset {
  publicId: string;
  resourceType: ProviderResourceType;
  url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  duration: number | null;
}

interface SignedUpload {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
}

interface VideoSignatureInput {
  publicId: string;
  allowedFormats: string;
}

interface MediaProvider {
  uploadImage(input: ImageUploadInput): Promise<ProviderAsset>;
  destroy(publicId: string, resourceType: ProviderResourceType): Promise<void>;
  signVideoUpload(input: VideoSignatureInput): SignedUpload;
  /** Looks the resource up in the vendor's admin API; null when it does not exist. */
  getVideoResource(publicId: string): Promise<ProviderAsset | null>;
}

/** Test seam: "unset" tells "never called" apart from "called with undefined". */
let testOverride: MediaProvider | undefined | "unset" = "unset";

function __setMediaProviderForTests(provider: MediaProvider | undefined | "unset"): void {
  if (!env.isTest) throw new Error("__setMediaProviderForTests solo puede usarse en NODE_ENV=test");
  testOverride = provider;
}

function resolveMediaProvider(): MediaProvider | undefined {
  if (env.isTest && testOverride !== "unset") return testOverride;
  if (!isCloudinaryConfigured()) return undefined;
  return createCloudinaryProvider();
}

export { resolveMediaProvider, __setMediaProviderForTests };
export type {
  MediaProvider,
  ImageUploadInput,
  ProviderAsset,
  ProviderResourceType,
  SignedUpload,
  VideoSignatureInput,
};
