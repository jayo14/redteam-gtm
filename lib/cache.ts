/**
 * Content-hash caching.
 *
 * On Vercel a module-scope Map only survives inside a warm lambda, so a server
 * cache cannot honestly promise "repeat runs cost 0 tokens". The guarantee lives
 * on the client: the browser stores the validated response and replays it. The
 * server LRU is a best-effort optimisation on top of that, never the promise.
 */

export const CACHE_PREFIX = "redteam-gtm:v1:";
/** Bumping this invalidates every cached response when a prompt changes. */
export const CACHE_VERSION = "2026-12-01.1";

const SERVER_LRU_LIMIT = 32;
const serverCache = new Map<string, unknown>();

/** SHA-256 of the run's identity. Same inputs + same prompt = same key. */
export async function cacheKey(...parts: string[]): Promise<string> {
  const input = [CACHE_VERSION, ...parts].join("\u0000");
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

/**
 * Normalizes notes so cosmetic whitespace does not miss the cache.
 * Blank-line runs collapse because the Stage 0 indexer treats them the same way,
 * so two texts that index identically should share one cache entry.
 */
export function normalizeForHash(notes: string): string {
  return notes
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function readServerCache<T>(key: string): T | undefined {
  return serverCache.get(key) as T | undefined;
}

export function writeServerCache(key: string, value: unknown): void {
  if (serverCache.size >= SERVER_LRU_LIMIT) {
    const oldest = serverCache.keys().next().value;
    if (oldest) serverCache.delete(oldest);
  }
  serverCache.set(key, value);
}

interface CachedEnvelope<T> {
  savedAt: number;
  value: T;
}

export function readClientCache<T>(key: string): CachedEnvelope<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEnvelope<T>;
    return parsed && typeof parsed.savedAt === "number" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeClientCache<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    const envelope: CachedEnvelope<T> = { savedAt: Date.now(), value };
    window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(envelope));
  } catch {
    // Quota or private mode: caching is an optimisation, never a requirement.
  }
}

export function clearClientCache(): void {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(CACHE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
