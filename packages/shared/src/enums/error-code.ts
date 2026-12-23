/** Stable machine-readable error codes so the web can tell apart errors sharing a status. */
const ErrorCode = {
  ORIGIN_NOT_ALLOWED: "ORIGIN_NOT_ALLOWED",
} as const;

type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export { ErrorCode };
