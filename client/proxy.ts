import { NextResponse, type NextRequest } from "next/server";

// Mirrors the API's SESSION_COOKIE_NAME. This guard is UX only: the FastAPI
// server owns the session and enforces every permission.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME ?? "app_session";
const PROTECTED = ["/dashboard", "/reserve", "/schedule", "/bookings", "/profile", "/admin"];

const within = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!PROTECTED.some((path) => within(pathname, path))) return NextResponse.next();
  if (req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|_next|assets|favicon|icon|.*\\..*).*)"],
};
