// In-memory per-instance rate limiter. For multi-instance or serverless deployments,
// back this with Upstash/Redis or a MongoDB TTL collection for cross-instance enforcement.
const MAX_KEYS = 10_000;

interface RateLimitEntry {
  timestamps: number[];
  expiresAt: number;
}

const attempts = new Map<string, RateLimitEntry>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function pruneMap(now: number) {
  // Evict expired entries first so active throttles are preserved.
  for (const [key, entry] of attempts.entries()) {
    if (entry.expiresAt <= now) {
      attempts.delete(key);
    }
  }

  while (attempts.size >= MAX_KEYS) {
    const oldestKey = attempts.keys().next().value;
    if (oldestKey === undefined) break;
    attempts.delete(oldestKey);
  }
}

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = attempts.get(key)?.timestamps ?? [];
  const recent = existing.filter((timestamp) => timestamp > cutoff);

  if (recent.length >= maxAttempts) {
    const oldest = recent[0] ?? now;
    attempts.set(key, {
      timestamps: recent,
      expiresAt: (recent[recent.length - 1] ?? now) + windowMs,
    });
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  if (!attempts.has(key) && attempts.size >= MAX_KEYS) {
    pruneMap(now);
  }

  recent.push(now);
  attempts.set(key, { timestamps: recent, expiresAt: now + windowMs });
  return { allowed: true, retryAfterSeconds: 0 };
}
