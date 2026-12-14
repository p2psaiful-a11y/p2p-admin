import { NextResponse, type NextRequest } from "next/server";

/** Fast redirect for signed-out visitors. Real session validation happens on the server for every page and API call. */
export function middleware(req: NextRequest) {
  const has = req.cookies.has("p2p_session");
  const { pathname } = req.nextUrl;
  if (!has && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  const res = NextResponse.next();
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
