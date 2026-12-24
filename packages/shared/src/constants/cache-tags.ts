/**
 * Cache tags shared by the API (which asks for revalidation) and the web (which tags its fetches
 * and only accepts these in /api/revalidate). Closed list: anything else is rejected.
 */
const CacheTag = {
  SERVICES: "services",
  PROJECTS: "projects",
  SETTINGS: "settings",
} as const;

type CacheTag = (typeof CacheTag)[keyof typeof CacheTag];

const PROJECT_TAG_PREFIX = "project:";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;

function projectTag(slug: string): string {
  return `${PROJECT_TAG_PREFIX}${slug}`;
}

/** True for a fixed tag or `project:<valid slug>`. */
function isValidCacheTag(tag: string): boolean {
  if ((Object.values(CacheTag) as string[]).includes(tag)) return true;
  if (!tag.startsWith(PROJECT_TAG_PREFIX)) return false;
  const slug = tag.slice(PROJECT_TAG_PREFIX.length);
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

export { CacheTag, projectTag, isValidCacheTag, SLUG_PATTERN, MAX_SLUG_LENGTH };
