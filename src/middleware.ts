import { NextResponse, type NextRequest } from "next/server";
import { parseSessionCookie, SESSION_COOKIE_NAME } from "@/lib/supabase";

export function middleware(request: NextRequest) {
  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = parseSessionCookie(rawSession);
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (!session || session.role !== "ORGANIZER") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  if (pathname.startsWith("/arena")) {
    if (!session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/arena/:path*"],
};
