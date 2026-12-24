import { NextResponse, type NextRequest } from "next/server";

/**
 * Panel entry point (Next 16 `proxy`, formerly middleware). It does two cheap things: hands the
 * requested path to server components (for `?next=` after login) and, with no access cookie at
 * all, skips the render and goes straight to the login. The real check is `/auth/me` in the layout.
 */

const ACCESS_COOKIE = "access_token";
const LOGIN_PATH = "/admin/login";

function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === LOGIN_PATH || pathname.startsWith(`${LOGIN_PATH}/`);

  // A refresh cookie may still be alive: the login page tries a silent refresh before showing the form.
  if (!isLogin && !request.cookies.has(ACCESS_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return NextResponse.redirect(url);
  }

  const headers = new Headers(request.headers);
  headers.set("x-admin-path", `${pathname}${search}`);
  return NextResponse.next({ request: { headers } });
}

// Next reads this segment config statically: it must be an inline export.
export const config = { matcher: ["/admin/:path*"] };

export { proxy };
