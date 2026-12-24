/** Kind of file stored at the media provider. */
const MediaResourceType = {
  IMAGE: "image",
  VIDEO: "video",
} as const;

type MediaResourceType = (typeof MediaResourceType)[keyof typeof MediaResourceType];

/** Kind of entry in a project gallery: an uploaded asset or an external link. */
const MediaItemType = {
  IMAGE: "image",
  VIDEO: "video",
  LINK: "link",
} as const;

type MediaItemType = (typeof MediaItemType)[keyof typeof MediaItemType];

/** Folders an image can be uploaded to (prefixed server-side with the environment root folder). */
const ImageFolder = {
  SERVICES: "services",
  PROJECTS: "projects",
  CLIENTS: "clients",
} as const;

type ImageFolder = (typeof ImageFolder)[keyof typeof ImageFolder];

export { MediaResourceType, MediaItemType, ImageFolder };
