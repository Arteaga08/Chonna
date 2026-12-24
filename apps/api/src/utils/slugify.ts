const SLUG_MAX_LENGTH = 100;
const FALLBACK_SLUG = "sin-titulo";

/** URL-safe slug: lowercase ASCII, accents stripped, words joined by single dashes. */
function slugify(input: string): string {
  const slug = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
  return slug.length > 0 ? slug : FALLBACK_SLUG;
}

/**
 * First free slug derived from `source`: base, base-2, base-3… `isTaken` checks the collection.
 * The unique index stays the final guard against a race between two creations.
 */
async function uniqueSlug(
  source: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(source);
  let candidate = base;
  for (let n = 2; await isTaken(candidate); n += 1) candidate = `${base}-${n}`;
  return candidate;
}

export { slugify, uniqueSlug };
