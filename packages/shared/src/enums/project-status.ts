/** Lifecycle of a case study. Only `published` is ever visible on the public site. */
const ProjectStatus = {
  DRAFT: "draft",
  PUBLISHED: "published",
  ARCHIVED: "archived",
} as const;

type ProjectStatus = (typeof ProjectStatus)[keyof typeof ProjectStatus];

export { ProjectStatus };
