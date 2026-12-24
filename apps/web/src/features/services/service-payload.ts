import {
  imageChangeToPayload,
  type ImageChange,
  type ImagePayload,
} from "@/features/media/image-change";

interface ServiceFormValues {
  name: string;
  tagline: string;
  description: string;
  isActive: boolean;
}

interface ServicePayload extends ServiceFormValues {
  coverImage?: ImagePayload | null;
}

function buildServicePayload(values: ServiceFormValues, cover: ImageChange): ServicePayload {
  const payload: ServicePayload = {
    name: values.name.trim(),
    tagline: values.tagline.trim(),
    description: values.description.trim(),
    isActive: values.isActive,
  };
  const coverImage = imageChangeToPayload(cover);
  if (coverImage !== undefined) payload.coverImage = coverImage;
  return payload;
}

export { buildServicePayload };
export type { ServiceFormValues, ServicePayload };
