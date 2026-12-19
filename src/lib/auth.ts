import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession, type Session } from "./session";

/** Reads the session from the request cookie (server components, route handlers). */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** For pages: sends signed-out visitors to /login. */
export async function requirePageSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

/**
 * For route handlers. "read" needs any session; "write" needs the editor role
 * and a same-origin request. Returns the session, or a Response to send back.
 */
export async function guard(req: Request, level: "read" | "write"): Promise<Session | Response> {
  const session = await getSession();
  if (!session) return jsonError(401, "Not signed in");
  if (level === "write") {
    if (session.role !== "editor") return jsonError(403, "Only the editor can change content");
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && host) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {}
      if (originHost !== host) return jsonError(403, "Bad origin");
    }
  }
  return session;
}
