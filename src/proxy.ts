import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Request gate (Next.js 16 renamed middleware.ts to proxy.ts).
 * Without a valid session cookie, pages redirect to /login and API routes return 401.
 * Route handlers check the session again, and check the editor role for every change.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const isPublic = pathname === "/login" || pathname.startsWith("/api/auth/") || pathname === "/robots.txt";

  if (isPublic) {
    if (pathname === "/login" && session) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: { "X-Robots-Tag": "noindex" } });
    }
    const url = new URL("/login", req.url);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Everything except framework assets and the public sounds, fonts and globe texture.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|audio/|fonts/|textures/).*)"],
};
