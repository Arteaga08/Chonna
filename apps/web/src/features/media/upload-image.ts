import type { ImageFolder, MediaRecord } from "@chonna/shared";
import { apiRequest, type ApiResult } from "@/lib/client/api";

/** Images go through the API (multer, magic bytes, sharp, Cloudinary): one multipart POST. */
function uploadImage(file: File, folder: ImageFolder): Promise<ApiResult<MediaRecord>> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);
  return apiRequest<MediaRecord>("/admin/media/images", { method: "POST", formData });
}

/**
 * Drops a file that was uploaded but discarded before saving (replaced or cancelled). Best-effort:
 * if it fails the asset just stays in the registry; nothing the person can act on.
 */
async function deleteMediaQuietly(mediaId: string): Promise<void> {
  await apiRequest<null>(`/admin/media/${mediaId}`, { method: "DELETE" });
}

export { uploadImage, deleteMediaQuietly };
