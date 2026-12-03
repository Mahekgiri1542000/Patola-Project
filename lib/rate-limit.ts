// Fixed-window in-memory rate limiter. Works for a single server instance.
// For multiple instances, back this with Redis (e.g. Upstash) using the same interface.
type Bucket = { count: number; reset: number };

const g = globalThis as unknown as { __rl?: Map<string, Bucket> };
const store = (g.__rl ??= new Map<string, Bucket>());

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  let b = store.get(key);
  if (!b || b.reset <= now) {
    b = { count: 0, reset: now + windowMs };
    store.set(key, b);
  }
  b.count++;
  if (store.size > 20_000) {
    for (const [k, v] of store) if (v.reset <= now) store.delete(k);
  }
  return {
    ok: b.count <= limit,
    remaining: Math.max(0, limit - b.count),
    retryAfter: Math.ceil((b.reset - now) / 1000),
  };
}
