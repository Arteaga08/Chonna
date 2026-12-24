type QueryValue = string | number | boolean | null | undefined;

/** `?a=1&b=2` from a filter object. Empty values and page 1 are left out so URLs stay clean. */
function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "page" && Number(value) <= 1) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** Next gives `string | string[] | undefined`; panels only ever use the first, trimmed value. */
function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export { buildQuery, firstParam };
