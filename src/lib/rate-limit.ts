/**
 * Login throttle: after 5 failed attempts from one IP, that IP must wait 1 minute.
 * In-memory, so each server instance counts on its own. That is enough for a
 * two-person site.
 */
const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

type Entry = { failures: number; lockedUntil: number };
const store = new Map<string, Entry>();

export function isLocked(ip: string): boolean {
  const e = store.get(ip);
  if (!e) return false;
  if (e.lockedUntil && Date.now() >= e.lockedUntil) {
    store.delete(ip);
    return false;
  }
  return e.lockedUntil > Date.now();
}

export function recordFailure(ip: string) {
  const e = store.get(ip) ?? { failures: 0, lockedUntil: 0 };
  e.failures += 1;
  if (e.failures >= MAX_FAILURES) e.lockedUntil = Date.now() + LOCK_MS;
  store.set(ip, e);
  if (store.size > 5000) store.clear(); // keep memory bounded
}

export function clearFailures(ip: string) {
  store.delete(ip);
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}
