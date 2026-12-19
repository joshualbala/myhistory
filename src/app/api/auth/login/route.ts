import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { clearFailures, clientIp, isLocked, recordFailure } from "@/lib/rate-limit";
import { SESSION_COOKIE, sessionCookieOptions, signSession, type Role } from "@/lib/session";

// Hash of a random value, compared when no real hash applies, so every attempt costs the same time.
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync(crypto.randomUUID(), 10));

const WRONG = () => Response.json({ error: "Wrong password" }, { status: 401 });

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (isLocked(ip)) return Response.json({ error: "Wrong password" }, { status: 429 });

  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return WRONG();
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!password || password.length > 200) {
    recordFailure(ip);
    return WRONG();
  }

  let role: Role | null = null;
  if (username) {
    // Editor login: always run bcrypt, even when the username is wrong.
    const expectedUser = process.env.EDITOR_USERNAME ?? "";
    const hash = process.env.EDITOR_PASSWORD_HASH || getDummyHash();
    const passwordOk = await bcrypt.compare(password, hash);
    const userOk = expectedUser.length > 0 && username === expectedUser;
    if (passwordOk && userOk && process.env.EDITOR_PASSWORD_HASH) role = "editor";
  } else {
    const hash = process.env.VIEWER_PASSWORD_HASH || getDummyHash();
    const ok = await bcrypt.compare(password, hash);
    if (ok && process.env.VIEWER_PASSWORD_HASH) role = "viewer";
  }

  if (!role) {
    recordFailure(ip);
    return WRONG();
  }

  clearFailures(ip);
  const store = await cookies();
  store.set(SESSION_COOKIE, await signSession(role), sessionCookieOptions);
  return Response.json({ ok: true, role });
}
