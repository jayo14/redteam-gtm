/**
 * Best-effort per-client limiter for the two agent routes.
 *
 * The routes spend a shared free-tier quota, so one noisy client could exhaust
 * it for every judge. State lives in module scope: on serverless each warm
 * instance enforces its own window, which is enough to blunt a loop or a
 * naive script without pretending to be a distributed limiter.
 */

const WINDOW_MS = 60_000;
export const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_TRACKED_CLIENTS = 500;

const hits = new Map<string, number[]>();

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "anonymous";
}

export function checkRateLimit(
  key: string,
  now: number = Date.now(),
  limit: number = MAX_REQUESTS_PER_WINDOW,
): { ok: boolean; retryAfterSeconds: number } {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);

  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfterSeconds: Math.ceil((WINDOW_MS - (now - recent[0])) / 1000) };
  }

  recent.push(now);
  hits.delete(key); // re-insert so Map order tracks recency
  hits.set(key, recent);
  if (hits.size > MAX_TRACKED_CLIENTS) {
    const oldest = hits.keys().next().value;
    if (oldest) hits.delete(oldest);
  }
  return { ok: true, retryAfterSeconds: 0 };
}

export function resetRateLimits(): void {
  hits.clear();
}
