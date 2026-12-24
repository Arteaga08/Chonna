/**
 * `?next=` after login: only panel paths are honored, so the login can never be used as an open
 * redirect. Anything else, and the login itself, goes to the panel root.
 */
const FALLBACK = "/admin";

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((char) => char.charCodeAt(0) < 32);
}

function safeNextPath(value: string | null | undefined): string {
  if (!value) return FALLBACK;
  if (!/^\/admin(?:[/?#]|$)/.test(value)) return FALLBACK;
  if (value.includes("\\") || value.includes("..") || hasControlCharacter(value)) return FALLBACK;
  if (/^\/admin\/login(?:[/?#]|$)/.test(value)) return FALLBACK;
  return value;
}

export { safeNextPath };
