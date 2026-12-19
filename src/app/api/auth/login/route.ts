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

  let body: { password?: unknown };
  try {
    body = await req.json();
  } catch {
    return WRONG();
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password || password.length > 200) {
    recordFailure(ip);
    return WRONG();
  }

  // One password box: the editor password signs in as the editor, the viewer password as the viewer.
  // Both hashes are always checked, so every attempt takes the same time.
  const editorHash = process.env.EDITOR_PASSWORD_HASH;
  const viewerHash = process.env.VIEWER_PASSWORD_HASH;
  const [isEditor, isViewer] = await Promise.all([
    bcrypt.compare(password, editorHash || getDummyHash()),
    bcrypt.compare(password, viewerHash || getDummyHash()),
  ]);
  const role: Role | null = isEditor && editorHash ? "editor" : isViewer && viewerHash ? "viewer" : null;

  if (!role) {
    recordFailure(ip);
    return WRONG();
  }

  clearFailures(ip);
  const store = await cookies();
  store.set(SESSION_COOKIE, await signSession(role), sessionCookieOptions);
  return Response.json({ ok: true, role });
}
