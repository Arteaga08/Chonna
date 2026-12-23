/** Pure liveness for the Railway healthcheck: never touches the API or the DB. */

// Next parses this segment config statically: it must be an inline export, not re-exported at the end.
export const dynamic = "force-dynamic";

function GET(): Response {
  return Response.json({ status: "success", message: "OK" });
}

export { GET };
