/** Media limits agreed for M3. The panel uses them to warn before uploading. */
const MEDIA_LIMITS = {
  imageMaxBytes: 10 * 1024 * 1024,
  imageMaxDimension: 2400,
  imageAllowedMimes: ["image/jpeg", "image/png", "image/webp"],
  videoMaxBytes: 100 * 1024 * 1024,
  videoMaxDurationSeconds: 180,
  videoAllowedFormats: ["mp4", "mov", "webm"],
  galleryMaxItems: 30,
  metricsMaxItems: 6,
} as const;

export { MEDIA_LIMITS };
