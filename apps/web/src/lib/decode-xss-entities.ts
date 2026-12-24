/**
 * The API stores free text through the `xss` filter, which writes `<` and `>` as `&lt;` / `&gt;`.
 * To show what the person typed, only those two entities are restored. The result must be rendered
 * as TEXT in JSX (React escapes it again): never through dangerouslySetInnerHTML.
 */
function decodeXssEntities(value: string | null | undefined): string {
  if (!value) return "";
  return value.replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

export { decodeXssEntities };
