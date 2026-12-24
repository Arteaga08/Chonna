import { v2 as cloudinary } from "cloudinary";
import { env } from "./env.js";

/**
 * Lazy Cloudinary client: importing never throws (credentials may be missing in development). Only
 * an actual use without configuration fails, and callers answer 503, never a fake success.
 */
let configured = false;

function isCloudinaryConfigured(): boolean {
  return Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

function getCloudinary(): typeof cloudinary | undefined {
  if (!isCloudinaryConfigured()) return undefined;

  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinaryCloudName,
      api_key: env.cloudinaryApiKey,
      api_secret: env.cloudinaryApiSecret,
      secure: true,
    });
    configured = true;
  }

  return cloudinary;
}

export { getCloudinary, isCloudinaryConfigured };
