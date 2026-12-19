import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: Request) {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  // Plain form posts get a redirect; fetch calls get JSON.
  if ((req.headers.get("accept") ?? "").includes("text/html")) {
    return Response.redirect(new URL("/login", req.url), 303);
  }
  return Response.json({ ok: true });
}
